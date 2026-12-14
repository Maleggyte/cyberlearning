import { isVirtualScenarioHost, parseScenarioUrl } from './scenarioUrl';

export type NavigationClass = 'GENERAL_PUBLIC_URL' | 'TRAINING_SCENARIO_URL' | 'RESTRICTED_URL' | 'UNSUPPORTED_PROTOCOL' | 'INVALID_URL';

type Policy = { training?: ReadonlySet<string>; protectedOrigins?: ReadonlySet<string> };

export function browserPath(url: URL) {
  return url.origin + url.pathname;
}

export function isRestrictedBrowserHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (isVirtualScenarioHost(host) || /(?:^|\.)(internal|home\.arpa|onion)$/.test(host)) return true;
  if (host.startsWith('[')) {
    if (!host.startsWith('[::ffff:')) return !/^\[[23]/.test(host);
    const words = host.slice(8, -1).split(':').map(value => parseInt(value, 16));
    return isRestrictedBrowserHost(`${words[0] >> 8}.${words[0] & 255}.${words[1] >> 8}.${words[1] & 255}`);
  }
  if (!host.includes('.')) return true;
  if (!/^\d+(\.\d+){3}$/.test(host)) return false;
  const [first, second] = host.split('.').map(Number);
  return first === 0 || first === 10 || first === 127 || first >= 224 ||
    (first === 100 && second >= 64 && second <= 127) || (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168) ||
    (first === 198 && (second === 18 || second === 19));
}

export function classifyBrowserUrl(value: string, { training, protectedOrigins }: Policy = {}): { kind: NavigationClass; url?: URL } {
  if (!value || value.length > 8192 || /[\u0000-\u0020\u007f\\]/u.test(value)) return { kind: 'INVALID_URL' };
  if (/^[a-z][a-z\d+.-]*:/i.test(value) && !/^https?:/i.test(value)) return { kind: 'UNSUPPORTED_PROTOCOL' };
  let parsed: URL;
  try { parsed = new URL(value); } catch { return { kind: 'INVALID_URL' }; }
  if (!/^https?:\/\/[^/]/i.test(value)) return { kind: 'INVALID_URL' };
  if (parsed.username || parsed.password || protectedOrigins?.has(parsed.origin)) return { kind: 'RESTRICTED_URL' };
  if (training?.has(browserPath(parsed))) return { kind: 'TRAINING_SCENARIO_URL', url: parsed };
  if (isRestrictedBrowserHost(parsed.hostname)) return { kind: 'RESTRICTED_URL' };
  return { kind: 'GENERAL_PUBLIC_URL', url: parsed };
}

export function parseBrowserInput(input: string) {
  const value = input.trim();
  if (!value) return { type: 'empty' as const, value };
  if (value.length > 8192) return { type: 'url' as const, value };
  const hostPort = /^(?:[\w.-]+|\[[\da-f:]+\]):\d+(?:[/?#]|$)/i.test(value);
  if (!hostPort && /^[a-z][a-z\d+.-]*:/i.test(value)) return { type: 'url' as const, value };
  if (hostPort || (!/\s/.test(value) && /[./:]|^localhost$/i.test(value))) {
    return { type: 'url' as const, value: 'https://' + value.replace(/^\/\//, '') };
  }
  return { type: 'search' as const, value };
}

// OAuth callbacks, search arguments and fragments can contain credentials or tokens.
export function publicHistoryAddress(value: string) {
  const url = parseScenarioUrl(value);
  if (!url) return '';
  return /(?:^|\/)(?:oauth|callback|login|reset|token|session|authorize|sso)(?:[./_-]|$)|[\w-]{32,}/i.test(url.pathname)
    ? url.origin + '/' : browserPath(url);
}
