import { MTM_TEST_DOMAIN } from '../../shared/mtmIdentity';

export const terminalMachine = { name: 'MTM-WS-104', ip: '10.26.10.104', gateway: '10.26.10.1', dns: '10.26.10.2',
  mask: '255.255.255.0', mac: '02-26-10-00-01-04', ram: '8,192 MB', processor: 'Virtual x64 Processor, 4 cores', domain: MTM_TEST_DOMAIN };
export const networkCommands = ['ipconfig', 'ping', 'tracert', 'nslookup', 'netstat', 'arp', 'getmac'] as const;
type NetworkCommand = typeof networkCommands[number];

export type TerminalNetwork = { mode: 'connected' | 'offline' | 'airplane'; dnsRecords: Record<string, string>; lookupFixture?: string[]; browserOpen: boolean };

export function buildTerminalNetwork(urls: string[], lookup?: string[]): TerminalNetwork['dnsRecords'] {
  const machine = terminalMachine;
  const records: Record<string, string> = Object.assign(Object.create(null), {
    localhost: '127.0.0.1', [machine.name.toLowerCase()]: machine.ip, [`dns.${machine.domain}`]: machine.dns,
    [`portal.${machine.domain}`]: '10.26.10.20', [`files.${machine.domain}`]: '10.26.10.21',
  });
  for (const value of urls) {
    try {
      const host = new URL(value).hostname.toLowerCase();
      if (!Object.hasOwn(records, host)) records[host] = `203.0.113.${10 + [...host].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 230, 0)}`;
    } catch { /* Only configured URLs supply records. */ }
  }
  const name = lookup?.find(line => /^name\s*:/i.test(line))?.split(':')[1]?.trim().toLowerCase();
  const address = lookup?.findLast(line => /^address\s*:/i.test(line))?.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/)?.[0];
  if (name && address) records[name] = address;
  return records;
}

export function runTerminalNetwork(command: NetworkCommand, args: string[], network: TerminalNetwork) {
  const m = terminalMachine;
  const up = network.mode === 'connected';
  const flags = args.map(arg => arg.toLowerCase());
  const result = (lines: string[], code = 0, delay = 0) => ({ lines, code, delay });
  const syntax = () => result(['The syntax of the command is incorrect.'], 1);
  const options = (...allowed: string[]) => flags.every(flag => allowed.includes(flag));
  if (command === 'ipconfig') {
    if (!options('/all')) return syntax();
    return result(['Windows IP Configuration', ...(flags.includes('/all') ? [`   Host Name . . . . . . . . . : ${m.name}`, `   Primary DNS Suffix  . . . . : ${m.domain}`] : []), '',
      'Wireless LAN adapter Wi-Fi:', ...(up ? [`   IPv4 Address. . . . . . . . : ${m.ip}`, `   Subnet Mask . . . . . . . . : ${m.mask}`,
        `   Default Gateway . . . . . . : ${m.gateway}`, ...(flags.includes('/all') ? [`   Physical Address. . . . . . : ${m.mac}`, `   DNS Servers . . . . . . . . : ${m.dns}`, '   DHCP Enabled. . . . . . . . : Yes'] : [])]
        : ['   Media State . . . . . . . . : Media disconnected'])]);
  }
  if (command === 'getmac') return options('/v') ? result(['Physical Address    Transport Name', `${m.mac}   ${up ? 'Wi-Fi' : 'Media disconnected'}`]) : syntax();
  if (command === 'arp') return options('-a') ? result(up ? [`Interface: ${m.ip}`, '  Internet Address      Physical Address      Type',
    `  ${m.gateway.padEnd(22)}02-26-10-00-00-01      dynamic`, `  ${m.dns.padEnd(22)}02-26-10-00-00-02      dynamic`] : ['No ARP Entries Found.']) : syntax();
  if (command === 'netstat') {
    if (!flags.every(flag => /^-[ano]+$/.test(flag))) return syntax();
    return result(['Active Connections', '', '  Proto  Local Address         Foreign Address       State',
      ...(up && network.browserOpen ? [`  TCP    ${m.ip}:51004     10.26.10.20:443       ESTABLISHED${flags.some(flag => flag.includes('o')) ? '   1040' : ''}`] : []),
      ...(flags.some(flag => flag.includes('a')) ? ['  TCP    127.0.0.1:8080        0.0.0.0:0             LISTENING'] : [])]);
  }
  if (command === 'nslookup' && !args.length && up && network.lookupFixture?.length) return result(network.lookupFixture);
  let count = 4;
  let host = args[0]?.toLowerCase().replace(/\.$/, '');
  if (command === 'ping' && flags[0] === '-n' && args.length === 3 && /^\d+$/.test(args[1])) {
    count = Number(args[1]);
    host = args[2].toLowerCase().replace(/\.$/, '');
    if (count < 1 || count > 10) return syntax();
  } else if (args.length !== 1) return syntax();
  if (!host || !/^[a-z\d.-]{1,253}$/i.test(host)) return syntax();
  const ip = network.dnsRecords[host] ?? (Object.values(network.dnsRecords).includes(host) || host === m.gateway ? host : undefined);
  const local = ip === '127.0.0.1' || ip === m.ip;
  if (!up && (command === 'nslookup' || !local)) return result(['General failure. The virtual network adapter is disconnected.'], 1);
  if (command === 'nslookup') return ip ? result([`Server:  dns.${m.domain}`, `Address: ${m.dns}`, '', `Name:    ${host}`, `Address: ${ip}`]) : result([`*** dns.${m.domain} can't find ${host}: Non-existent domain`], 1);
  if (!ip) return result([`${command === 'ping' ? 'Ping request could not find host' : 'Unable to resolve target system name'} ${host}.`], 1);
  const latency = local ? 1 : ip.startsWith('10.') ? 3 : 24;
  if (command === 'tracert') return result([`Tracing route to ${host} [${ip}]`, '',
    ...(!local && ip !== m.gateway ? [`  1     1 ms     1 ms     1 ms  ${m.gateway}`] : []),
    `  ${!local && ip !== m.gateway ? 2 : 1}     ${latency} ms     ${latency} ms     ${latency + 1} ms  ${ip}`, 'Trace complete.'], 0, 170);
  return result([`Pinging ${host} [${ip}] with 32 bytes of data:`,
    ...Array.from({ length: count }, (_, index) => `Reply from ${ip}: bytes=32 time=${latency + index % 2}ms TTL=${local ? 128 : latency < 5 ? 127 : 56}`),
    '', `Ping statistics for ${ip}:`, `    Packets: Sent = ${count}, Received = ${count}, Lost = 0 (0% loss)`], 0, 155);
}
