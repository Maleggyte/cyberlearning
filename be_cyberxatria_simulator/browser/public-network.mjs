import { lookup } from 'node:dns/promises';
import { createServer, request } from 'node:http';
import { BlockList, connect } from 'node:net';

const reserved = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 3],
]) reserved.addSubnet(address, prefix);

export function publicAddress(value, protectedHosts) {
  const url = new URL(value);
  const host = url.hostname.replace(/\.$/, '').toLowerCase();
  if (!['http:', 'https:'].includes(url.protocol) || url.port || url.username || url.password ||
      !host.includes('.') || /[\[\]:]/.test(host) || protectedHosts.has(host) ||
      /(?:^|\.)(localhost|local|test|invalid|example|internal|onion|home\.arpa)$/.test(host) ||
      (/^[\d.]+$/.test(host) && reserved.check(host))) throw new Error('Alamat diblokir.');
  return url;
}

async function resolvePublic(url) {
  const results = await lookup(url.hostname, { all: true, family: 4, verbatim: true });
  if (!results.length || results.some(({ address }) => reserved.check(address))) {
    throw new Error('Jaringan privat diblokir.');
  }
  return results[0].address;
}

export function createPublicProxy(protectedHosts) {
  const server = createServer(async (incoming, outgoing) => {
    try {
      const url = publicAddress(incoming.url, protectedHosts);
      if (url.protocol !== 'http:') throw new Error('Invalid forwarding protocol.');
      const address = await resolvePublic(url);
      if (outgoing.destroyed) return;
      const headers = { ...incoming.headers, host: url.host };
      delete headers['proxy-authorization'];
      delete headers['proxy-connection'];
      const website = request({
        hostname: address, port: 80, path: url.pathname + url.search, method: incoming.method, headers,
        timeout: 20_000,
      }, response => {
        outgoing.writeHead(response.statusCode, response.headers);
        response.pipe(outgoing);
      });
      website.on('timeout', () => website.destroy());
      website.on('error', () => outgoing.destroy());
      outgoing.on('close', () => website.destroy());
      incoming.pipe(website);
    } catch {
      outgoing.writeHead(403).end();
    }
  });
  server.on('connect', async (incoming, client, head) => {
    client.on('error', () => client.destroy());
    try {
      if (!/^[\w.-]+:443$/i.test(incoming.url)) throw new Error('Invalid tunnel destination.');
      const url = publicAddress('https://' + incoming.url, protectedHosts);
      const address = await resolvePublic(url);
      if (client.destroyed) return;
      // Connect to the checked address itself so the browser cannot resolve it a second time.
      const website = connect(443, address, () => {
        client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (head.length) website.write(head);
        client.pipe(website).pipe(client);
      });
      website.setTimeout(90_000, () => website.destroy());
      website.on('error', () => client.destroy());
      website.on('close', () => client.destroy());
      client.on('close', () => website.destroy());
    } catch {
      client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    }
  });
  server.maxConnections = 512;
  return server;
}
