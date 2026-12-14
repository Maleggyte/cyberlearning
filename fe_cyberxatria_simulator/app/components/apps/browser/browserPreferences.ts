import type { Skin } from '../../../store/windowStore';

export const searchEngines = {
  bing: { label: 'Bing', url: 'https://www.bing.com/search?q=' },
  google: { label: 'Google', url: 'https://www.google.com/search?q=' },
  duckduckgo: { label: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
} as const;

export type SearchEngine = keyof typeof searchEngines;
type BrowserPreferences = { theme: 'system' | Skin; showBookmarks: boolean; searchEngine: SearchEngine };

const key = 'mtm-simulator.browser-preferences';
const defaults: BrowserPreferences = { theme: 'system', showBookmarks: true, searchEngine: 'bing' };

export function readBrowserPreferences(): BrowserPreferences {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (!value) return defaults;
    return {
      theme: value.theme === 'win10' || value.theme === 'win11' ? value.theme : 'system',
      showBookmarks: typeof value.showBookmarks === 'boolean' ? value.showBookmarks : true,
      searchEngine: Object.hasOwn(searchEngines, value.searchEngine) ? value.searchEngine : 'bing',
    };
  } catch {
    return defaults;
  }
}

export function saveBrowserPreferences(value: BrowserPreferences) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* The in-memory settings remain usable. */ }
}
