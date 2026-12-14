const fs = require('node:fs');
const path = require('node:path');

const backend = path.resolve(process.argv[3] || path.join(__dirname, '../../be_cyberxatria_simulator'));
const frontend = path.resolve(__dirname, '..');
const output = path.resolve(process.argv[2]);
const esbuild = require(require.resolve('esbuild', { paths: [backend] }));
const licenses = new Map();

function addLicense(directory) {
  const manifest = path.join(directory, 'package.json');
  if (!fs.existsSync(manifest)) return;
  const metadata = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  const key = `${metadata.name}@${metadata.version}`;
  if (licenses.has(key)) return;
  const contents = fs.readdirSync(directory).filter(name => /^(?:licen[cs]e|copying|notice)(?:\..+)?$/i.test(name))
    .filter(name => fs.statSync(path.join(directory, name)).isFile())
    .map(name => `${name}\n${fs.readFileSync(path.join(directory, name), 'utf8')}`);
  if (contents.length) licenses.set(key, contents.join('\n\n'));
}

async function build() {
  const { metafile } = await esbuild.build({
    absWorkingDir: backend, entryPoints: ['src/portable.ts'], outfile: path.join(output, 'portable.cjs'),
    platform: 'node', target: 'node22', format: 'cjs', bundle: true, minify: true, metafile: true,
  });
  for (const input of Object.keys(metafile.inputs)) {
    const normalized = input.replaceAll('\\', '/');
    const dependency = normalized.match(/(node_modules\/(?:@[^/]+\/)?[^/]+)(?:\/|$)/);
    if (dependency) addLicense(path.resolve(backend, dependency[1]));
  }
  const lock = JSON.parse(fs.readFileSync(path.join(frontend, 'package-lock.json'), 'utf8'));
  for (const [name, metadata] of Object.entries(lock.packages)) {
    if (name.startsWith('node_modules/') && !metadata.dev) addLicense(path.resolve(frontend, name));
  }
  const licensePath = path.join(output, 'licenses');
  fs.mkdirSync(licensePath, { recursive: true });
  fs.writeFileSync(path.join(licensePath, 'JavaScript-dependencies.txt'), Array.from(licenses, ([name, content]) => `${name}\n${content}`).join('\n\n---\n\n'));
}
build().catch(error => { console.error(error); process.exitCode = 1; });
