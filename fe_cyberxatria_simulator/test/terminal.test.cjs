/* eslint-disable @typescript-eslint/no-require-imports -- The test loader transpiles TypeScript into CommonJS. */
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS }, fileName: filename,
  });
  module._compile(outputText, filename);
};

const { initializeTerminalFolders, terminalHome, directory, terminalPath } = require('../app/services/terminalFs.ts');
const { availableTerminalCommands, completeTerminal, executeTerminalSegment, parseTerminalLine, rejectedTerminalCommand, terminalCwd } = require('../app/services/terminalInterpreter.ts');
const { buildTerminalNetwork } = require('../app/services/terminalNetwork.ts');
const { defaultTerminalSettings, formatTerminalPrompt } = require('../app/services/terminalSystem.ts');

const demo = { name: 'Panduan.txt', kind: 'Text Document', size: '20 bytes', modified: '03/12/2026', content: 'Verify the sender.\nReport suspicious mail.' };
const lookup = ['Name: verifikasi-mtm.test', 'Address: 203.0.113.44 (External / Unverified)'];
const now = new Date('2026-12-03T08:00:00Z');

function createShell() {
  const context = {
    folders: initializeTerminalFolders({ Documents: [demo], Downloads: [] }), cwd: terminalHome, settings: defaultTerminalSettings(),
    custom: { nslookup: lookup, statusendpoint: ['Endpoint verified.'], certutil: ['Fixture SHA256'] },
    system: { skin: 'win11', processes: ['browser', 'terminal'], now, power: null },
    network: { mode: 'connected', dnsRecords: buildTerminalNetwork(['https://verifikasi-mtm.test/'], lookup), lookupFixture: lookup, browserOpen: true },
  };
  return { context, run(command) {
    const result = executeTerminalSegment(parseTerminalLine(command)[0], context);
    context.folders = result.folders;
    context.cwd = result.cwd;
    context.settings = result.settings;
    if (result.power !== undefined) context.system.power = result.power;
    if (result.close) context.system.processes = context.system.processes.filter(id => id !== result.close);
    return result;
  } };
}

test('manages quoted files and folders in the same data shape consumed by Explorer', () => {
  const { run, context } = createShell();
  assert.match(run('dir').lines.join(' '), /Documents/);
  assert.equal(terminalCwd('PS C:\\Users\\peserta.mtm\\Downloads>', context.folders).at(-1), 'Downloads');
  assert.equal(run('cd documents').cwd.at(-1), 'Documents');
  assert.match(run('type Panduan.txt').lines[0], /Verify/);
  assert.deepEqual(run('find /i /n "SUSPICIOUS" Panduan.txt').lines, ['[2]Report suspicious mail.']);
  assert.equal(run('find "missing" Panduan.txt').code, 1);
  assert.equal(run('mkdir "QA Folder\\Nested"').code, 0);
  assert.match(run('tree /f').lines.join('\n'), /QA Folder[\s\S]*Nested/);
  assert.equal(run('cd "QA Folder"').code, 0);
  assert.equal(run('echo "A & B" > "first file.txt"').code, 0);
  assert.equal(run('echo second >> "first file.txt"').code, 0);
  assert.deepEqual(run('type "first file.txt"').lines.slice(0, 2), ['A & B', 'second']);
  assert.equal(run('copy "first file.txt" copy.txt').code, 0);
  assert.equal(run('ren copy.txt renamed.txt').code, 0);
  assert.equal(run('move renamed.txt "%USERPROFILE%\\Downloads"').code, 0);
  assert.equal(context.folders.Downloads[0].name, 'renamed.txt');
  assert.equal(run('del "%USERPROFILE%\\Downloads\\renamed.txt"').code, 0);
  assert.equal(context.folders.Downloads.length, 0);
  assert.equal(run('rmdir Nested').code, 0);
  assert.equal(run('cd ..').cwd.at(-1), 'Documents');
  assert.equal(run('rmdir "QA Folder"').code, 1);
  assert.equal(run('rmdir /s /q "QA Folder"').code, 0);
  assert.ok(run('dir /b').lines.includes('Panduan.txt'));
  assert.match(run('where ping').lines[0], /System32\\ping\.exe/);
  assert.equal(run('cd missing').code, 1);
  assert.equal(run('mkdir C:\\Windows\\Protected').code, 1);
});

test('supports chained operators, escaped literals, completion, and clean failures', () => {
  const { run, context } = createShell();
  const segments = parseTerminalLine('echo "A & B" && echo done || echo fail & echo ^&');
  assert.deepEqual(segments.map(value => value.gate), ['&', '&&', '||', '&']);
  assert.deepEqual(segments.map(value => value.words[1]), ['A & B', 'done', 'fail', '&']);
  assert.throws(() => parseTerminalLine('echo "unclosed'));
  assert.throws(() => parseTerminalLine('echo hello &&'));
  assert.equal(run('mkdir "Folder satu"').code, 0);
  const commands = availableTerminalCommands(context.custom);
  assert.deepEqual(completeTerminal('ipco', context.folders, context.cwd, commands), ['ipconfig ']);
  assert.deepEqual(completeTerminal('cd "Folder s', context.folders, context.cwd, commands), ['cd "Folder satu"']);
  assert.deepEqual(completeTerminal('copy "old file.txt" Down', context.folders, context.cwd, commands), ['copy "old file.txt" Downloads']);
  assert.equal(run('hello').activity.command, 'unknown');
  assert.match(run('hello').lines[0], /operable program or batch file/);
  for (const command of ['powershell -Command test', 'C:\\test.bat', 'curl http://example.com', 'net user']) {
    const result = run(command);
    assert.equal(result.activity.result, 'blocked');
    assert.equal(result.activity.risky, true);
    assert.equal(result.target, undefined);
  }
  assert.equal(rejectedTerminalCommand('powershell | something').result, 'blocked');
  assert.equal(run('statusendpoint').target, 'statusendpoint');
  assert.equal(run('certutil').target, 'certutil');
});

test('reports a consistent virtual machine, keeps settings, and gates privileged actions', () => {
  const { run, context } = createShell();
  const name = run('hostname').lines[0];
  assert.match(run('systeminfo').lines.join('\n'), new RegExp(name));
  assert.equal(run('whoami').lines[0], 'mtm\\peserta.mtm');
  assert.match(run('ver').lines[0], /26100/);
  assert.equal(run('date /t').lines[0], now.toLocaleDateString('id-ID'));
  assert.equal(run('time /t').lines[0], now.toLocaleTimeString('id-ID'));
  assert.match(run('tasklist').lines.join('\n'), /msedge.exe/);
  assert.equal(run('taskkill /pid 4').code, 1);
  assert.equal(run('taskkill /im msedge.exe').close, 'browser');
  assert.doesNotMatch(run('tasklist').lines.join('\n'), /msedge.exe/);
  assert.equal(run('set LABEL=training').code, 0);
  assert.deepEqual(run('set LABEL').lines, ['LABEL=training']);
  assert.deepEqual(run('echo %LABEL%').lines, ['training']);
  assert.match(run('help').lines.join(' '), /chkdsk/);
  assert.equal(run('chkdsk C:').code, 0);
  assert.equal(run('chkdsk /f').code, 1);
  assert.equal(run('sfc /scannow').code, 1);
  assert.equal(run('sfc /verifyonly').code, 0);
  assert.equal(run('shutdown /s').power.mode, 'shutdown');
  assert.equal(run('shutdown /r /t 3').power.mode, 'restart');
  assert.equal(run('shutdown /a').power, null);
  assert.equal(run('color 0a').settings.color, '0a');
  assert.equal(run('color 11').code, 1);
  assert.equal(run('title Lab CMD').settings.title, 'Lab CMD');
  assert.equal(run('prompt $P$G').settings.prompt, '$P$G');
  assert.equal(formatTerminalPrompt(context.settings, context.cwd, 0), terminalPath(context.cwd) + '>');
  assert.ok(run('cls').clear);
  assert.equal(run('exit').close, 'terminal');
  assert.ok(directory(context.folders, context.cwd).entries.some(file => file.name === 'Documents'));
});

test('network diagnostics share one simulated machine and honor offline mode', () => {
  const { run, context } = createShell();
  assert.match(run('ipconfig').lines.join(' '), /10\.26\.10\.104/);
  assert.match(run('ipconfig /all').lines.join(' '), /10\.26\.10\.2/);
  assert.match(run('ping -n 2 verifikasi-mtm.test').lines.join(' '), /Received = 2/);
  assert.match(run('tracert verifikasi-mtm.test').lines.join(' '), /10\.26\.10\.1/);
  assert.match(run('nslookup verifikasi-mtm.test').lines.join(' '), /203\.0\.113\.44/);
  assert.deepEqual(run('nslookup').lines, lookup);
  assert.match(run('netstat -ano').lines.join(' '), /ESTABLISHED\s+1040/);
  assert.match(run('arp -a').lines.join(' '), /10\.26\.10\.1/);
  assert.match(run('getmac /v').lines.join(' '), /02-26-10-00-01-04/);
  context.network.mode = 'offline';
  assert.match(run('ipconfig').lines.join(' '), /disconnected/);
  assert.equal(run('ping verifikasi-mtm.test').code, 1);
  assert.equal(run('ping localhost').code, 0);
  assert.doesNotMatch(run('netstat').lines.join(' '), /ESTABLISHED/);
});
