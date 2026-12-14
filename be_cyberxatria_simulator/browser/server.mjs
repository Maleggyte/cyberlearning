import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { chromium } from 'playwright';
import { createPublicProxy, publicAddress } from './public-network.mjs';

const port = Number(process.env.SIMULATOR_WEB_PORT || 8790);
const origin = new URL(process.env.SIMULATOR_WEB_ORIGIN || 'http://127.0.0.1:' + port);
const upstream = new URL(process.env.SIMULATOR_UPSTREAM || 'http://127.0.0.1:18877');
const protectedHosts = new Set([origin, upstream].map(url => url.hostname.replace(/\.$/, '')));
const proxy = createPublicProxy(protectedHosts);
proxy.listen(0, '127.0.0.1');
await once(proxy, 'listening');

const tabs = new Map();
const maxTabs = 12;
const idleTime = 5 * 60_000;
const maxAge = 60 * 60_000;
let browserPromise;

function getBrowser() {
  browserPromise ??= chromium.launch({
    channel: process.env.SIMULATOR_BROWSER_CHANNEL || (process.platform === 'win32' ? 'msedge' : 'chromium'),
    chromiumSandbox: true,
    proxy: { server: 'http://127.0.0.1:' + proxy.address().port, bypass: '<-loopback>' },
    args: ['--disable-quic', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
  }).then(browser => {
    browser.once('disconnected', () => { browserPromise = undefined; });
    return browser;
  }).catch(error => {
    browserPromise = undefined;
    console.error('Mesin browser gagal memulai:', error.message);
    throw error;
  });
  return browserPromise;
}

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

async function readInput(incoming) {
  const chunks = [];
  let length = 0;
  for await (const chunk of incoming) {
    length += chunk.length;
    if (length > 24_576) throw new Error('Input terlalu besar.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function closeTab(id, tab) {
  tabs.delete(id);
  return tab.context?.close().catch(() => {});
}

function viewport(size) {
  return {
    width: Math.min(1600, Math.max(280, Math.round(Number(size?.width) || 800))),
    height: Math.min(1000, Math.max(180, Math.round(Number(size?.height) || 500))),
  };
}

async function navigate(tab, value, reload = false) {
  const url = publicAddress(value, protectedHosts);
  tab.notice = undefined;
  tab.popupGestureUntil = 0;
  tab.popupIntent = undefined;
  try {
    if (reload && tab.page.url() === url.href) await tab.page.reload({ waitUntil: 'commit' });
    else await tab.page.goto(url.href, { waitUntil: 'commit' });
  } catch {
    tab.failedUrl = tab.page.url();
    tab.notice ??= 'Halaman gagal dimuat. Periksa alamat atau pilih Muat ulang.';
  }
}

async function watchPopups(tab, page) {
  const client = await tab.context.newCDPSession(page);
  await client.send('Page.enable');
  client.on('Page.windowOpen', ({ url, userGesture }) => {
    if (page !== tab.page) return;
    tab.popupIntent = undefined;
    if (!userGesture || Date.now() > (tab.popupGestureUntil ?? 0)) return;
    tab.popupGestureUntil = 0;
    try {
      if (url && url !== 'about:blank') publicAddress(url, protectedHosts);
      tab.popupIntent = { page, expiresAt: Date.now() + 1500 };
    } catch { /* The public navigation policy also applies to requested pop-ups. */ }
  });
}

async function showPopup(tab, popup, intent) {
  try {
    const opener = await popup.opener();
    if (opener && opener !== intent.page) throw new Error('Unexpected popup opener.');
    if (!popup.url() || popup.url() === 'about:blank') {
      await popup.waitForURL(/^https?:\/\//i, { waitUntil: 'commit', timeout: 5000 });
    }
    publicAddress(popup.url(), protectedHosts);
    await configurePage(tab, popup);
    tab.page = popup;
    tab.notice = undefined;
    tab.failedUrl = undefined;
    await intent.page.close().catch(() => {});
  } catch {
    tab.notice = 'Halaman dari tautan gagal dibuka atau diblokir.';
    await popup.close().catch(() => {});
  }
}

async function configurePage(tab, page) {
  page.setDefaultTimeout(4500);
  page.setDefaultNavigationTimeout(12000);
  page.on('framenavigated', frame => {
    if (page === tab.page && frame === page.mainFrame()) tab.failedUrl = undefined;
  });
  page.on('download', download => {
    tab.notice = 'Unduhan situs publik diblokir di mode web.';
    void download.cancel().catch(() => {});
  });
  page.on('dialog', dialog => { void dialog.dismiss().catch(() => {}); });
  page.on('filechooser', chooser => {
    tab.notice = 'Pemilihan file diblokir di mode web.';
    void chooser.setFiles([]).catch(() => {});
  });
  page.on('requestfailed', failed => {
    if (page === tab.page && failed.isNavigationRequest() && failed.frame() === page.mainFrame() &&
        failed.failure()?.errorText !== 'net::ERR_ABORTED') tab.notice = 'Halaman gagal dimuat atau diblokir.';
  });
  await watchPopups(tab, page);
}

async function openTab(size) {
  const tab = { touched: Date.now(), started: Date.now(), busy: true };
  const id = randomUUID();
  tabs.set(id, tab);
  try {
    const browser = await getBrowser();
    tab.context = await browser.newContext({ viewport: viewport(size), acceptDownloads: false, serviceWorkers: 'block' });
    await tab.context.addInitScript(() => {
      document.addEventListener('click', event => {
        if (!event.isTrusted || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const link = event.composedPath().find(node => node instanceof HTMLAnchorElement || node instanceof HTMLAreaElement);
        if (!link || link.hasAttribute('download') || !/^https?:$/i.test(link.protocol)) return;
        const target = link.target || document.querySelector('base[target]')?.target;
        if (target?.toLowerCase() === '_blank') link.target = '_self';
      }, true);
    });
    tab.page = await tab.context.newPage();
    await configurePage(tab, tab.page);
    tab.context.on('page', popup => {
      const intent = tab.popupIntent;
      tab.popupIntent = undefined;
      if (intent?.page === tab.page && Date.now() <= intent.expiresAt && !tab.popupTask) {
        tab.popupTask = showPopup(tab, popup, intent).finally(() => { tab.popupTask = undefined; });
      } else {
        if (!tab.popupTask) tab.notice = 'Jendela pop-up diblokir oleh kebijakan browser.';
        void popup.close().catch(() => {});
      }
    });
    return { id, tab };
  } catch (error) {
    await closeTab(id, tab);
    throw error;
  }
}

async function interact(tab, input) {
  const { mouse, keyboard } = tab.page;
  const size = tab.page.viewportSize();
  const x = Math.min(size.width - 1, Math.max(0, Math.round(Number(input.x) || 0)));
  const y = Math.min(size.height - 1, Math.max(0, Math.round(Number(input.y) || 0)));
  if (input.type === 'move') await mouse.move(x, y);
  if (input.type === 'click') {
    tab.popupGestureUntil = Date.now() + 1500;
    await mouse.click(x, y);
  }
  if (input.type === 'wheel') {
    await mouse.move(x, y);
    await mouse.wheel(Math.max(-1500, Math.min(1500, Number(input.dx) || 0)), Math.max(-1500, Math.min(1500, Number(input.dy) || 0)));
  }
  if (input.type === 'text' && typeof input.text === 'string') await keyboard.insertText(input.text.slice(0, 4096));
  if (input.type === 'key' && /^(Enter|Backspace|Delete|Escape|(?:Shift\+)?Tab|Arrow(?:Up|Down|Left|Right)|Home|End|PageUp|PageDown|Control\+A)$/.test(input.key)) {
    if (input.key === 'Enter') tab.popupGestureUntil = Date.now() + 1500;
    await keyboard.press(input.key);
  }
}

async function updateTab(tab, body, response, id) {
  await tab.popupTask;
  if (body.size) {
    const size = viewport(body.size);
    const current = tab.page.viewportSize();
    if (size.width !== current.width || size.height !== current.height) await tab.page.setViewportSize(size);
  }
  if (typeof body.url === 'string') await navigate(tab, body.url, body.reload === true);
  for (const input of (Array.isArray(body.inputs) ? body.inputs.slice(0, 48) : [])) {
    if (input && typeof input === 'object') await interact(tab, input);
  }
  await tab.popupTask;
  const page = tab.page;
  const pageUrl = page.url();
  let url;
  try {
    if (pageUrl !== tab.failedUrl) url = publicAddress(pageUrl, protectedHosts).href;
  } catch { /* Chromium can display an internal error page. */ }
  const title = url ? await page.title().catch(() => '') : '';
  const frame = url ? await page.screenshot({ type: 'jpeg', quality: 70, timeout: 3000 }).catch(() => undefined) : undefined;
  json(response, 200, { id, url, title: title.slice(0, 250), frame: frame?.toString('base64'), notice: tab.notice });
}

async function handleBrowser(incoming, response) {
  if (incoming.method !== 'POST' || incoming.headers.origin !== origin.origin ||
      incoming.headers['content-type']?.split(';')[0] !== 'application/json') {
    json(response, 403, { error: 'Request browser ditolak.' });
    return;
  }
  let body;
  try {
    body = await readInput(incoming);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid body.');
    if (typeof body.url === 'string') publicAddress(body.url, protectedHosts);
  } catch {
    json(response, 400, { error: 'Alamat atau input browser diblokir.' });
    return;
  }
  let id = body.id;
  let tab = tabs.get(id);
  if (body.close === true) {
    if (tab) await closeTab(id, tab);
    json(response, 200, {});
    return;
  }
  if (typeof id === 'string' && !tab) {
    json(response, 410, { error: 'Sesi browser berakhir. Pilih Muat ulang untuk melanjutkan.' });
    return;
  }
  if (tab?.busy || (!tab && (tabs.size >= maxTabs || typeof body.url !== 'string'))) {
    json(response, 429, { error: 'Browser sedang sibuk. Coba lagi sebentar.' });
    return;
  }
  const opening = !tab;
  try {
    if (!tab) ({ id, tab } = await openTab(body.size));
    tab.busy = true;
    tab.touched = Date.now();
    await updateTab(tab, body, response, id);
  } catch {
    if (tab && opening) await closeTab(id, tab);
    json(response, 503, { error: 'Layanan browser belum siap atau halaman berhenti merespons.' });
  } finally {
    if (tab) tab.busy = false;
  }
}

function forward(incoming, outgoing) {
  if (!incoming.url?.startsWith('/') || incoming.url.startsWith('//')) {
    outgoing.writeHead(400).end();
    return;
  }
  const send = upstream.protocol === 'https:' ? httpsRequest : request;
  const target = send(upstream.origin, {
    path: incoming.url, method: incoming.method, headers: { ...incoming.headers, host: upstream.host }, timeout: 30_000,
  }, response => {
    outgoing.writeHead(response.statusCode, response.headers);
    response.pipe(outgoing);
  });
  target.on('timeout', () => target.destroy());
  target.on('error', () => {
    if (outgoing.headersSent) outgoing.destroy();
    else json(outgoing, 502, { error: 'Server simulator belum tersedia.' });
  });
  outgoing.on('close', () => target.destroy());
  incoming.pipe(target);
}

const server = createServer((incoming, response) => {
  if (incoming.url === '/api/public-browser') {
    void handleBrowser(incoming, response).catch(() => response.destroy());
  } else forward(incoming, response);
});
server.listen(port, '127.0.0.1', () => {
  console.log('Backend simulator: http://127.0.0.1:' + port);
  console.log('Alamat frontend:', origin.origin);
});

setInterval(() => {
  const now = Date.now();
  for (const [id, tab] of tabs) {
    if (now - tab.touched > idleTime || now - tab.started > maxAge) void closeTab(id, tab);
  }
}, 30_000).unref();
