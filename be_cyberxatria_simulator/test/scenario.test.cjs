const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { once } = require('node:events');
const { test, before, after } = require('node:test');
const ts = require('typescript');

// Load application TypeScript without starting the Cloudflare development worker.
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    fileName: filename,
  });
  module._compile(outputText, filename);
};

const app = require('../src/app.ts').default;
const { parseScenarioUrl, indexScenarioPages, resolveScenarioPage } = require('../shared/scenarioUrl.ts');
const { describeFile, explorerFileKind, isPreviewJpeg, isPreviewPng, parsePreviewDelimited } = require('../shared/scenarioFile.ts');
const { ScenarioRun } = require('../shared/scenarioEngine.ts');
const { SCENARIO_JSON_SCHEMA } = require('../shared/scenarioValidation.ts');
const { browserPath, classifyBrowserUrl, parseBrowserInput, publicHistoryAddress } = require('../shared/browserNavigation.ts');
const { commitBrowserHistory } = require('../shared/browserHistory.ts');
const { scenarioConfigs } = require('../src/modules/scenarios/scenario.configs.ts');
const { scenarios } = require('../src/modules/scenarios/scenario.data.ts');
const { labScenarios } = require('../shared/labScenarios.ts');
const { FALLBACK_SCENARIOS, FALLBACK_SCENARIO_LIST } = require('../shared/fallbackScenarios.ts');
const { refreshR2Catalog } = require('../src/modules/scenarios/r2Catalog.ts');
const { manageCatalog } = require('../src/modules/scenarios/manageCatalog.ts');
const { replaceRemoteScenarios } = require('../src/modules/scenarios/scenario.service.ts');
const template = require('./fixtures/scenario-template.json');
const downloadDemo = require('./fixtures/scenario-download-demo.json');
const emailPhishing = require('../src/modules/scenarios/email-phishing-basic.json');
const generalTemplate = require('./fixtures/scenario-general-html.json');

let server;
let baseUrl;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}/api/scenarios`;
});
after(async () => {
  if (server?.listening) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

async function api(route, body, expectedStatus = 200, token) {
  const response = await fetch(baseUrl + route, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json();
  assert.equal(response.status, expectedStatus, JSON.stringify(payload));
  return payload;
}

test('imports a configured general scenario and serves its custom browser HTML inside a training session', async () => {
  const { scenario_id: scenarioId, apps_data: { browser } } = generalTemplate;
  const url = browser.default_url;
  const { data: session, accessToken } = await api('/sessions/preview', generalTemplate, 201);
  const { data } = await api(`/sessions/${session.id}/browser/navigate`, { url, scenarioId }, 200, accessToken);
  assert.equal(data.page.appearance.html, browser.pages[url].appearance.html);

  const events = [
    { event: 'url_visited', target: url },
    { event: 'button_clicked', target: 'konfirmasi-pemeriksaan' },
  ];
  const { data: result } = await api('/preview', { config: generalTemplate, events });
  assert.deepEqual(result.steps.map(step => step.score), [0, 40, 100]);

  for (const html of ['<script>alert(1)</script>', '<p style="color:red">Teks</p>', '<img src="https://example.com/a.png">', '<p>Belum ditutup']) {
    const invalid = structuredClone(generalTemplate);
    invalid.apps_data.browser.pages[url].appearance.html = html;
    const { errors } = await api('/validate', invalid, 400);
    assert.ok(errors.some(error => error.includes('appearance.html')));
  }
});

test('loads and validates every built-in scenario', async () => {
  const { data, total } = await api('');
  assert.equal(total, 5);
  assert.deepEqual(data.map(item => item.lab), ['email', 'browser', 'chat', 'cmd', 'explorer']);
  assert.deepEqual(data.map(item => item.id), FALLBACK_SCENARIO_LIST.map(item => item.id));
  for (const { id } of scenarios) {
    const { data: config } = await api(`/${id}/config`);
    assert.equal(config.scenario_id, id);
    assert.equal((await api('/validate', config)).valid, true);
  }
});

test('selects scoring or non-scoring evaluation without changing the scenario content', async () => {
  const { scoring_rules, ...base } = structuredClone(generalTemplate);
  const config = {
    ...base,
    evaluation: { mode: 'scoring', maximum: scoring_rules.max_score, threshold: scoring_rules.passing_score, rules: scoring_rules.rules },
  };
  const url = config.apps_data.browser.default_url;
  const events = [{ event: 'url_visited', target: url }, { event: 'button_clicked', target: 'konfirmasi-pemeriksaan' }];
  const wrong = { event: 'email_reported', target: 'email-panduan-portal' };
  config.evaluation.rules.push({
    id: 'salah', label: 'Email biasa dilaporkan', description: 'Umpan balik', points: 0,
    type: 'penalty', ...wrong,
  });
  const scored = await api('/preview', { config, events: [wrong, events[0], wrong, events[1]] });
  assert.equal(scored.data.mode, 'scoring');
  assert.equal(scored.data.score, 100);
  assert.deepEqual(scored.data.steps.map(step => step.score), [0, 0, 40, 40, 100]);
  config.evaluation.rules.at(-1).points = -20;
  await api('/validate', config, 400);
  config.evaluation.rules.at(-1).points = 0;

  config.evaluation.mode = 'non_scoring';
  config.evaluation.required_steps = events.map((entry, index) => ({ id: String(index), label: entry.event, ...entry }));
  await api('/validate', config, 400);
  delete config.triggers[0].when;
  config.triggers[0].actions = [{ type: 'finish', status: 'completed', title: 'Pemeriksaan selesai' }];
  const early = await api('/preview', { config, events: [events[1], { event: 'scenario_finished' }] });
  assert.equal(early.data.can_finish, false);
  assert.equal(early.data.outcome, null);
  assert.deepEqual(early.data.completed_steps, ['1']);
  const unscored = await api('/preview', { config, events });
  assert.equal(unscored.data.mode, 'non_scoring');
  assert.equal(unscored.data.outcome.status, 'completed');
  assert.equal(Object.hasOwn(unscored.data, 'score'), false);
  assert.ok(unscored.data.steps.every(step => step.awarded_rules.length === 0));
  await api('/validate', { ...config, evaluation: { mode: 'non_scoring' } }, 400);
  delete config.metadata.lab;
  const { data: session, accessToken } = await api('/sessions/preview', config, 201);
  const path = '/sessions/' + session.id;
  await api(path + '/complete', {}, 409, accessToken);
  for (const { event, target } of events) {
    await api(path + '/activities', { eventType: event, metadata: { application: 'scenario', target } }, 201, accessToken);
  }
  const { data: completed } = await api(path + '/complete', {}, 200, accessToken);
  assert.deepEqual(completed.evaluation, { mode: 'non_scoring', outcome: unscored.data.outcome });
  const abandoned = await api('/sessions/preview', config, 201);
  const closed = await api('/sessions/' + abandoned.data.id + '/complete', { abandon: true }, 200, abandoned.accessToken);
  assert.equal(closed.data.status, 'abandoned');
  assert.equal(closed.data.evaluation, undefined);

  const optionalAssessment = { ...config, triggers: [], evaluation: { mode: 'non_scoring', required_steps: [] } };
  assert.equal((await api('/validate', optionalAssessment)).valid, true);
  const practice = await api('/preview', { config: optionalAssessment, events: [{ event: 'scenario_finished' }] });
  assert.equal(practice.data.outcome.status, 'completed');
  assert.equal(practice.data.can_finish, true);
  assert.deepEqual(practice.data.completed_steps, []);
  assert.equal(Object.hasOwn(practice.data, 'score'), false);
  const practiceSession = await api('/sessions/preview', optionalAssessment, 201);
  const practiceResult = await api('/sessions/' + practiceSession.data.id + '/complete', {}, 200, practiceSession.accessToken);
  assert.equal(practiceResult.data.evaluation.outcome.status, 'completed');
});

test('one risk policy handles reports from Mail, Chat, Browser and Explorer', async () => {
  const { scoring_rules, ...config } = structuredClone(generalTemplate);
  delete config.metadata.lab;
  const risk = { id: 'verifikasi-palsu', category: 'phishing' };
  const url = config.apps_data.browser.default_url;
  const email = config.apps_data.mail.emails[0];
  email.risk = risk;
  config.apps_data.browser.pages[url].risk = risk;
  config.apps_data.chat.contacts = [{
    id: 'kontak', name: 'Kontak latihan', role: '', initials: 'KL', status: 'online',
    messages: [{ id: 'pesan', sender: 'Kontak latihan', text: 'Periksa permintaan', time: '09:00', self: false, risk }],
  }];
  const file = { name: 'Petunjuk-Latihan.txt', kind: 'Text Document', size: '1 KB', modified: 'Hari ini', risk };
  config.apps_data.browser.pages[url].downloads = [file];
  config.triggers = [];
  config.evaluation = {
    mode: 'scoring', maximum: 100, threshold: 50,
    rules: [{ id: 'lapor', label: 'Risiko dilaporkan', description: '', event: 'risk_reported', target: risk.id, type: 'positive', points: 50 }],
  };
  const sources = [
    { event: 'email_reported', target: email.id },
    { event: 'chat_reported', target: 'pesan' },
    { event: 'website_reported', target: url },
    { event: 'file_reported', target: file.name },
  ];
  for (const source of sources) {
    assert.equal((await api('/preview', { config, events: [source] })).data.score, 50);
  }
  assert.equal((await api('/preview', { config, events: sources })).data.score, 50);
  assert.equal((await api('/preview', { config, events: [{ event: 'email_reported', target: 'biasa' }] })).data.score, 0);
  config.evaluation = { mode: 'non_scoring', required_steps: [{ id: 'lapor', label: 'Lapor risiko', event: 'risk_reported', target: risk.id }] };
  const { data: session, accessToken } = await api('/sessions/preview', config, 201);
  const route = '/sessions/' + session.id;
  const { event, target } = sources[1];
  const { data: activity } = await api(route + '/activities', { eventType: event, metadata: { application: 'scenario', target } }, 201, accessToken);
  assert.equal(activity.metadata.target, target);
  assert.equal((await api(route + '/complete', {}, 200, accessToken)).data.evaluation.outcome.status, 'completed');
});

test('the phishing examples give points or feedback according to their evaluation mode', async () => {
  const scoringConfig = require('../docs/skenario-coba-scoring.json');
  const nonScoringConfig = require('../docs/skenario-coba-nonscoring.json');
  assert.deepEqual(scoringConfig.apps_data, nonScoringConfig.apps_data);
  assert.deepEqual(scoringConfig.triggers, nonScoringConfig.triggers);
  for (const file of ['skenario-coba-scoring', 'skenario-coba-nonscoring']) {
    const config = require(`../docs/${file}.json`);
    assert.equal((await api('/validate', config)).valid, true);
    const emails = config.apps_data.mail.emails;
    const marked = emails.filter(email => email.risk?.category === 'phishing');
    assert.equal(emails.length, 10);
    assert.equal(marked.length, 1);
    const [email] = marked;
    const run = new ScenarioRun(config);
    const scoring = config.evaluation.mode === 'scoring';
    const safe = run.dispatch({ event: 'url_visited', target: config.apps_data.browser.default_url });
    assert.equal(safe.feedback, undefined);
    assert.equal(run.dispatch({ event: 'email_opened', target: emails[0].id }).feedback, undefined);
    const opened = run.dispatch({ event: 'email_opened', target: email.id });
    assert.equal(opened.feedback.type, 'positive');
    assert.equal(opened.score_delta, scoring ? 30 : 0);
    assert.equal(run.dispatch({ event: 'email_opened', target: email.id }).feedback, undefined);
    for (const action of [
      { event: 'email_link_clicked', target: email.links[0].url },
      { event: 'url_visited', target: email.links[0].url },
      { event: 'email_replied', target: email.id },
    ]) {
      const wrong = run.dispatch(action);
      assert.equal(wrong.score_delta, 0);
      assert.equal(wrong.feedback.type, 'penalty');
      assert.match(wrong.feedback.message, /Seharusnya kamu memeriksanya dengan baik/);
    }
    if (!scoring) assert.equal(run.canFinish, false);
    const reported = run.dispatch({ event: 'email_reported', target: email.id });
    assert.equal(reported.feedback.type, 'positive');
    assert.equal(reported.score_delta, scoring ? 70 : 0);
    assert.equal(run.score, scoring ? 100 : 0);
    assert.equal(run.outcome?.status, 'completed');

    const browserRun = new ScenarioRun(config);
    browserRun.dispatch({ event: 'email_opened', target: email.id });
    assert.equal(browserRun.dispatch({ event: 'website_reported', target: email.links[0].url }).score_delta, scoring ? 70 : 0);
    assert.equal(browserRun.outcome?.status, 'completed');
  }
});

test('the example phishing inboxes contain nine routine emails and one scored phishing email', async () => {
  assert.deepEqual(scenarioConfigs['email-phishing-basic'], emailPhishing);
  for (const id of ['email-phishing-basic', 'lab-email-phishing']) {
    const { data: serverConfig } = await api(`/${id}/config`);
    if (id === 'email-phishing-basic') assert.deepEqual(serverConfig.apps_data.mail.emails, emailPhishing.apps_data.mail.emails);
    const expected = serverConfig.apps_data.mail.emails.map(email => email.id);
    assert.deepEqual(FALLBACK_SCENARIOS[id].apps_data.mail.emails.map(email => email.id), expected);
    for (const config of [serverConfig, FALLBACK_SCENARIOS[id]]) {
      const emails = config.apps_data.mail.emails;
      assert.equal(emails.length, 10);
      assert.equal(new Set(emails.map(email => email.id)).size, 10);
      const phishing = emails.filter(email => email.is_phishing === true);
      assert.equal(phishing.length, 1);
      assert.ok(emails.indexOf(phishing[0]) > 0 && emails.at(-1) !== phishing[0]);

      const run = new ScenarioRun(config);
      for (const email of emails.filter(item => item.is_phishing === false)) {
        assert.equal(run.dispatch({ event: 'email_opened', target: email.id }).feedback, undefined);
        assert.equal(run.dispatch({ event: 'email_reported', target: email.id }).feedback, undefined);
      }
      assert.equal(run.score, 0);
      run.dispatch({ event: 'email_opened', target: phishing[0].id });
      assert.equal(run.dispatch({ event: 'email_reported', target: phishing[0].id }).feedback.type, 'positive');

      const mistakenRun = new ScenarioRun(config);
      const link = phishing[0].links[0];
      assert.equal(mistakenRun.dispatch({ event: 'email_link_clicked', target: link.url }).feedback.type, 'penalty');
    }
  }
});

test('each of the six LABs scores its exercises and replays activities on the backend', async () => {
  const counts = { email: 7, browser: 8, explorer: 6, cmd: 5, chat: 5, system: 5 };
  for (const [lab, count] of Object.entries(counts)) assert.equal(labScenarios.filter(item => item.metadata.lab === lab).length, count);
  for (const config of labScenarios) {
    const id = config.scenario_id;
    const run = new ScenarioRun(config);
    const [inspect, respond, mistake] = config.scoring_rules.rules;
    assert.equal(run.dispatch(respond).score_delta, 0, id + ' must inspect first');
    assert.equal(run.dispatch(inspect).score_delta, 35, id);
    assert.equal(run.dispatch(inspect).score_delta, 0, id);
    if (mistake) {
      const incorrect = new ScenarioRun(config);
      incorrect.dispatch(inspect);
      assert.equal(incorrect.dispatch(mistake).score_delta, -35, id);
      assert.equal(incorrect.outcome.status, 'failed', id);
    }
    const incomplete = new ScenarioRun(config);
    incomplete.dispatch({ event: 'scenario_finished' });
    assert.equal(incomplete.outcome.status, 'failed', id);

    const { data: session, accessToken } = await api('/' + id + '/start', {}, 201);
    const path = '/sessions/' + session.id;
    if (config.metadata.lab === 'browser') {
      const url = config.apps_data.browser.bookmarks[0].url;
      const { data } = await api(path + '/browser/navigate', { url, scenarioId: id }, 200, accessToken);
      assert.equal(data.url, url, id);
      assert.ok(data.page.body, id);
    }
    for (const action of [inspect, respond, { event: 'scenario_finished' }]) {
      const { data } = await api(path + '/activities', { eventType: action.event, eventId: crypto.randomUUID(), metadata: {
        application: 'scenario', target: action.target, password: 'discard this',
      } }, 201, accessToken);
      assert.equal(data.metadata.target, action.target, id);
      assert.equal(data.metadata.password, undefined, id);
    }
    assert.equal(run.dispatch(respond).score_delta, 65, id);
    run.dispatch({ event: 'scenario_finished' });
    const { data: completed } = await api(path + '/complete', {}, 200, accessToken);
    assert.deepEqual(completed.evaluation, { score: 100, maxScore: 100, outcome: run.outcome }, id);
    assert.equal(run.outcome.status, 'passed', id);
  }
});

test('R2 refresh exposes valid exercises and pins the configuration in an active session', async () => {
  const config = { ...labScenarios.find(item => item.metadata.lab === 'browser'), scenario_id: 'lab-browser-r2-test' };
  const entries = [config, { scenario_id: 'invalid-scenario' }, labScenarios[0]];
  try {
    await refreshR2Catalog({ get: async key => {
      assert.equal(key, 'scenarios/catalog.json');
      return { size: 10, json: async () => entries };
    } });
    const { data: catalog } = await api('');
    assert.equal(catalog.length, 5);
    const { data: customCatalog } = await api('?source=custom');
    assert.deepEqual(customCatalog.map(item => item.id), [config.scenario_id]);
    const { data: session, accessToken } = await api('/' + config.scenario_id + '/start', {}, 201);
    replaceRemoteScenarios([]);
    await api('/' + config.scenario_id + '/config', undefined, 404);
    const url = config.apps_data.browser.bookmarks[0].url;
    await api('/sessions/' + session.id + '/browser/navigate', { url, scenarioId: config.scenario_id }, 200, accessToken);
    await api('/sessions/' + session.id + '/complete', {}, 200, accessToken);
  } finally { replaceRemoteScenarios([]); }
});

test('admin catalog requires authorization and a current revision to publish scenarios', async () => {
  let saved;
  const bucket = {
    get: async () => saved,
    put: async (_key, json, { onlyIf }) => {
      if (saved ? onlyIf.etagMatches !== saved.etag : onlyIf.etagDoesNotMatch !== '*') return null;
      saved = { size: Buffer.byteLength(json), etag: crypto.randomUUID(), json: async () => JSON.parse(json) };
      return saved;
    },
  };
  const token = 'catalog-test-only';
  const env = { SCENARIO_BUCKET: bucket, SCENARIO_ADMIN_TOKEN: token };
  const url = 'https://example.test/api/scenarios/admin/catalog';
  const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
  const put = (entries, revision) => manageCatalog(new Request(url, {
    method: 'PUT', headers, body: JSON.stringify({ entries, revision }),
  }), env);
  const custom = { ...generalTemplate, scenario_id: 'published-example', metadata: { ...generalTemplate.metadata } };
  delete custom.metadata.lab;
  try {
    assert.equal((await manageCatalog(new Request(url), env)).status, 401);
    assert.equal((await manageCatalog(new Request(url, { headers }), {})).status, 503);
    assert.equal((await put([{ scenario_id: 'broken' }], null)).status, 400);
    const response = await put([custom], null);
    assert.equal(response.status, 200);
    assert.equal((await api('?source=custom')).data.find(item => item.id === custom.scenario_id).title, custom.metadata.title);
    const { data } = await (await manageCatalog(new Request(url, { headers }), env)).json();
    assert.deepEqual(data.entries, [custom]);
    assert.equal((await put([], null)).status, 409);
    assert.equal((await put([], data.revision)).status, 200);
    await api('/' + custom.scenario_id + '/config', undefined, 404);
  } finally { replaceRemoteScenarios([]); }
});

test('the five curated exercises finish through their app actions and score on the backend', async () => {
  const event = (event, target) => ({ event, target });
  const typoUrl = 'https://portal.mtn.test/';
  const exercises = [
    { id: 'email-phishing-basic', correct: [event('email_opened', 'mail-phish-1'), event('url_visited', 'https://portal.mtm.test'), event('email_reported', 'mail-phish-1')],
      wrong: event('email_link_clicked', 'https://verifikasi-mtm.test/verify'), recovery: true },
    { id: 'lab-browser-typosquatting', correct: [event('url_visited', typoUrl), event('website_reported', typoUrl)],
      wrong: event('warning_ignored', typoUrl) },
    { id: 'teams-access-verification', correct: [event('file_opened', 'Prosedur Akses.txt'), event('chat_replied', 'meja-bantuan')],
      wrong: event('chat_replied', 'mitra-proyek') },
    { id: 'terminal-endpoint-triage', correct: [event('file_opened', 'Catatan Triase.txt'), event('terminal_command', 'statusendpoint'), event('terminal_command', 'catatinsiden')],
      wrong: event('terminal_command', 'tutupinsiden') },
    { id: 'document-backup-recovery', correct: [event('file_opened', 'Daftar Versi.txt'), event('url_visited', 'https://portal.mtm.test/pemulihan'), event('file_opened', 'Proyek - Cadangan.docx')],
      wrong: event('file_opened', 'Proyek - Arsip Lama.docx') },
  ];
  for (const { id, correct, wrong, recovery } of exercises) {
    for (const config of [scenarioConfigs[id], FALLBACK_SCENARIOS[id]]) {
      const run = new ScenarioRun(config);
      for (const action of correct.slice(0, -1)) run.dispatch(action);
      assert.equal(run.outcome, null, id);
      run.dispatch(correct.at(-1));
      assert.equal(run.outcome?.status, 'passed', id);
      assert.equal(run.score, 100, id);
      const mistake = new ScenarioRun(config);
      assert.equal(mistake.dispatch(wrong).feedback?.type, 'penalty', id);
      assert.equal(mistake.outcome?.status, recovery ? undefined : 'failed', id);
    }

    const { data: session, accessToken } = await api(`/${id}/start`, {}, 201);
    const path = `/sessions/${session.id}`;
    for (const { event: eventType, target } of correct) {
      const metadata = eventType === 'terminal_command' ? { application: 'terminal', target, scenarioAction: true } : { application: 'scenario', target };
      await api(path + '/activities', { eventType, metadata }, 201, accessToken);
    }
    const { data } = await api(path + '/complete', {}, 200, accessToken);
    assert.equal(data.evaluation?.outcome?.status, 'passed', id);
    assert.equal(data.evaluation?.score, 100, id);
  }
});

test('protected browser pages are scoped to an active, unexpired session', async t => {
  const scenarioId = 'email-phishing-basic';
  const { data: manifest } = await api('/' + scenarioId + '/config');
  const url = manifest.apps_data.browser.default_url;
  assert.ok(url);
  assert.ok(Object.values(manifest.apps_data.browser.pages).every(page => !page.body && !page.form));
  const { accessToken, data: session } = await api('/' + scenarioId + '/start', {}, 201);
  assert.match(accessToken, /^[a-f0-9]{64}$/);
  const base = '/sessions/' + session.id;
  const navigate = base + '/browser/navigate';
  const input = { scenarioId, url };
  await api(navigate, input, 401);
  await api(navigate, input, 401, 'wrong-token');
  await api(navigate, { ...input, scenarioId: 'suspicious-website' }, 403, accessToken);
  await api(navigate, { ...input, url: 'https://unlisted.test/' }, 404, accessToken);
  await api(navigate, { ...input, url: 'file:///private.txt' }, 400, accessToken);
  const result = await api(navigate, input, 200, accessToken);
  assert.ok(result.data.page.body);
  assert.equal(result.data.url, parseScenarioUrl(url).href);
  await api(base + '/complete', {}, 200, accessToken);
  await api(navigate, input, 409, accessToken);
  const expiring = await api('/' + scenarioId + '/start', {}, 201);
  t.mock.method(Date, 'now', () => Date.parse(expiring.data.expiresAt) + 1);
  await api('/sessions/' + expiring.data.id + '/browser/navigate', input, 410, expiring.accessToken);
});

test('browser activity is private, deduplicated and excludes arbitrary metadata', async () => {
  const { accessToken, data: session } = await api('/email-phishing-basic/start', {}, 201);
  const path = '/sessions/' + session.id + '/activities';
  const eventId = crypto.randomUUID();
  const payload = { eventId, eventType: 'form_submitted', metadata: {
    application: 'browser', tabId: 2, url: 'https://portal.mtm.test/?session=private#secret', secret: 'never store',
  } };
  await api(path, payload, 401);
  await api(path, payload, 201, accessToken);
  await api(path, payload, 201, accessToken);
  await api(path, undefined, 401);
  const { data } = await api(path, undefined, 200, accessToken);
  assert.equal(data.length, 1);
  assert.equal(data[0].id, eventId);
  assert.equal(data[0].sessionId, session.id);
  assert.equal(data[0].scenarioId, session.scenarioId);
  assert.ok(Number.isFinite(Date.parse(data[0].timestamp)));
  assert.deepEqual(data[0].metadata, { application: 'browser', tabId: 2, url: 'https://portal.mtm.test' });
});

test('terminal activity records a bounded result without command arguments', async () => {
  const { accessToken, data: session } = await api('/email-phishing-basic/start', {}, 201);
  const route = '/sessions/' + session.id + '/activities';
  const metadata = { application: 'terminal', command: 'del', category: 'file', result: 'error', risky: true, durationMs: 14 };
  const request = { eventType: 'terminal_command', eventId: crypto.randomUUID(), metadata: { ...metadata, raw: 'del secret.txt', arguments: 'secret.txt' } };
  await api(route, request, 401);
  await api(route, request, 201, accessToken);
  const { data } = await api(route, undefined, 200, accessToken);
  assert.deepEqual(data[0].metadata, metadata);
  assert.ok(Number.isFinite(Date.parse(data[0].timestamp)));
});

test('normalizes equivalent URLs while retaining security-relevant differences', () => {
  const safe = 'https://portal.mtm.test/';
  const page = { title: 'Portal resmi' };
  const index = indexScenarioPages({ 'https://PORTAL.MTM.TEST:443': page });
  assert.equal(parseScenarioUrl('https://PORTAL.MTM.TEST:443')?.href, safe);
  assert.equal(index.get(safe), page);
  assert.notEqual(parseScenarioUrl('http://portal.mtm.test/')?.href, safe);
  assert.notEqual(parseScenarioUrl('https://portal.mtm.test.demo.test/')?.href, safe);
  assert.notEqual(parseScenarioUrl('https://porta1.mtm.test/')?.href, safe);
  assert.notEqual(parseScenarioUrl('https://portal.mtm.test/Path')?.href, parseScenarioUrl('https://portal.mtm.test/path')?.href);
  assert.equal(parseScenarioUrl('mailto:test@mtm.test'), null);
  assert.equal(parseScenarioUrl('https://user@portal.mtm.test/'), null);
});

test('classifies public, training, restricted, unsupported and malformed addresses', () => {
  const training = 'https://portal.mtm.test/security';
  const policy = { training: new Set([browserPath(new URL(training))]), protectedOrigins: new Set(['https://sat.example.com']) };
  for (const address of ['https://github.com/', 'http://www.wikipedia.org/', 'https://8.8.8.8/']) {
    assert.equal(classifyBrowserUrl(address, policy).kind, 'GENERAL_PUBLIC_URL');
  }
  assert.equal(classifyBrowserUrl(training + '?ignored=1', policy).kind, 'TRAINING_SCENARIO_URL');
  for (const address of ['http://127.1/', 'https://[::ffff:7f00:1]/', 'https://100.64.0.1/', 'https://sat.example.com/api', 'https://user:pass@example.com/']) {
    assert.equal(classifyBrowserUrl(address, policy).kind, 'RESTRICTED_URL');
  }
  for (const address of ['file:///C:/Windows/', 'javascript:void(0)', 'data:text/html,hello', 'mailto:alice@example.com']) {
    assert.equal(classifyBrowserUrl(address, policy).kind, 'UNSUPPORTED_PROTOCOL');
  }
  assert.equal(classifyBrowserUrl('https://[invalid]/', policy).kind, 'INVALID_URL');
  assert.deepEqual(parseBrowserInput('github.com'), { type: 'url', value: 'https://github.com' });
  assert.deepEqual(parseBrowserInput('microsoft webview2'), { type: 'search', value: 'microsoft webview2' });
  assert.equal(publicHistoryAddress('https://example.com/docs?key=private#secret'), 'https://example.com/docs');
  assert.equal(publicHistoryAddress('https://example.com/oauth/callback?code=private'), 'https://example.com/');
});

test('browser history keeps training and WebView2 entries distinct across redirects and traversal', () => {
  const portal = 'https://portal.mtm.test/';
  const first = 'https://example.com/';
  const second = 'https://www.wikipedia.org/';
  const third = 'https://github.com/';
  let tab = { history: [portal], index: 0 };
  tab = commitBrowserHistory(tab, first, true, {});
  tab = commitBrowserHistory(tab, second, true, {});
  assert.deepEqual(tab, { history: [portal, first, second], liveHistory: [false, true, true], index: 2 });
  tab = commitBrowserHistory(tab, first, true, { index: 1 });
  assert.deepEqual(tab.history, [portal, first, second]);
  assert.equal(tab.index, 1);
  tab = commitBrowserHistory(tab, third, true, { reload: true });
  assert.deepEqual(tab.history, [portal, third, second]);
  tab = commitBrowserHistory(tab, portal, false, { index: 0 });
  tab = commitBrowserHistory(tab, first, true, {});
  assert.deepEqual(tab, { history: [portal, first], liveHistory: [false, true], index: 1 });
  assert.deepEqual(commitBrowserHistory(tab, first, true, {}), tab);
});

test('requires an active session for declared live visits and virtual browser downloads', async () => {
  const scenarioId = 'browser-authorization-test';
  const config = structuredClone(template);
  config.scenario_id = scenarioId;
  const browser = config.apps_data.browser;
  const url = browser.default_url;
  const file = { name: 'Panduan.txt', size: '1 KB', kind: 'Text Document', modified: '2026-01-01' };
  browser.pages[url].auto_download = true;
  delete browser.pages[url].downloads;
  const missing = await api('/validate', config, 400);
  assert.ok(missing.errors.some(error => error.includes('auto_download')));
  browser.pages[url].downloads = [file];
  const liveUrl = browser.live_urls[0];
  scenarioConfigs[scenarioId] = config;
  scenarios.push({ ...scenarios[0], id: scenarioId });
  try {
    const { accessToken, data: session } = await api('/' + scenarioId + '/start', {}, 201);
    const route = `/sessions/${session.id}`;
    const navigate = route + '/browser/navigate';
    const visit = { scenarioId, url: liveUrl, kind: 'live-visit', tabId: 3 };
    const download = { scenarioId, url, kind: 'download', fileName: file.name };
    await api(navigate, visit, 401);
    await api(navigate, { ...visit, url: 'https://www.wikipedia.org/' }, 404, accessToken);
    await api(navigate, visit, 200, accessToken);
    const { data: activity } = await api(route + '/activities', undefined, 200, accessToken);
    assert.deepEqual(activity.map(event => [event.eventType, event.metadata]), [
      ['url_visited', { application: 'browser', url: new URL(liveUrl).origin, tabId: 3 }],
    ]);
    const { data: loaded } = await api(navigate, { scenarioId, url }, 200, accessToken);
    assert.equal(loaded.page.auto_download, true);
    await api(navigate, download, 401);
    await api(navigate, { ...download, fileName: 'Lain.exe' }, 404, accessToken);
    assert.deepEqual((await api(navigate, download, 200, accessToken)).data, file);
    await api(route + '/complete', {}, 200, accessToken);
    await api(navigate, visit, 409, accessToken);
    await api(navigate, download, 409, accessToken);
  } finally {
    scenarios.pop();
    delete scenarioConfigs[scenarioId];
  }
});

test('authorizes imported training from a validated preview without using the catalog scenario', async () => {
  const config = structuredClone(template);
  config.scenario_id = 'email-phishing-basic';
  const url = config.apps_data.browser.default_url;
  config.apps_data.browser.pages[url].title = 'Authorized imported page';
  await api('/sessions/preview', { scenario_id: config.scenario_id }, 400);
  const { data: session, accessToken } = await api('/sessions/preview', config, 201);
  assert.equal(session.mode, 'preview');
  const route = `/sessions/${session.id}`;
  const response = await api(route + '/browser/navigate', { url, scenarioId: config.scenario_id }, 200, accessToken);
  assert.equal(response.data.page.title, 'Authorized imported page');
  assert.deepEqual(response.data.page.appearance, config.apps_data.browser.pages[url].appearance);
  await api(route + '/complete', {}, 200, accessToken);
});

test('redirects resolve only within the scenario and stop at warning pages', () => {
  const start = 'https://demo.test/start';
  const final = 'https://demo.test/final';
  const pages = indexScenarioPages({ [start]: { redirect_to: final }, [final]: { warning: 'certificate' } });
  assert.equal(resolveScenarioPage(pages, start).url, final);
  pages.set(final, { redirect_to: start });
  assert.equal(resolveScenarioPage(pages, start), undefined);
  pages.set(final, { redirect_to: 'https://outside.test/' });
  assert.equal(resolveScenarioPage(pages, start), undefined);
});

test('equivalent URLs activate scoring, triggers, and prior-event conditions', async () => {
  const report = { event: 'email_reported', target: 'email-latihan-1' };
  const events = [{ event: 'url_visited', target: 'https://PORTAL.MTM.TEST:443/keamanan' }, report];
  const { data } = await api('/preview', { config: template, events });
  assert.equal(data.score, 100);
  assert.equal(data.outcome.status, 'passed');
  const skipped = await api('/preview', { config: template, events: [report, events[0]] });
  assert.equal(skipped.data.score, 40);
  assert.equal(skipped.data.outcome.status, 'completed');
  assert.equal(skipped.data.steps.at(-1).ignored, true);
});

test('step feedback reports applied points and acknowledges unscored failures', () => {
  const config = structuredClone(template);
  config.scoring_rules.max_score = 50;
  config.scoring_rules.rules = [
    { id: 'done', event: 'email_reported', label: 'Email dilaporkan', points: 60, type: 'positive' },
    { id: 'mistake', event: 'file_opened', label: 'File berbahaya dibuka', points: -65, type: 'penalty' },
  ];
  config.triggers = [{
    id: 'failure', event: 'app_opened', target: 'terminal', actions: [
      { type: 'finish', status: 'failed', title: 'Tinjauan belum selesai' },
    ],
  }];

  const run = new ScenarioRun(config);
  const correct = run.dispatch({ event: 'email_reported' });
  assert.equal(correct.score_delta, 50);
  assert.equal(correct.feedback.type, 'positive');
  const repeated = run.dispatch({ event: 'email_reported' });
  assert.equal(repeated.score_delta, 0);
  assert.equal(repeated.feedback, undefined);

  const incorrect = run.dispatch({ event: 'file_opened' });
  assert.equal(incorrect.score_delta, -50);
  assert.equal(incorrect.feedback.type, 'penalty');
  assert.equal(run.dispatch({ event: 'file_opened' }).score_delta, 0);

  const failed = run.dispatch({ event: 'app_opened', target: 'terminal' });
  assert.equal(failed.score_delta, 0);
  assert.deepEqual(failed.feedback, { type: 'penalty', label: 'Tinjauan belum selesai' });
  const ignored = run.dispatch({ event: 'email_reported' });
  assert.equal(ignored.ignored, true);
  assert.equal(ignored.score_delta, 0);
});

test('virtual downloads and a reported email are scored once', async () => {
  const visit = (event, target) => ({ event, target });
  const events = [
    visit('file_opened', 'Panduan Unduhan.txt'),
    visit('file_downloaded', 'Panduan Unduhan.txt'),
    visit('file_downloaded', 'Panduan Unduhan.txt'),
    visit('file_opened', 'Panduan Unduhan.txt'),
    visit('file_downloaded', 'Catatan Tim.txt'),
    visit('file_opened', 'Catatan Tim.txt'),
    visit('email_reported', 'permintaan-verifikasi'),
    visit('email_reported', 'permintaan-verifikasi'),
  ];
  const { data } = await api('/preview', { config: downloadDemo, events });
  assert.deepEqual(data.steps.map(step => step.score), [0, 0, 20, 20, 50, 60, 75, 100, 100]);
});

test('validation reports paths to malformed scenario data', async () => {
  const invalid = structuredClone(downloadDemo);
  invalid.initial_desktop.focused_window = 'chat';
  const response = await api('/validate', invalid, 400);
  assert.equal(response.valid, false);
  assert.ok(response.errors.some(error => error.includes('initial_desktop.focused_window')));
});

test('publishes a schema and replays buttons and repeatable scoring from imported JSON', async () => {
  assert.deepEqual(await api('/schema'), SCENARIO_JSON_SCHEMA);
  assert.ok((await api('/capabilities')).data.events.includes('button_clicked'));
  const config = structuredClone(template);
  const button = { event: 'button_clicked', target: 'catat-pemeriksaan' };
  config.triggers.push({ id: 'catat-lagi-dari-trigger', ...button, actions: [{ type: 'award_rule', rule_id: 'bonus-catatan' }] });
  assert.equal((await api('/validate', config)).valid, true);
  const events = [
    { event: 'button_clicked', target: 'tanya-tim-sat' },
    { event: 'button_clicked', target: 'lihat-catatan-sat' },
    { event: 'url_visited', target: config.apps_data.browser.default_url },
    button, button, button,
    { event: 'email_reported', target: 'email-latihan-1' },
  ];
  const run = new ScenarioRun(config);
  assert.equal(run.dispatch({ event: 'button_clicked', target: 'tidak-dikenal' }).ignored, true);
  const steps = events.map(event => run.dispatch(event));
  assert.deepEqual(steps[0].effects, [{ type: 'open_app', app: 'chat' }]);
  assert.equal(steps[1].effects[0].type, 'add_chat_message');
  assert.deepEqual(steps.map(step => step.score_delta), [0, 0, 40, 5, 5, 0, 50]);
  assert.equal(steps[3].feedback.message, config.scoring_rules.rules[0].feedback_message);
  assert.equal(run.outcome?.status, 'passed');

  const { data: preview } = await api('/preview', { config, events });
  assert.deepEqual(preview.steps.slice(1).map(step => step.score), [0, 0, 40, 45, 50, 50, 100]);
  const { data: session, accessToken } = await api('/sessions/preview', config, 201);
  const base = `/sessions/${session.id}`;
  const { data: { page } } = await api(base + '/browser/navigate', { url: config.apps_data.browser.default_url, scenarioId: config.scenario_id }, 200, accessToken);
  assert.equal(page.buttons[0].id, button.target);
  await api(base + '/activities', { eventType: 'button_clicked', metadata: { application: 'scenario', target: 'tidak-dikenal' } }, 400, accessToken);
  for (const { event: eventType, target } of events) {
    await api(base + '/activities', { eventType, metadata: { application: 'scenario', target } }, 201, accessToken);
  }
  const { data: completed } = await api(base + '/complete', {}, 200, accessToken);
  assert.equal(completed.evaluation.score, run.score);
  assert.deepEqual(completed.evaluation.outcome, run.outcome);
});

test('validates optional Android and iOS profiles without changing Windows or scoring', async () => {
  const config = structuredClone(template);
  const profile = { enabled_apps: ['mail', 'browser'], home_apps: ['mail', 'browser'], start_app: 'mail' };
  config.platforms = { android: profile, ios: { ...profile, home_apps: ['browser', 'mail'] } };
  assert.deepEqual((await api('/capabilities')).data.mobile_platforms, ['android', 'ios']);
  assert.equal((await api('/validate', config)).valid, true);
  const event = { event: 'url_visited', target: config.apps_data.browser.default_url };
  assert.deepEqual(new ScenarioRun(config).dispatch(event), new ScenarioRun(template).dispatch(event));

  const invalid = { ...config, platforms: { android: { ...profile, start_app: 'terminal' } } };
  assert.ok((await api('/validate', invalid, 400)).errors.some(error => error.includes('platforms.android.start_app')));
  assert.ok((await api('/validate', { ...config, platforms: { windows: profile } }, 400)).errors.some(error =>
    error.includes('platforms.windows')));
});

test('rejects invalid app restrictions, duplicate buttons, unknown targets and repeat counts', async () => {
  const invalid = structuredClone(template);
  invalid.initial_desktop.desktop_icons.push('run');
  invalid.apps_data.mail.emails[0].buttons.push({ id: 'catat-pemeriksaan', label: 'Duplikat' });
  invalid.triggers.push({ id: 'salah-target', event: 'button_clicked', target: 'tidak-dikenal', actions: [{ type: 'open_app', app: 'run' }] });
  const { errors } = await api('/validate', invalid, 400);
  assert.ok(errors.some(error => error.includes('initial_desktop.desktop_icons')));
  assert.ok(errors.some(error => error.includes('actions[0].app')));
  assert.ok(errors.some(error => error.includes('buttons[1].id')));
  assert.ok(errors.some(error => error.includes('.target')));

  const badCount = structuredClone(template);
  badCount.scoring_rules.rules[0].max_awards = 0;
  assert.ok((await api('/validate', badCount, 400)).errors[0].includes('max_awards'));
});

test('validates template colors and button labels before opening a preview session', async () => {
  const invalid = structuredClone(template);
  const appearance = invalid.apps_data.browser.pages[invalid.apps_data.browser.default_url].appearance;
  appearance.colors.accent = 'url(https://example.com/color)';
  appearance.copy.login_button = ' ';
  const { errors } = await api('/validate', invalid, 400);
  assert.ok(errors.some(error => error.includes('appearance.colors.accent')));
  assert.ok(errors.some(error => error.includes('appearance.copy.login_button')));
  await api('/sessions/preview', invalid, 400);
});

test('accepts virtual preview data and rejects unsafe or unsupported image input', async () => {
  assert.equal((await api('/validate', downloadDemo)).valid, true);
  const invalid = structuredClone(downloadDemo);
  const photo = invalid.apps_data.explorer.folders.Documents.find(file => file.kind === 'PNG Image');
  assert.equal(isPreviewPng(photo.preview.png_base64), true);
  photo.preview.png_base64 = 'https://mtm.test/diagram.png';
  const { errors } = await api('/validate', invalid, 400);
  assert.ok(errors.some(error => error.includes('preview.png_base64')));
  assert.equal(explorerFileKind({ name: 'Panduan.PDF', kind: 'Text Document', size: '', modified: '' }), 'PDF Document');
  assert.equal(explorerFileKind({ name: 'Panduan.pdf.EXE', kind: 'PDF Document', size: '', modified: '' }), 'Executable');
});

test('validates semantic document previews and JPEG dimensions and recognizes final extensions', async () => {
  const view = structuredClone(downloadDemo);
  view.apps_data.explorer.folders.Documents[0].preview.pages[0][0] = { type: 'script', text: 'unused' };
  const { errors } = await api('/validate', view, 400);
  assert.ok(errors.some(error => error.includes('preview.pages[0][0].type')));

  // Only the validated frame header is needed to exercise the dimension check.
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 32, 0, 48, 1, 1, 0x11, 0, 0xff, 0xd9]);
  assert.equal(isPreviewJpeg(jpeg.toString('base64')), true);
  jpeg[7] = 9;
  assert.equal(isPreviewJpeg(jpeg.toString('base64')), false);
  assert.equal(isPreviewJpeg('data:image/jpeg;base64,' + jpeg.toString('base64')), false);
  assert.equal(describeFile({ name: 'Laporan.JPG', kind: 'Text Document' }).format, 'image');
  assert.equal(describeFile({ name: 'Template.JSON', kind: 'Text Document' }).format, 'code');
  assert.equal(describeFile({ name: 'Panduan.pdf.CMD. ', kind: 'PDF Document' }).format, 'executable');
  assert.equal(describeFile({ name: 'Folder.pdf', kind: 'Folder' }).format, 'folder');
  assert.deepEqual(parsePreviewDelimited('\uFEFFJudul,Catatan\r\nA,"Dua, item"\r\nB,"Baris satu\nBaris dua dan ""kutipan"""\r\n'), [
    ['Judul', 'Catatan'], ['A', 'Dua, item'], ['B', 'Baris satu\nBaris dua dan "kutipan"'],
  ]);
});
