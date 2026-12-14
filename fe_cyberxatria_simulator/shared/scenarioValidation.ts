import {
  BROWSER_PAGE_LAYOUTS, BROWSER_PAGE_THEMES, getPointsEvaluation, isBrowserPageColor,
  SCENARIO_APPS, SCENARIO_BUTTON_VARIANTS, SCENARIO_CATEGORIES, SCENARIO_EVENTS, SCENARIO_LABS,
  SCENARIO_MOBILE_PLATFORMS, SCENARIO_OS_VERSIONS, SCENARIO_OUTCOMES, SCENARIO_RISK_CATEGORIES, SCENARIO_SCHEMA_VERSIONS,
  type ScenarioConfig, type ScenarioEvent,
} from './scenario';
import { scenarioButtonGroups } from './scenarioButtons';
import { indexScenarioRisks } from './scenarioRisk';
import { BROWSER_HTML_MAX_LENGTH, parseBrowserPageHtml } from './browserPageHtml';
import { isPreviewJpeg, isPreviewPng } from './scenarioFile';
import { indexScenarioPages, isVirtualScenarioHost, parseScenarioUrl } from './scenarioUrl';

type Schema = Record<string, unknown>;
type Validate = (value: unknown, path: string, errors: string[]) => void;
type Validator<S extends Schema = Schema> = Validate & { schema: S; isOptional?: boolean };

function withSchema<S extends Schema>(schema: S, validate: Validate): Validator<S> {
  return Object.assign(validate, { schema });
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function expect(description: string, matches: (value: unknown) => boolean, schema: Schema): Validator {
  return withSchema(schema, (value, path, errors) => {
    if (!matches(value)) errors.push(`${path} harus ${description}.`);
  });
}

function object(fields: Record<string, Validator>) {
  const entries = Object.entries(fields);
  const schema = {
    type: 'object', additionalProperties: false,
    properties: Object.fromEntries(entries.map(([key, validator]) => [key, validator.schema])),
    required: entries.filter(([, validator]) => !validator.isOptional).map(([key]) => key),
  };
  return withSchema(schema, (value, path, errors) => {
    if (!isObject(value)) {
      errors.push(`${path || 'Konfigurasi skenario'} harus berupa objek JSON.`);
      return;
    }
    for (const [field, validate] of entries) {
      validate(value[field], path ? `${path}.${field}` : field, errors);
    }
  });
}

function arrayOf(validate: Validator): Validator {
  return withSchema({ type: 'array', items: validate.schema }, (value, path, errors) => {
    if (!Array.isArray(value)) {
      errors.push(`${path} harus berupa array.`);
      return;
    }
    value.forEach((item, index) => validate(item, `${path}[${index}]`, errors));
  });
}

function recordOf(validate: Validator): Validator {
  return withSchema({ type: 'object', additionalProperties: validate.schema }, (value, path, errors) => {
    if (!isObject(value)) {
      errors.push(`${path} harus berupa objek.`);
      return;
    }
    for (const [key, item] of Object.entries(value)) validate(item, `${path}[${JSON.stringify(key)}]`, errors);
  });
}

function optional(validate: Validator): Validator {
  return Object.assign(withSchema(validate.schema, (value, path, errors) => {
    if (value !== undefined) validate(value, path, errors);
  }), { isOptional: true });
}

function oneOf(...options: string[]): Validator {
  return expect(`salah satu dari ${options.join(', ')}`, value => typeof value === 'string' && options.includes(value), { enum: options });
}

const text = expect('berupa teks', value => typeof value === 'string', { type: 'string' });
const nonEmpty = expect('berupa teks yang tidak kosong', value => typeof value === 'string' && !!value.trim(), { type: 'string', pattern: '\\S' });
const flag = expect('bernilai true atau false', value => typeof value === 'boolean', { type: 'boolean' });
const finite = expect('berupa angka', value => typeof value === 'number' && Number.isFinite(value), { type: 'number' });
const positive = expect('berupa angka lebih dari 0', value => typeof value === 'number' && Number.isFinite(value) && value > 0, { type: 'number', exclusiveMinimum: 0 });
const nonNegative = expect('berupa angka 0 atau lebih', value => typeof value === 'number' && Number.isFinite(value) && value >= 0, { type: 'number', minimum: 0 });
const app = oneOf(...SCENARIO_APPS);
const event = oneOf(...SCENARIO_EVENTS);
const scalar = expect('berupa teks, angka, atau boolean', value =>
  typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)),
  { type: ['string', 'number', 'boolean'] },
);
const positiveInt = expect('berupa bilangan bulat positif', value => typeof value === 'number' && Number.isSafeInteger(value) && value > 0, { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER });
const pageColor = optional(expect('berupa warna heksadesimal #RRGGBB', isBrowserPageColor, { type: 'string', pattern: '^#[0-9a-fA-F]{6}$', maxLength: 7 }));
const shortLabel = expect('berupa teks tidak kosong dengan maksimal 160 karakter', value =>
  typeof value === 'string' && !!value.trim() && value.length <= 160, { type: 'string', pattern: '\\S', maxLength: 160 });
const pageLabel = optional(shortLabel);
const pageHtml = withSchema({
  type: 'string', maxLength: BROWSER_HTML_MAX_LENGTH,
  description: 'Fragmen HTML konten latihan dengan tag yang didukung dan tanpa atribut.',
}, (value, path, errors) => {
  const result = parseBrowserPageHtml(value);
  if ('error' in result) errors.push(`${path} ${result.error}`);
});
const buttonIdPattern = '^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$';
const buttonIdRegex = new RegExp(buttonIdPattern);
const buttonId = expect('berupa ID tombol yang valid', value => typeof value === 'string' && value === value.trim() && buttonIdRegex.test(value),
  { type: 'string', pattern: buttonIdPattern, maxLength: 80 });
const buttons = optional(arrayOf(object({ id: buttonId, label: shortLabel, variant: optional(oneOf(...SCENARIO_BUTTON_VARIANTS)) })));

const fileKinds = ['Word Document', 'PowerPoint', 'Excel Workbook', 'PNG Image', 'PDF Document', 'Text Document', 'Executable'];
const cells = arrayOf(arrayOf(expect('berupa teks atau angka', value =>
  typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value)), { type: ['string', 'number'] })));
const documentBlock = variant({
  heading: object({ text }), paragraph: object({ text }), list: object({ items: arrayOf(text) }), table: object({ rows: cells }),
});
const filePreview = optional(object({
  slides: optional(arrayOf(object({ title: text, body: text }))),
  rows: optional(cells),
  sheets: optional(arrayOf(object({ name: nonEmpty, rows: cells }))),
  pages: optional(arrayOf(arrayOf(documentBlock))),
  entries: optional(arrayOf(object({ name: nonEmpty, size: optional(text) }))),
  png_base64: optional(expect('berupa PNG base64 dengan ukuran yang didukung (maks. 2048 × 2048)', isPreviewPng, { type: 'string', contentEncoding: 'base64', contentMediaType: 'image/png' })),
  jpeg_base64: optional(expect('berupa JPEG base64 dengan ukuran yang didukung (maks. 2048 × 2048)', isPreviewJpeg, { type: 'string', contentEncoding: 'base64', contentMediaType: 'image/jpeg' })),
  alt: optional(text),
}));
const risk = optional(object({
  id: expect('berupa ID risiko yang valid', value => typeof value === 'string' && buttonIdRegex.test(value),
    { type: 'string', pattern: buttonIdPattern, maxLength: 80 }),
  category: oneOf(...SCENARIO_RISK_CATEGORIES),
}));
const downloadDetails = { kind: oneOf(...fileKinds), modified: text, content: optional(text), preview: filePreview, risk };
const download = object({ name: nonEmpty, size: text, is_suspicious: optional(flag), ...downloadDetails });
const link = object({ label: text, url: text });
const messageAttachments = optional(arrayOf(download));

const email = object({
  id: nonEmpty, from_name: text, from_email: text, subject: text, preview: text, body: text, time: text, unread: flag,
  links: optional(arrayOf(link)),
  buttons,
  attachments: optional(arrayOf(object({
    name: text, size: text, is_malicious: optional(flag), download: optional(object(downloadDetails)),
  }))),
  is_phishing: optional(flag), risk,
});

const actionFields = {
  show_notification: object({ app: text, title: text, body: text, presentation: optional(oneOf('incident')) }),
  show_feedback: object({ kind: oneOf('success', 'incident'), title: shortLabel, message: pageLabel }),
  open_app: object({ app, url: optional(text) }),
  add_chat_message: object({
    contact_id: nonEmpty, message_id: optional(nonEmpty), sender: text, text,
    action_link: optional(text), attachments: messageAttachments, buttons, risk,
  }),
  add_email: object({ email }),
  award_rule: object({ rule_id: nonEmpty }),
  set_flag: object({ key: nonEmpty, value: scalar }),
  finish: object({ status: oneOf(...SCENARIO_OUTCOMES), title: nonEmpty, message: optional(text) }),
};

const conditionFields = {
  event_seen: object({ event, target: optional(text), min_count: optional(positiveInt) }),
  flag: object({ key: nonEmpty, equals: scalar }),
  score_at_least: object({ points: nonNegative }),
  score_at_most: object({ points: nonNegative }),
};

function variant(variants: Record<string, ReturnType<typeof object>>): Validator {
  const choices = Object.entries(variants).map(([type, validator]) => ({
    ...validator.schema,
    properties: { type: { const: type }, ...validator.schema.properties },
    required: ['type', ...validator.schema.required],
  }));
  return withSchema({ oneOf: choices }, (value, path, errors) => {
    const type = isObject(value) ? value.type : undefined;
    if (typeof type !== 'string' || !Object.hasOwn(variants, type)) {
      errors.push(`${path}.type tidak dikenal.`);
      return;
    }
    variants[type](value, path, errors);
  });
}

export const SCENARIO_ACTION_TYPES = Object.keys(actionFields);
export const SCENARIO_CONDITION_TYPES = Object.keys(conditionFields);

const when = optional(arrayOf(variant(conditionFields)));
const maxAwards = optional(expect('berupa bilangan bulat dari 1 sampai 50', value =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 50,
  { type: 'integer', minimum: 1, maximum: 50, default: 1 }));
const rules = arrayOf(object({
  id: nonEmpty, label: text, description: text, points: finite,
  type: oneOf('positive', 'penalty'), event: optional(event), target: optional(text), when,
  max_awards: maxAwards, feedback_message: pageLabel,
}));

const mobileAppList = arrayOf(app);
const mobileProfile = object({
  enabled_apps: withSchema({ ...mobileAppList.schema, minItems: 1, uniqueItems: true }, mobileAppList),
  home_apps: withSchema({ ...mobileAppList.schema, uniqueItems: true }, mobileAppList),
  start_app: optional(app),
});
const mobileProfiles = object(Object.fromEntries(SCENARIO_MOBILE_PLATFORMS.map(platform => [platform, optional(mobileProfile)])));

const validateConfig = object({
  $schema: optional(text),
  schema_version: optional(oneOf(...SCENARIO_SCHEMA_VERSIONS)),
  scenario_id: nonEmpty,
  os_version: oneOf(...SCENARIO_OS_VERSIONS),
  platforms: optional(withSchema({ ...mobileProfiles.schema, minProperties: 1 }, mobileProfiles)),
  metadata: object({
    lab: optional(oneOf(...SCENARIO_LABS)),
    instructions: optional(arrayOf(text)), expected_behavior: optional(arrayOf(text)),
    risk_explanation: optional(text), recommendations: optional(arrayOf(text)),
    title: nonEmpty, description: text, category: oneOf(...SCENARIO_CATEGORIES),
    difficulty: oneOf('easy', 'medium', 'hard'),
    estimated_duration_minutes: nonNegative, objectives: arrayOf(text), version: nonEmpty,
  }),
  initial_desktop: object({
    enabled_apps: optional(arrayOf(app)),
    open_windows: arrayOf(app), focused_window: optional(app), desktop_icons: arrayOf(app),
    notifications: arrayOf(object({ id: nonEmpty, app: text, title: text, body: text, time: text })),
  }),
  apps_data: object({
    security: optional(object({
      settings: arrayOf(object({ id: nonEmpty, label: nonEmpty, description: text, enabled: flag })),
      activities: arrayOf(object({ id: nonEmpty, title: nonEmpty, detail: text })),
    })),
    browser: object({
      live_urls: optional(arrayOf(expect('berupa URL HTTP atau HTTPS yang valid', value =>
        typeof value === 'string' && value.length <= 2048 && !!parseScenarioUrl(value),
        { type: 'string', pattern: '^[Hh][Tt][Tt][Pp][Ss]?://', maxLength: 2048 }))),
      default_url: text,
      bookmarks: arrayOf(object({ title: text, url: text })),
      pages: recordOf(object({
        title: text, url: text, summary: text, body: text,
        is_suspicious: optional(flag), risk_indicators: optional(arrayOf(text)), risk,
        downloads: optional(arrayOf(download)), auto_download: optional(flag),
        links: optional(arrayOf(link)), popup: optional(link), buttons,
        form: optional(object({ id: nonEmpty, kind: oneOf('login', 'sso') })),
        warning: optional(oneOf('certificate', 'deceptive', 'blocked')), redirect_to: optional(nonEmpty),
        appearance: optional(object({
          layout: optional(oneOf(...BROWSER_PAGE_LAYOUTS)), theme: optional(oneOf(...Object.keys(BROWSER_PAGE_THEMES))),
          require_demo_sign_in: optional(flag),
          html: optional(pageHtml),
          site_name: optional(nonEmpty), sections: optional(arrayOf(object({ heading: nonEmpty, text }))),
          colors: optional(object({ accent: pageColor, background: pageColor, surface: pageColor, text: pageColor })),
          copy: optional(object({
            login_title: pageLabel, login_description: optional(text), account_title: pageLabel,
            login_button: pageLabel, form_title: pageLabel, form_button: pageLabel,
          })),
        })),
        favicon_png_base64: optional(expect('berupa favicon PNG base64 dengan ukuran maksimal 12 KB', value =>
          isPreviewPng(value) && value.length <= 16_384, { type: 'string', maxLength: 16_384, contentEncoding: 'base64', contentMediaType: 'image/png' })),
      })),
    }),
    mail: object({ emails: arrayOf(email) }),
    chat: object({
      contacts: arrayOf(object({
        id: nonEmpty, name: text, role: text, initials: text, status: oneOf('online', 'away', 'offline'),
        messages: arrayOf(object({
          id: nonEmpty, sender: text, text, time: text, self: flag, action_link: optional(text), attachments: messageAttachments, buttons, risk,
        })),
      })),
    }),
    explorer: object({
      show_hidden: optional(flag),
      folders: recordOf(arrayOf(object({
        name: text, kind: oneOf('Folder', ...fileKinds),
        size: text, modified: text, content: optional(text), is_suspicious: optional(flag), preview: filePreview, risk,
      }))),
    }),
    terminal: object({ initial_cwd: text, banner: text, custom_commands: recordOf(arrayOf(text)) }),
  }),
  triggers: arrayOf(object({
    id: nonEmpty, event, target: optional(text), once: optional(flag), when, actions: arrayOf(variant(actionFields)),
  })),
  evaluation: optional(object({
    mode: oneOf('scoring', 'non_scoring'),
    maximum: optional(positive), threshold: optional(nonNegative), rules: optional(rules),
    required_steps: optional(arrayOf(object({
      id: nonEmpty, label: nonEmpty,
      event: oneOf(...SCENARIO_EVENTS.filter(name => name !== 'scenario_started' && name !== 'scenario_finished')),
      target: optional(text),
    }))),
  })),
  scoring_rules: optional(object({ max_score: positive, passing_score: nonNegative, rules })),
});

export const SCENARIO_JSON_SCHEMA = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'Skenario Windows OS Simulator',
  ...validateConfig.schema,
  oneOf: [{ required: ['evaluation'] }, { required: ['scoring_rules'] }],
  if: { required: ['evaluation'], properties: { evaluation: { properties: { mode: { const: 'scoring' } } } } },
  then: { properties: { evaluation: { required: ['maximum', 'threshold', 'rules'] } } },
  else: { properties: { evaluation: { required: ['required_steps'] } } },
};

export type ValidationResult =
  | { valid: true; config: ScenarioConfig; errors: [] }
  | { valid: false; errors: string[] };

export function validateScenarioConfig(value: unknown): ValidationResult {
  const errors: string[] = [];
  validateConfig(value, '', errors);
  if (errors.length) return { valid: false, errors };
  const config = value as unknown as ScenarioConfig;
  if (Boolean(config.evaluation) === Boolean(config.scoring_rules)) {
    return { valid: false, errors: ['Isi salah satu dari evaluation atau scoring_rules.'] };
  }
  if (config.evaluation?.mode === 'scoring') {
    for (const field of ['maximum', 'threshold', 'rules'] as const) {
      if (config.evaluation[field] === undefined) errors.push(`evaluation.${field} wajib diisi pada mode scoring.`);
    }
    if (errors.length) return { valid: false, errors };
    config.evaluation.rules.forEach((rule, index) => {
      if (rule.points < 0 || (rule.type === 'penalty' && rule.points !== 0)) {
        errors.push(`evaluation.rules[${index}].points harus nol untuk langkah salah dan tidak boleh negatif.`);
      }
    });
  } else if (config.evaluation?.mode === 'non_scoring') {
    const steps = config.evaluation.required_steps;
    if (!steps) return { valid: false, errors: ['evaluation.required_steps harus berupa daftar tahap.'] };
    uniqueIds(steps, 'evaluation.required_steps', errors);
  }
  const points = getPointsEvaluation(config);
  const activeRules = points?.rules ?? [];
  const rulesPath = config.evaluation ? 'evaluation.rules' : 'scoring_rules.rules';
  const { open_windows, focused_window } = config.initial_desktop;
  if (focused_window && !open_windows.includes(focused_window)) {
    errors.push('initial_desktop.focused_window harus tercantum di open_windows.');
  }
  if (points && points.threshold > points.maximum) {
    errors.push(config.evaluation ? 'evaluation.threshold tidak boleh melebihi maximum.' :
      'scoring_rules.passing_score tidak boleh melebihi max_score.');
  }
  if (!points) config.triggers.forEach((trigger, index) => {
    if (trigger.when?.some(condition => condition.type === 'score_at_least' || condition.type === 'score_at_most')) {
      errors.push(`triggers[${index}].when harus memakai kondisi selain skor pada mode non_scoring.`);
    }
    if (trigger.actions.some(action => action.type === 'award_rule')) {
      errors.push(`triggers[${index}].actions tidak dapat memakai award_rule pada mode non_scoring.`);
    }
  });
  validateEnabledApps(config, errors);
  validateMobileProfiles(config.platforms, errors);
  validateScenarioButtons(config, activeRules, rulesPath, errors);
  const risks = indexScenarioRisks(config);
  errors.push(...risks.issues);
  function validateRiskTarget(entry: Partial<ScenarioEvent>, path: string) {
    if (entry.event === 'risk_reported' && entry.target !== undefined && !risks.categories.has(entry.target)) {
      errors.push(`${path}.target harus merujuk ke risk.id yang didefinisikan.`);
    }
  }
  const steps = config.evaluation?.mode === 'non_scoring' ? config.evaluation.required_steps : [];
  steps.forEach((step, index) => validateRiskTarget(step, `evaluation.required_steps[${index}]`));
  for (const [path, entries] of Object.entries({ triggers: config.triggers, [rulesPath]: activeRules })) {
    entries.forEach((entry, index) => {
      validateRiskTarget(entry, `${path}[${index}]`);
      entry.when?.forEach((condition, i) => {
        if (condition.type === 'event_seen') validateRiskTarget(condition, `${path}[${index}].when[${i}]`);
      });
    });
  }
  config.triggers.forEach((trigger, index) => trigger.actions.forEach((action, actionIndex) => {
    if (action.type === 'add_chat_message' && action.risk && !action.message_id?.trim()) {
      errors.push(`triggers[${index}].actions[${actionIndex}].message_id wajib diisi jika pesan memiliki risk.`);
    }
  }));
  const { browser } = config.apps_data;
  for (const [url, page] of Object.entries(browser.pages)) {
    if (page.auto_download && !page.downloads?.length) {
      errors.push(`apps_data.browser.pages[${JSON.stringify(url)}].auto_download memerlukan setidaknya satu item di downloads.`);
    }
  }
  const simulatedPages = indexScenarioPages(browser.pages);
  (browser.live_urls ?? []).forEach((value, index) => {
    const address = parseScenarioUrl(value);
    if (address && (isVirtualScenarioHost(address.hostname) || simulatedPages.has(address.href))) {
      errors.push(`apps_data.browser.live_urls[${index}] harus merujuk ke halaman web nyata, di luar halaman simulasi.`);
    }
  });

  const usesVersionTwo = config.triggers.some(trigger =>
    trigger.event === 'scenario_started' || trigger.when !== undefined ||
    trigger.actions.some(action => action.type === 'set_flag' || action.type === 'finish'),
  ) || activeRules.some(rule =>
    rule.event === undefined || rule.event === 'scenario_started' || rule.when !== undefined,
  );
  if (usesVersionTwo && config.schema_version !== '2.0') {
    errors.push('schema_version harus "2.0" untuk kondisi, aturan manual, dan aksi versi 2.');
  }

  if (config.schema_version === '2.0') {
    const ruleIds = uniqueIds(activeRules, rulesPath, errors);
    uniqueIds(config.triggers, 'triggers', errors);
    const contactIds = new Set(config.apps_data.chat.contacts.map(contact => contact.id));
    config.triggers.forEach((trigger, index) => {
      trigger.actions.forEach((action, actionIndex) => {
        const path = `triggers[${index}].actions[${actionIndex}]`;
        if (action.type === 'award_rule' && !ruleIds.has(action.rule_id)) {
          errors.push(`${path}.rule_id harus merujuk ke aturan skor yang ada.`);
        }
        if (action.type === 'add_chat_message' && !contactIds.has(action.contact_id)) {
          errors.push(`${path}.contact_id harus merujuk ke kontak yang ada.`);
        }
      });
    });
  }
  return errors.length ? { valid: false, errors } : { valid: true, config, errors: [] };
}

function validateMobileProfiles(profiles: ScenarioConfig['platforms'], errors: string[]) {
  if (!profiles) return;
  if (!SCENARIO_MOBILE_PLATFORMS.some(platform => profiles[platform])) {
    errors.push('platforms harus memuat profil android atau ios. Hapus platforms jika skenario hanya untuk Windows.');
  }
  for (const platform of Object.keys(profiles)) {
    if (!SCENARIO_MOBILE_PLATFORMS.some(allowed => allowed === platform)) {
      errors.push(`platforms.${platform} tidak dikenal. Gunakan android atau ios.`);
    }
  }
  for (const platform of SCENARIO_MOBILE_PLATFORMS) {
    const profile = profiles[platform];
    if (!profile) continue;
    const path = `platforms.${platform}`;
    for (const field of Object.keys(profile)) {
      if (!Object.hasOwn(mobileProfile.schema.properties, field)) errors.push(`${path}.${field} tidak dikenal.`);
    }
    const enabled = new Set(profile.enabled_apps);
    if (!enabled.size || enabled.size !== profile.enabled_apps.length) {
      errors.push(`${path}.enabled_apps harus memuat minimal satu aplikasi tanpa duplikat.`);
    }
    if (new Set(profile.home_apps).size !== profile.home_apps.length) {
      errors.push(`${path}.home_apps tidak boleh memuat aplikasi duplikat.`);
    }
    profile.home_apps.forEach((id, index) => {
      if (!enabled.has(id)) errors.push(`${path}.home_apps[${index}] harus tercantum di enabled_apps.`);
    });
    if (profile.start_app && !enabled.has(profile.start_app)) {
      errors.push(`${path}.start_app harus tercantum di enabled_apps.`);
    }
  }
}

function validateEnabledApps(config: ScenarioConfig, errors: string[]) {
  const { enabled_apps, open_windows, desktop_icons } = config.initial_desktop;
  if (!enabled_apps) return;
  const enabled = new Set(enabled_apps);
  if (enabled.size !== enabled_apps.length) errors.push('initial_desktop.enabled_apps memuat aplikasi duplikat.');
  for (const [field, list] of Object.entries({ open_windows, desktop_icons })) {
    list.forEach((id, index) => {
      if (!enabled.has(id)) errors.push(`initial_desktop.${field}[${index}] harus tercantum di enabled_apps.`);
    });
  }
  config.triggers.forEach((trigger, index) => trigger.actions.forEach((action, actionIndex) => {
    if (action.type === 'open_app' && !enabled.has(action.app)) {
      errors.push(`triggers[${index}].actions[${actionIndex}].app harus tercantum di enabled_apps.`);
    }
  }));
}

function validateScenarioButtons(config: ScenarioConfig, activeRules: NonNullable<ReturnType<typeof getPointsEvaluation>>['rules'], rulesPath: string, errors: string[]) {
  const ids = new Set<string>();
  for (const [items, path] of scenarioButtonGroups(config)) {
    items.forEach(({ id }, index) => {
      if (ids.has(id)) errors.push(`${path}.buttons[${index}].id sudah dipakai.`);
      ids.add(id);
    });
  }

  const check = (entry: Partial<ScenarioEvent>, path: string) => {
    if (entry.event === 'button_clicked' && entry.target !== undefined && !ids.has(entry.target)) {
      errors.push(`${path}.target harus merujuk ke ID tombol yang ada.`);
    }
  };
  const groups = { triggers: config.triggers, [rulesPath]: activeRules };
  if (config.evaluation?.mode === 'non_scoring') {
    config.evaluation.required_steps.forEach((step, index) => check(step, `evaluation.required_steps[${index}]`));
  }
  for (const [path, entries] of Object.entries(groups)) entries.forEach((entry, index) => {
    check(entry, `${path}[${index}]`);
    entry.when?.forEach((condition, i) => {
      if (condition.type === 'event_seen') check(condition, `${path}[${index}].when[${i}]`);
    });
  });
}

function uniqueIds(items: { id: string }[], path: string, errors: string[]) {
  const ids = new Set<string>();
  items.forEach(({ id }, index) => {
    if (ids.has(id)) errors.push(`${path}[${index}].id sudah dipakai.`);
    ids.add(id);
  });
  return ids;
}

export const MAX_PREVIEW_EVENTS = 500;

export function validatePreviewEvents(value: unknown): { events: ScenarioEvent[]; errors: string[] } {
  if (!Array.isArray(value) || value.length > MAX_PREVIEW_EVENTS) {
    return { events: [], errors: [`events harus berupa array dengan maksimal ${MAX_PREVIEW_EVENTS} entri.`] };
  }
  const errors: string[] = [];
  arrayOf(object({
    event: oneOf(...SCENARIO_EVENTS.filter(name => name !== 'scenario_started')),
    target: optional(text),
  }))(value, 'events', errors);
  return { events: errors.length ? [] : value as ScenarioEvent[], errors };
}
