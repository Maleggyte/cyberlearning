import express from 'express';
import { resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import api from './app';

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  if (req.headers.host !== origin.slice('http://'.length) ||
      (req.headers.origin && req.headers.origin !== origin) || req.headers['sec-fetch-site'] === 'cross-site') {
    res.sendStatus(403);
    return;
  }
  res.set('X-Frame-Options', 'DENY');
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use(express.static(resolve(__dirname, 'web'), { dotfiles: 'deny' }));
app.use(api);

// A stable origin keeps locally imported scenarios and preferences across launches.
const server = app.listen(38147, '127.0.0.1', () => {
  const address = server.address() as AddressInfo;
  process.stdout.write(`SAT_PORT=${address.port}\n`);
});

let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  server.close();
  server.closeAllConnections();
  process.stdin.pause();
}
server.on('error', () => { process.exitCode = 1; stop(); });
process.stdin.once('end', stop);
process.stdin.resume();
