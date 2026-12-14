import type { EmailItem, ScenarioConfig, ScenarioEvent, ScenarioRisk } from './scenario';
import { parseScenarioUrl } from './scenarioUrl';

export function indexScenarioRisks(config: ScenarioConfig) {
  const categories = new Map<string, ScenarioRisk['category']>();
  const issues = new Set<string>();
  const reports = new Map<ScenarioEvent['event'], Map<string, string>>();
  function add(event: ScenarioEvent['event'], target: string, risk?: ScenarioRisk) {
    if (!risk) return;
    const category = categories.get(risk.id);
    if (category && category !== risk.category) issues.add(`risk.id "${risk.id}" dipakai untuk kategori berbeda.`);
    categories.set(risk.id, risk.category);
    const targets = reports.get(event) ?? new Map<string, string>();
    const existing = targets.get(target);
    if (existing && existing !== risk.id) issues.add(`Target "${target}" pada ${event} merujuk ke lebih dari satu risiko.`);
    targets.set(target, risk.id);
    reports.set(event, targets);
  }

  function addEmail(email: EmailItem) {
    add('email_reported', email.id, email.risk);
    for (const attachment of email.attachments ?? []) add('file_reported', attachment.name, attachment.download?.risk);
  }

  for (const email of config.apps_data.mail.emails) addEmail(email);
  for (const contact of config.apps_data.chat.contacts) {
    for (const message of contact.messages) {
      add('chat_reported', message.id, message.risk);
      for (const file of message.attachments ?? []) add('file_reported', file.name, file.risk);
    }
  }
  for (const [url, page] of Object.entries(config.apps_data.browser.pages)) {
    add('website_reported', parseScenarioUrl(url)?.href ?? url, page.risk);
    for (const file of page.downloads ?? []) add('file_reported', file.name, file.risk);
  }
  for (const files of Object.values(config.apps_data.explorer.folders)) {
    for (const file of files) add('file_reported', file.name, file.risk);
  }
  for (const trigger of config.triggers) for (const action of trigger.actions) {
    if (action.type === 'add_email') addEmail(action.email);
    if (action.type === 'add_chat_message') {
      if (action.message_id) add('chat_reported', action.message_id, action.risk);
      for (const file of action.attachments ?? []) add('file_reported', file.name, file.risk);
    }
  }
  return { categories, reports, issues };
}
