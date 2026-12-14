export const commandCategories = ['file', 'system', 'network', 'scenario', 'restricted', 'unknown'] as const;
export const commandResults = ['success', 'error', 'blocked', 'cancelled'] as const;
export type CommandCategory = typeof commandCategories[number];
export type TerminalActivity = { command: string; category: CommandCategory; result: typeof commandResults[number]; risky: boolean };
