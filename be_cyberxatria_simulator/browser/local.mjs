import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as pause } from 'node:timers/promises';

const backend = fileURLToPath(new URL('../', import.meta.url));
const assets = process.env.SIMULATOR_FRONTEND_ASSETS;
if (assets && !existsSync(join(assets, 'index.html'))) {
  console.error('SIMULATOR_FRONTEND_ASSETS harus menunjuk ke folder build frontend yang berisi index.html.');
  process.exit(1);
}
const workerPort = process.env.SIMULATOR_LOCAL_WORKER_PORT || '18877';
const upstream = 'http://127.0.0.1:' + workerPort;
const frontendOrigin = process.env.SIMULATOR_WEB_ORIGIN ||
  (assets ? 'http://127.0.0.1:' + (process.env.SIMULATOR_WEB_PORT || '8790') : 'http://127.0.0.1:3000');
const worker = spawn(process.execPath, [
  join(backend, 'node_modules/wrangler/bin/wrangler.js'), 'dev',
  ...(assets ? ['--assets', assets] : []),
  '--ip', '127.0.0.1', '--port', workerPort, '--show-interactive-dev-session', 'false',
], {
  cwd: backend, windowsHide: true, stdio: 'inherit',
  env: {
    ...process.env,
    WRANGLER_SEND_METRICS: 'false',
    WRANGLER_REGISTRY_PATH: mkdtempSync(join(tmpdir(), 'simulator-wrangler-')),
  },
});
let gateway;
const stop = () => {
  gateway?.kill();
  worker.kill();
};
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
try {
  let ready = false;
  for (let attempt = 0; attempt < 40 && worker.exitCode === null; attempt++) {
    await pause(500);
    try {
      const response = await fetch(upstream + '/api/scenarios', { signal: AbortSignal.timeout(1000) });
      await response.body?.cancel();
      if (response.ok) { ready = true; break; }
    } catch { /* Give the local worker time to start. */ }
  }
  if (!ready) throw new Error('Server skenario lokal gagal dimulai.');
  gateway = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], {
    windowsHide: true, stdio: 'inherit',
    env: { ...process.env, SIMULATOR_UPSTREAM: upstream, SIMULATOR_WEB_ORIGIN: frontendOrigin },
  });
  const [code] = await Promise.race([once(gateway, 'exit'), once(worker, 'exit')]);
  process.exitCode = code ?? 0;
} catch (error) {
  process.exitCode = 1;
  console.error(error.message);
} finally {
  stop();
}
