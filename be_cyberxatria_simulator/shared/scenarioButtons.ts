import type { ScenarioButton, ScenarioConfig } from './scenario';

export function* scenarioButtonGroups(config: ScenarioConfig): Iterable<[ScenarioButton[], string]> {
  const { browser, mail, chat } = config.apps_data;
  for (const [url, page] of Object.entries(browser.pages)) {
    if (page.buttons) yield [page.buttons, `apps_data.browser.pages[${JSON.stringify(url)}]`];
  }
  for (const [index, email] of mail.emails.entries()) {
    if (email.buttons) yield [email.buttons, `apps_data.mail.emails[${index}]`];
  }
  for (const [index, contact] of chat.contacts.entries()) {
    for (const [messageIndex, message] of contact.messages.entries()) {
      if (message.buttons) yield [message.buttons, `apps_data.chat.contacts[${index}].messages[${messageIndex}]`];
    }
  }
  for (const [index, trigger] of config.triggers.entries()) {
    for (const [actionIndex, action] of trigger.actions.entries()) {
      const path = `triggers[${index}].actions[${actionIndex}]`;
      if (action.type === 'add_email' && action.email.buttons) yield [action.email.buttons, `${path}.email`];
      if (action.type === 'add_chat_message' && action.buttons) yield [action.buttons, path];
    }
  }
}
