export const BROWSER_HTML_MAX_LENGTH = 12_000;
export const BROWSER_HTML_TAGS = [
  'section', 'div', 'h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li',
  'strong', 'em', 'small', 'blockquote', 'code', 'pre', 'br', 'hr',
] as const;

type Tag = typeof BROWSER_HTML_TAGS[number];
export type BrowserHtmlNode = string | { tag: Tag; children: BrowserHtmlNode[] };
type HtmlResult = { nodes: BrowserHtmlNode[] } | { error: string };

const tags = new Set<string>(BROWSER_HTML_TAGS);
const inline = new Set<Tag>(['strong', 'em', 'small', 'code', 'br']);
const textContainers = new Set<Tag>([...inline, 'h2', 'h3', 'h4', 'p', 'pre']);
const lists = new Set<Tag>(['ul', 'ol']);
const entities: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0',
};

// Parse the supported fragment into text and known tags. The renderer never inserts raw HTML.
export function parseBrowserPageHtml(source: unknown): HtmlResult {
  if (typeof source !== 'string' || !source.trim() || source.length > BROWSER_HTML_MAX_LENGTH) {
    return { error: `harus berupa fragmen HTML berisi 1–${BROWSER_HTML_MAX_LENGTH} karakter.` };
  }
  const nodes: BrowserHtmlNode[] = [];
  const parents: { tag: Tag; children: BrowserHtmlNode[] }[] = [];
  for (const [token] of source.matchAll(/[^<]+|<[^<>]*>|</g)) {
    const parent = parents.at(-1);
    const children = parent?.children ?? nodes;
    if (!token.startsWith('<')) {
      if (parent && lists.has(parent.tag)) {
        if (token.trim()) return { error: `teks dalam <${parent.tag}> harus dibungkus dengan <li>.` };
        continue;
      }
      children.push(token.replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, name: string) => entities[name]));
      continue;
    }
    const match = /^<(\/?)([a-z][a-z0-9]*)\s*(\/?)>$/i.exec(token);
    if (!match) return { error: 'memuat tag yang salah format atau atribut HTML. Gunakan tag tanpa atribut.' };
    const [, closing, originalTag, selfClosing] = match;
    const name = originalTag.toLowerCase();
    if (!tags.has(name)) return { error: `memuat tag <${name}> yang tidak didukung.` };
    const tag = name as Tag;
    const standalone = tag === 'br' || tag === 'hr';
    if (closing) {
      if (selfClosing || parent?.tag !== tag) return { error: `memuat penutup </${tag}> yang tidak cocok.` };
      parents.pop();
      continue;
    }
    if (!standalone && selfClosing) return { error: `memerlukan penutup </${tag}>.` };
    if ((tag === 'li') !== Boolean(parent && lists.has(parent.tag)) ||
        (parent && textContainers.has(parent.tag) && !inline.has(tag))) {
      return { error: `memuat <${tag}> pada posisi yang tidak didukung.` };
    }
    const node = { tag, children: [] };
    children.push(node);
    if (!standalone) {
      if (parents.length >= 20) return { error: 'melebihi kedalaman tag yang didukung.' };
      parents.push(node);
    }
  }
  if (parents.length) return { error: `memerlukan penutup </${parents.at(-1)?.tag}>.` };
  return { nodes };
}
