/* eslint-disable @typescript-eslint/no-require-imports -- Tests transpile the frontend TypeScript to CommonJS. */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    fileName: filename,
  });
  module._compile(outputText, filename);
};

const { parseScenarioJson } = require('../app/services/scenarioImport.ts');
const { ScenarioRun } = require('../shared/scenarioEngine.ts');
const template = require('../public/scenario-template.json');

test('imports a JSONC scenario with line comments and preserves URLs and // inside strings', () => {
  const config = structuredClone(template);
  config.metadata.description = 'Periksa "https://portal-latihan.test/panduan" // tautan simulasi';
  const data = JSON.stringify(config, null, 2).replace('"metadata": {', '"metadata": { // Petunjuk pengisian');

  assert.deepEqual(parseScenarioJson('// Template admin\r\n' + data + ' // Selesai'), config);
  assert.deepEqual(parseScenarioJson(JSON.stringify(config)), config);
  assert.throws(() => parseScenarioJson('{ // Isi konfigurasi\n"scenario_id": }'), /JSON atau JSONC/);
});

test('the six-email template scores only the suspicious email and supports non-scoring', () => {
  const source = readFileSync(require.resolve('../public/template-skenario-sederhana.jsonc'), 'utf8');
  const base = parseScenarioJson(source);
  assert.deepEqual(Object.keys(base.platforms), ['android', 'ios']);
  assert.equal(base.platforms.android.start_app, 'mail');
  assert.equal(base.platforms.ios.start_app, 'mail');
  const { platforms, ...windowsOnly } = base;
  assert.deepEqual(parseScenarioJson(JSON.stringify(windowsOnly)).initial_desktop, base.initial_desktop);
  const emails = base.apps_data.mail.emails;
  const email = emails.find(item => item.risk?.category === 'phishing');
  assert.equal(emails.length, 6);
  assert.equal(emails.filter(item => item.risk).length, 1);
  assert.ok(base.apps_data.browser.pages[email.links[0].url]);
  const open = { event: 'email_opened', target: email.id };
  const finish = { event: 'scenario_finished' };
  const exercise = new ScenarioRun(base);
  assert.equal(base.evaluation.mode, 'scoring');
  for (const regular of emails.filter(item => item !== email)) {
    assert.equal(exercise.dispatch({ event: 'email_opened', target: regular.id }).score_delta, 0);
    assert.equal(exercise.dispatch({ event: 'email_reported', target: regular.id }).score_delta, 0);
  }
  assert.equal(exercise.dispatch(open).score_delta, 30);
  assert.equal(exercise.dispatch(open).score_delta, 0);
  assert.equal(exercise.dispatch({ event: 'email_link_clicked', target: 'https://contoh.test/' }).feedback, undefined);
  const alert = exercise.dispatch({ event: 'email_link_clicked', target: email.links[0].url });
  assert.equal(alert.feedback.type, 'penalty');
  assert.equal(alert.score_delta, 0);
  const report = { event: 'email_reported', target: email.id };
  assert.equal(exercise.dispatch(report).score_delta, 70);
  assert.equal(exercise.dispatch(report).score_delta, 0);
  assert.equal(exercise.score, 100);
  exercise.dispatch(finish);
  assert.equal(exercise.outcome.status, 'passed');

  const examples = Array.from(source.matchAll(/^  \/\/ "evaluation": \{\r?\n(?:(?:  \/\/ [^\r\n]*)\r?\n)*?^  \/\/ \}/gm),
    ([block]) => JSON.parse('{' + block.replace(/^  \/\/ /gm, '') + '}').evaluation);
  assert.deepEqual(examples.map(example => example.mode), ['non_scoring']);
  const nonScoring = new ScenarioRun(parseScenarioJson(JSON.stringify({ ...base, evaluation: examples[0] })));
  assert.equal(nonScoring.canFinish, false);
  assert.equal(nonScoring.dispatch(report).score_delta, 0);
  assert.equal(nonScoring.canFinish, true);
});
