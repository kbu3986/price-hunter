#!/usr/bin/env node
/**
 * Price Hunter — Chromium 주력 브라우저 chrome-devtools MCP 직결 셋업 & 진단 도구
 *
 * 지원 OS: Windows, macOS, Linux (Node.js 20.19+ / 22.12+ / 23+, 무의존성)
 * 지원 브라우저: Microsoft Edge, Google Chrome, Brave, Vivaldi, Naver Whale (Chromium 144+)
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs as nodeParseArgs } from 'node:util';

export const SUPPORTED_BROWSERS = ['edge', 'chrome', 'brave', 'vivaldi', 'whale'];

export function expandTilde(inputPath, home = os.homedir()) {
  if (typeof inputPath !== 'string') return inputPath;
  if (inputPath === '~') return home;
  if (inputPath.startsWith('~/') || inputPath.startsWith('~\\')) {
    return path.join(home, inputPath.slice(2));
  }
  return inputPath;
}

export function samePath(a, b, platform = process.platform) {
  const ra = path.resolve(a);
  const rb = path.resolve(b);
  if (platform === 'win32' || platform === 'darwin') {
    return ra.toLowerCase() === rb.toLowerCase();
  }
  return ra === rb;
}

export function getBrowserDefinitions(
  platform = process.platform,
  env = process.env,
  home = os.homedir()
) {
  const localAppData = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const xdgConfig = env.XDG_CONFIG_HOME || path.join(home, '.config');

  const defs = [
    {
      id: 'edge',
      name: 'Microsoft Edge',
      inspectUrl: 'edge://inspect/#remote-debugging',
      processNames: {
        win32: ['msedge.exe'],
        darwin: ['microsoft edge'],
        linux: ['msedge', 'microsoft-edge'],
      },
      winProgIds: ['MSEdgeHTM'],
      macBundleHints: ['com.microsoft.edgemac'],
      linuxDesktopHints: ['microsoft-edge'],
      userDataDirs: {
        win32: path.join(localAppData, 'Microsoft', 'Edge', 'User Data'),
        darwin: path.join(home, 'Library', 'Application Support', 'Microsoft Edge'),
        linux: path.join(xdgConfig, 'microsoft-edge'),
      },
    },
    {
      id: 'chrome',
      name: 'Google Chrome',
      inspectUrl: 'chrome://inspect/#remote-debugging',
      processNames: {
        win32: ['chrome.exe'],
        darwin: ['google chrome'],
        linux: ['chrome', 'google-chrome'],
      },
      winProgIds: ['ChromeHTML'],
      macBundleHints: ['com.google.chrome'],
      linuxDesktopHints: ['google-chrome'],
      userDataDirs: {
        win32: path.join(localAppData, 'Google', 'Chrome', 'User Data'),
        darwin: path.join(home, 'Library', 'Application Support', 'Google', 'Chrome'),
        linux: path.join(xdgConfig, 'google-chrome'),
      },
    },
    {
      id: 'brave',
      name: 'Brave Browser',
      inspectUrl: 'brave://inspect/#remote-debugging',
      processNames: {
        win32: ['brave.exe'],
        darwin: ['brave browser'],
        linux: ['brave', 'brave-browser'],
      },
      winProgIds: ['BraveHTML'],
      macBundleHints: ['com.brave.browser'],
      linuxDesktopHints: ['brave-browser'],
      userDataDirs: {
        win32: path.join(localAppData, 'BraveSoftware', 'Brave-Browser', 'User Data'),
        darwin: path.join(home, 'Library', 'Application Support', 'BraveSoftware', 'Brave-Browser'),
        linux: path.join(xdgConfig, 'BraveSoftware', 'Brave-Browser'),
      },
    },
    {
      id: 'vivaldi',
      name: 'Vivaldi',
      inspectUrl: 'vivaldi://inspect/#remote-debugging',
      processNames: {
        win32: ['vivaldi.exe'],
        darwin: ['vivaldi'],
        linux: ['vivaldi', 'vivaldi-bin'],
      },
      winProgIds: ['VivaldiHTM'],
      macBundleHints: ['com.vivaldi.vivaldi'],
      linuxDesktopHints: ['vivaldi'],
      userDataDirs: {
        win32: path.join(localAppData, 'Vivaldi', 'User Data'),
        darwin: path.join(home, 'Library', 'Application Support', 'Vivaldi'),
        linux: path.join(xdgConfig, 'vivaldi'),
      },
    },
    {
      id: 'whale',
      name: 'Naver Whale',
      inspectUrl: 'whale://inspect/#remote-debugging',
      processNames: {
        win32: ['whale.exe'],
        darwin: ['whale'],
        linux: ['whale', 'naver-whale'],
      },
      winProgIds: ['WhaleHTML'],
      macBundleHints: ['com.naver.whale'],
      linuxDesktopHints: ['naver-whale'],
      userDataDirs: {
        win32: path.join(localAppData, 'Naver', 'Naver Whale', 'User Data'),
        darwin: path.join(home, 'Library', 'Application Support', 'Naver', 'Whale'),
        linux: path.join(xdgConfig, 'naver-whale'),
      },
    },
  ];

  return defs.map((d) => ({
    id: d.id,
    name: d.name,
    inspectUrl: d.inspectUrl,
    processNames: d.processNames[platform] || d.processNames.linux,
    winProgIds: d.winProgIds,
    macBundleHints: d.macBundleHints,
    linuxDesktopHints: d.linuxDesktopHints,
    userDataDir: d.userDataDirs[platform] || d.userDataDirs.linux,
  }));
}

function printHelp() {
  console.log(`Price Hunter — chrome-devtools MCP 주력 브라우저 직결 셋업 & 진단 도구

사용법:
  node scripts/setup-browser-mcp.mjs [옵션]

옵션:
  --doctor                 현재 브라우저·원격 디버깅·MCP 설정 상태 진단 (읽기 전용)
  --apply                  ~/.gemini/config 에 MCP 설정 실제 반영 (기존 파일 자동 백업)
  --dry-run                변경될 JSON 미리보기 (기본 동작)
  --browser <name>         브라우저 지정: auto | edge | chrome | brave | vivaldi | whale (기본: auto)
  --user-data-dir <path>   커스텀 Chromium User Data 디렉터리 직접 지정
  --config-dir <path>      Antigravity config 디렉터리 지정 (기본: ~/.gemini/config)
  --mcp-version <ver>      chrome-devtools-mcp 버전 지정 (기본: latest)
  --no-background          backgroundNewPages 를 false 로 설정 (기본: true)
  --force                  존재하지 않는 프로필 경로여도 --apply 강제 반영
  --json                   --doctor 결과를 JSON 으로 출력
  -h, --help               도움말 출력

예시:
  node scripts/setup-browser-mcp.mjs --doctor
  node scripts/setup-browser-mcp.mjs --apply
  node scripts/setup-browser-mcp.mjs --browser chrome --apply
`);
}

function assertCleanValue(flagName, value) {
  if (!value || value.startsWith('-')) {
    throw new Error(`${flagName} 에 올바른 값이 필요합니다 (받은 값: "${value || ''}")`);
  }
  return value;
}

export function parseArgs(argv, home = os.homedir()) {
  let values;
  try {
    ({ values } = nodeParseArgs({
      args: argv,
      strict: true,
      allowPositionals: false,
      options: {
        help: { type: 'boolean', short: 'h', default: false },
        doctor: { type: 'boolean', default: false },
        apply: { type: 'boolean', default: false },
        'dry-run': { type: 'boolean', default: false },
        'no-background': { type: 'boolean', default: false },
        force: { type: 'boolean', default: false },
        json: { type: 'boolean', default: false },
        browser: { type: 'string' },
        'user-data-dir': { type: 'string' },
        'config-dir': { type: 'string' },
        'mcp-version': { type: 'string' },
      },
    }));
  } catch (err) {
    throw new Error(`${err.message} (--help 로 사용법 확인)`);
  }

  const activeModes = [
    values.doctor ? '--doctor' : null,
    values.apply ? '--apply' : null,
    values['dry-run'] ? '--dry-run' : null,
  ].filter(Boolean);

  if (activeModes.length > 1) {
    throw new Error(`모드 옵션은 동시에 하나만 지정할 수 있습니다: ${activeModes.join(', ')}`);
  }

  let browser = 'auto';
  if (values.browser !== undefined) {
    const raw = assertCleanValue('--browser', values.browser).toLowerCase();
    if (raw !== 'auto' && !SUPPORTED_BROWSERS.includes(raw)) {
      throw new Error(
        `지원하지 않는 --browser 값: "${values.browser}" (허용: auto, ${SUPPORTED_BROWSERS.join(', ')})`
      );
    }
    browser = raw;
  }

  let userDataDir = null;
  if (values['user-data-dir'] !== undefined) {
    userDataDir = path.resolve(expandTilde(assertCleanValue('--user-data-dir', values['user-data-dir']), home));
  }

  const defaultConfigDir = path.join(home, '.gemini', 'config');
  let configDir = defaultConfigDir;
  let explicitConfigDir = false;
  if (values['config-dir'] !== undefined) {
    configDir = path.resolve(expandTilde(assertCleanValue('--config-dir', values['config-dir']), home));
    explicitConfigDir = true;
  }

  let mcpVersion = 'latest';
  if (values['mcp-version'] !== undefined) {
    const ver = assertCleanValue('--mcp-version', values['mcp-version']);
    if (!/^[a-zA-Z0-9._-]+$/.test(ver)) {
      throw new Error(`올바르지 않은 --mcp-version 값: "${ver}"`);
    }
    mcpVersion = ver;
  }

  return {
    mode: values.doctor ? 'doctor' : values.apply ? 'apply' : 'dry-run',
    browser,
    userDataDir,
    configDir,
    explicitConfigDir,
    mcpVersion,
    backgroundNewPages: !values['no-background'],
    force: values.force,
    json: values.json,
    help: values.help,
  };
}

export function checkNodeVersion(versionStr = process.versions.node) {
  const [major, minor] = versionStr.split('.').map((n) => parseInt(n, 10));
  const ok =
    major >= 23 ||
    (major === 22 && minor >= 12) ||
    (major === 20 && minor >= 19);
  return { version: versionStr, ok };
}

export function parseMacLaunchServicesJson(rawJson, defs) {
  try {
    const parsed = JSON.parse(rawJson);
    const handlers = Array.isArray(parsed?.LSHandlers) ? parsed.LSHandlers : [];
    const httpsEntry = handlers.find(
      (h) => String(h?.LSHandlerURLScheme || '').toLowerCase() === 'https'
    );
    const bundle = String(
      httpsEntry?.LSHandlerRoleAll || httpsEntry?.LSHandlerRoleViewer || ''
    ).toLowerCase();
    if (!bundle) return null;
    const found = defs.find((d) => d.macBundleHints.some((hint) => bundle.includes(hint)));
    return found ? found.id : null;
  } catch {
    return null;
  }
}

function detectDefaultBrowserId(defs, platform = process.platform, home = os.homedir()) {
  try {
    if (platform === 'win32') {
      const out = execFileSync(
        'reg',
        [
          'query',
          'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice',
          '/v',
          'ProgId',
        ],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000 }
      );
      const match = out.match(/ProgId\s+REG_SZ\s+(\S+)/i);
      const progId = match ? match[1].toLowerCase() : '';
      const found = defs.find((d) =>
        d.winProgIds.some((p) => progId === p.toLowerCase() || progId.startsWith(`${p.toLowerCase()}.`))
      );
      return found ? found.id : null;
    }
    if (platform === 'darwin') {
      const plistPath = path.join(
        home,
        'Library',
        'Preferences',
        'com.apple.LaunchServices',
        'com.apple.launchservices.secure.plist'
      );
      if (!fs.existsSync(plistPath)) return null;
      const out = execFileSync('plutil', ['-convert', 'json', '-o', '-', plistPath], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 3000,
      });
      return parseMacLaunchServicesJson(out, defs);
    }
    if (platform === 'linux') {
      const out = execFileSync('xdg-settings', ['get', 'default-web-browser'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 3000,
      })
        .trim()
        .toLowerCase();
      const found = defs.find((d) => d.linuxDesktopHints.some((h) => out.includes(h)));
      return found ? found.id : null;
    }
  } catch {
    return null;
  }
  return null;
}

function addPortOwner(map, port, procName) {
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return;
  if (!map.has(port)) map.set(port, new Set());
  if (procName) map.get(port).add(procName.toLowerCase());
}

/**
 * Windows `netstat -ano` 출력에서 TCP/TCPv6 로컬 리스닝 소켓을 언어 무관하게 추출합니다.
 * (`0.0.0.0:0` 또는 `[::]:0` 원격 주소를 가진 5컬럼 TCP 행은 모든 로캘에서 리스닝 소켓임)
 */
export function parseWindowsNetstat(netstatOut, pidNames = new Map()) {
  const portOwners = new Map();
  for (const line of netstatOut.split(/\r?\n/)) {
    const cols = line.trim().split(/\s+/);
    if (cols.length < 5 || cols[0].toUpperCase() !== 'TCP') continue;
    const localAddr = cols[1];
    const foreignAddr = cols[2];
    const pid = parseInt(cols[cols.length - 1], 10);
    if (!/^(?:0\.0\.0\.0:0|\[::\]:0)$/.test(foreignAddr) || Number.isNaN(pid)) continue;
    const localMatch = localAddr.match(/^(?:127\.0\.0\.1|0\.0\.0\.0|\[::1\]|\[::\]):(\d+)$/);
    if (!localMatch) continue;
    addPortOwner(portOwners, parseInt(localMatch[1], 10), pidNames.get(pid) || null);
  }
  return portOwners;
}

export function parseMacLsof(lsofOut) {
  const portOwners = new Map();
  for (const line of lsofOut.split(/\r?\n/)) {
    // lsof +c 0 escapes spaces inside COMMAND as \x20
    const m = line.match(/^(\S+)\s+\d+.*?(?:127\.0\.0\.1|\*|\[::1\]):(\d+)\s+\(LISTEN\)/);
    if (!m) continue;
    const cmd = m[1].replace(/\\x20/g, ' ').trim();
    addPortOwner(portOwners, parseInt(m[2], 10), cmd);
  }
  return portOwners;
}

export function parseLinuxSs(ssOut) {
  const portOwners = new Map();
  for (const line of ssOut.split(/\r?\n/)) {
    const cols = line.trim().split(/\s+/);
    if (cols.length < 4 || cols[0].toUpperCase() !== 'LISTEN') continue;
    const localCol = cols[3];
    const m = localCol.match(
      /^(?:127\.0\.0\.1(?:%[^:]+)?|0\.0\.0\.0(?:%[^:]+)?|\*|\[::1?(?:%[^\]]+)?\]|::1?):(\d+)$/
    );
    if (!m) continue;
    const port = parseInt(m[1], 10);
    const rest = cols.slice(5).join(' ');
    const procMatches = [...rest.matchAll(/\("([^"]+)",pid=/g)];
    if (procMatches.length === 0) {
      addPortOwner(portOwners, port, null);
    } else {
      for (const pm of procMatches) addPortOwner(portOwners, port, pm[1]);
    }
  }
  return portOwners;
}

function getWindowsPidNameMap() {
  const map = new Map();
  try {
    const out = execFileSync('tasklist', ['/FO', 'CSV', '/NH'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 4000,
    });
    for (const line of out.split(/\r?\n/)) {
      const m = line.match(/^"([^"]+)","(\d+)"/);
      if (m) map.set(parseInt(m[2], 10), m[1].toLowerCase());
    }
  } catch {
    // ignore
  }
  return map;
}

/**
 * OS 소켓 테이블을 수동 조회해 `port -> Set<processName>` 맵을 반환합니다.
 * (브라우저에 직접 접속하지 않아 원격 디버깅 허용 팝업을 유발하지 않습니다.)
 */
export function getListeningPortOwners(platform = process.platform) {
  try {
    if (platform === 'win32') {
      const pidNames = getWindowsPidNameMap();
      const out = execFileSync('netstat', ['-ano'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 4000,
      });
      return parseWindowsNetstat(out, pidNames);
    }
    if (platform === 'darwin') {
      const out = execFileSync('lsof', ['+c', '0', '-nP', '-iTCP', '-sTCP:LISTEN'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: 4000,
      });
      return parseMacLsof(out);
    }
    const out = execFileSync('ss', ['-ltnp'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 4000,
    });
    return parseLinuxSs(out);
  } catch {
    return null;
  }
}

export function isPortOwnedByBrowser(browserMeta, port, listeningPortOwners) {
  if (!listeningPortOwners || !listeningPortOwners.has(port)) return false;
  const owners = listeningPortOwners.get(port);
  // OS 권한 제약으로 프로세스명이 비어 있으면 포트 리스닝 사실만 인정
  if (!owners || owners.size === 0) return true;
  if (!browserMeta?.processNames?.length) return true;
  const expected = new Set(browserMeta.processNames.map((n) => n.toLowerCase()));
  for (const proc of owners) {
    if (expected.has(proc.toLowerCase())) return true;
  }
  return false;
}

function readRemoteDebuggingFlag(userDataDir) {
  const localStatePath = path.join(userDataDir, 'Local State');
  if (!fs.existsSync(localStatePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(localStatePath, 'utf8'));
    const enabled = parsed?.devtools?.remote_debugging?.['user-enabled'];
    return typeof enabled === 'boolean' ? enabled : false;
  } catch {
    return null;
  }
}

export function parseDevToolsActivePort(userDataDir) {
  const portFile = path.join(userDataDir, 'DevToolsActivePort');
  if (!fs.existsSync(portFile)) return null;
  try {
    const stat = fs.statSync(portFile);
    const content = fs.readFileSync(portFile, 'utf8');
    const lines = content
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      return { valid: false, portFile, error: 'Invalid DevToolsActivePort format' };
    }
    const port = parseInt(lines[0], 10);
    const wsPath = lines[1];
    if (Number.isNaN(port) || port <= 0 || port > 65535 || !wsPath.startsWith('/')) {
      return { valid: false, portFile, error: `Invalid port or path: ${lines[0]}` };
    }
    return {
      valid: true,
      portFile,
      port,
      wsPath,
      wsEndpoint: `ws://127.0.0.1:${port}${wsPath}`,
      mtime: stat.mtime.toISOString(),
    };
  } catch (err) {
    return { valid: false, portFile, error: err.message };
  }
}

function getLatestProfileActivityMs(userDataDir) {
  const candidates = ['Default', 'Profile 1', 'Profile 2'];
  let latest = 0;
  for (const name of candidates) {
    const hist = path.join(userDataDir, name, 'History');
    try {
      const stat = fs.statSync(hist);
      if (stat.mtimeMs > latest) latest = stat.mtimeMs;
    } catch {
      // ignore missing profile
    }
  }
  return latest;
}

function inspectUserDataDir(meta, defaultBrowserId, listeningPortOwners) {
  const exists = fs.existsSync(meta.userDataDir);
  if (!exists) {
    return {
      id: meta.id,
      name: meta.name,
      inspectUrl: meta.inspectUrl,
      processNames: meta.processNames || [],
      userDataDir: meta.userDataDir,
      exists: false,
      isDefault: meta.id === defaultBrowserId,
      remoteDebuggingEnabled: null,
      activePort: null,
      portListening: false,
      portProbeAvailable: listeningPortOwners !== null,
      portOwners: [],
      lastActivityMs: 0,
    };
  }

  const remoteDebuggingEnabled = readRemoteDebuggingFlag(meta.userDataDir);
  const activePort = parseDevToolsActivePort(meta.userDataDir);
  const owners =
    activePort?.valid && listeningPortOwners?.has(activePort.port)
      ? [...listeningPortOwners.get(activePort.port)]
      : [];
  const portListening = Boolean(
    activePort?.valid && isPortOwnedByBrowser(meta, activePort.port, listeningPortOwners)
  );
  const lastActivityMs = getLatestProfileActivityMs(meta.userDataDir);

  return {
    id: meta.id,
    name: meta.name,
    inspectUrl: meta.inspectUrl,
    processNames: meta.processNames || [],
    userDataDir: meta.userDataDir,
    exists: true,
    isDefault: meta.id === defaultBrowserId,
    remoteDebuggingEnabled,
    activePort,
    portListening,
    portProbeAvailable: listeningPortOwners !== null,
    portOwners: owners,
    lastActivityMs,
  };
}

function findOrInspectUserDataDir(targetDir, inspected, listeningPortOwners, platform = process.platform) {
  const resolved = path.resolve(expandTilde(targetDir));
  const matched = inspected.find((b) => samePath(b.userDataDir, resolved, platform));
  if (matched) return matched;
  return inspectUserDataDir(
    {
      id: 'custom',
      name: 'Custom Chromium Browser',
      inspectUrl: 'chrome://inspect/#remote-debugging',
      processNames: [],
      userDataDir: resolved,
    },
    null,
    listeningPortOwners
  );
}

function selectTargetBrowser(opts, inspected, listeningPortOwners) {
  if (opts.userDataDir) {
    return findOrInspectUserDataDir(opts.userDataDir, inspected, listeningPortOwners);
  }

  if (opts.browser !== 'auto') {
    const explicit = inspected.find((b) => b.id === opts.browser);
    if (!explicit) throw new Error(`브라우저 정의를 찾을 수 없습니다: ${opts.browser}`);
    return explicit;
  }

  const installed = inspected.filter((b) => b.exists);
  if (installed.length === 0) return null;

  const defaultLive = installed.find((b) => b.isDefault && b.portListening);
  if (defaultLive) return defaultLive;

  const anyLive = installed.find((b) => b.portListening);
  if (anyLive) return anyLive;

  const defaultBrowser = installed.find((b) => b.isDefault);
  if (defaultBrowser) return defaultBrowser;

  return [...installed].sort((a, b) => b.lastActivityMs - a.lastActivityMs)[0];
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readJsonFileStrict(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  return JSON.parse(raw);
}

function getArgValue(args, names) {
  if (!Array.isArray(args)) return null;
  for (let i = 0; i < args.length; i++) {
    const token = String(args[i]);
    for (const name of names) {
      if (token.startsWith(`${name}=`)) {
        const val = token.slice(name.length + 1);
        return val || null;
      }
      if (token === name && args[i + 1] !== undefined) {
        return String(args[i + 1]) || null;
      }
    }
  }
  return null;
}

function resolveNpxCommand(platform = process.platform) {
  return platform === 'win32' ? 'npx.cmd' : 'npx';
}

export function inspectMcpConfig(configDir, inspected, listeningPortOwners, platform = process.platform) {
  const mcpConfigPath = path.join(configDir, 'mcp_config.json');
  const result = {
    mcpConfigPath,
    exists: fs.existsSync(mcpConfigPath),
    validJson: false,
    hasChromeDevtools: false,
    needsSetup: false,
    browserConfigPath: null,
    browserConfigExists: false,
    browserConfig: null,
    targetPortListening: false,
    targetPortProbeAvailable: listeningPortOwners !== null,
    targetPortOwners: [],
    targetActivePort: null,
    errors: [],
  };

  if (!result.exists) {
    result.needsSetup = true;
    result.errors.push(`mcp_config.json 이 없습니다: ${mcpConfigPath}`);
    return result;
  }

  let parsed;
  try {
    parsed = readJsonFileStrict(mcpConfigPath);
    if (!isPlainObject(parsed)) throw new Error('루트가 JSON 객체가 아닙니다.');
    result.validJson = true;
  } catch (err) {
    result.needsSetup = true;
    result.errors.push(`mcp_config.json 파싱 실패: ${err.message}`);
    return result;
  }

  const server = isPlainObject(parsed.mcpServers) ? parsed.mcpServers['chrome-devtools'] : null;
  if (!isPlainObject(server)) {
    result.needsSetup = true;
    result.errors.push('mcpServers["chrome-devtools"] 항목이 없습니다.');
    return result;
  }
  result.hasChromeDevtools = true;

  const args = Array.isArray(server.args) ? server.args.map(String) : [];
  const cfgArg = getArgValue(args, ['--config']);
  const inlineAutoConnect = args.includes('--autoConnect') || args.includes('--auto-connect');
  const inlineUserDataDir = getArgValue(args, ['--userDataDir', '--user-data-dir']);

  let resolvedAutoConnect = inlineAutoConnect;
  let resolvedUserDataDir = inlineUserDataDir;

  if (cfgArg) {
    result.browserConfigPath = path.resolve(expandTilde(cfgArg));
    result.browserConfigExists = fs.existsSync(result.browserConfigPath);
    if (!result.browserConfigExists) {
      result.needsSetup = true;
      result.errors.push(`--config 파일을 찾을 수 없습니다: ${result.browserConfigPath}`);
      return result;
    }
    try {
      const cfg = readJsonFileStrict(result.browserConfigPath);
      if (!isPlainObject(cfg)) {
        throw new Error('루트가 JSON 객체가 아닙니다.');
      }
      result.browserConfig = cfg;
    } catch (err) {
      result.needsSetup = true;
      result.errors.push(`브라우저 설정 JSON 파싱 실패: ${err.message}`);
      return result;
    }

    if (result.browserConfig.autoConnect === true) resolvedAutoConnect = true;
    if (!resolvedUserDataDir && typeof result.browserConfig.userDataDir === 'string') {
      resolvedUserDataDir = result.browserConfig.userDataDir;
    }
  }

  if (!resolvedAutoConnect) {
    result.needsSetup = true;
    result.errors.push('autoConnect: true (또는 --autoConnect) 가 설정되어 있지 않습니다.');
    return result;
  }

  const targetDir =
    resolvedUserDataDir || inspected.find((b) => b.id === 'chrome')?.userDataDir;

  if (!targetDir) {
    result.needsSetup = true;
    result.errors.push('대상 브라우저 userDataDir 를 확인할 수 없습니다.');
    return result;
  }

  const profileStatus = findOrInspectUserDataDir(targetDir, inspected, listeningPortOwners, platform);
  result.targetActivePort = profileStatus.activePort;
  result.targetPortOwners = profileStatus.portOwners;
  result.targetPortListening = profileStatus.portListening;

  if (!profileStatus.exists) {
    result.needsSetup = true;
    result.errors.push(`설정된 userDataDir 경로가 존재하지 않습니다: ${profileStatus.userDataDir}`);
  } else if (!profileStatus.activePort?.valid) {
    result.errors.push(
      `DevToolsActivePort 없음 — ${profileStatus.name} 실행 및 ${profileStatus.inspectUrl} 활성화 필요`
    );
  } else if (listeningPortOwners === null) {
    result.errors.push(
      `OS 소켓 테이블 조회에 실패해 포트 ${profileStatus.activePort.port} 리스닝 여부를 확인할 수 없습니다.`
    );
  } else if (!profileStatus.portListening) {
    const ownerNote =
      profileStatus.portOwners.length > 0
        ? ` (포트 ${profileStatus.activePort.port}은 현재 ${profileStatus.portOwners.join(', ')}가 사용 중)`
        : '';
    result.errors.push(
      `대상 브라우저가 포트 ${profileStatus.activePort.port}에서 리스닝 중이 아닙니다${ownerNote}.`
    );
  }

  return result;
}

export function formatApplyCommand(opts, target) {
  const parts = ['node', 'scripts/setup-browser-mcp.mjs'];
  const quote = (v) => (/[\s"]/.test(v) ? `"${v.replace(/"/g, '\\"')}"` : v);

  if (opts.userDataDir) {
    parts.push('--user-data-dir', quote(opts.userDataDir));
  } else {
    parts.push('--browser', target.id);
  }
  if (opts.explicitConfigDir) {
    parts.push('--config-dir', quote(opts.configDir));
  }
  if (opts.mcpVersion !== 'latest') {
    parts.push('--mcp-version', opts.mcpVersion);
  }
  if (!opts.backgroundNewPages) {
    parts.push('--no-background');
  }
  parts.push('--apply');
  return parts.join(' ');
}

function writeFileAtomically(filePath, content) {
  const dir = path.dirname(filePath);
  let mode = process.platform === 'win32' ? undefined : 0o600;
  let existingContent = null;

  if (fs.existsSync(filePath)) {
    existingContent = fs.readFileSync(filePath, 'utf8');
    if (process.platform !== 'win32') {
      mode = fs.statSync(filePath).mode & 0o777;
    }
  }

  if (existingContent === content) {
    return { changed: false, backupPath: null };
  }

  let backupPath = null;
  if (existingContent !== null) {
    const stamp = `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}`;
    backupPath = `${filePath}.bak.${stamp}`;
    fs.copyFileSync(filePath, backupPath);
    if (mode !== undefined) fs.chmodSync(backupPath, mode);
  }

  const tmpPath = path.join(dir, `.${path.basename(filePath)}.tmp.${process.pid}.${Date.now()}`);
  try {
    fs.writeFileSync(tmpPath, content, { encoding: 'utf8', ...(mode !== undefined ? { mode } : {}) });
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup failure
    }
    throw err;
  }

  return { changed: true, backupPath };
}

function runDoctor(opts, inspected, listeningPortOwners) {
  const nodeCheck = checkNodeVersion();
  const mcpStatus = inspectMcpConfig(opts.configDir, inspected, listeningPortOwners);
  const issues = [...mcpStatus.errors];
  if (!nodeCheck.ok) {
    issues.unshift(`Node.js v${nodeCheck.version} 미지원 (20.19+ / 22.12+ / 23+ 필요)`);
  }
  const ready = issues.length === 0;

  if (opts.json) {
    console.log(
      JSON.stringify(
        {
          ready,
          platform: process.platform,
          node: nodeCheck,
          issues,
          browsers: inspected,
          mcp: mcpStatus,
        },
        null,
        2
      )
    );
    return ready ? 0 : 1;
  }

  console.log('=== Price Hunter 브라우저 직결 진단 (--doctor) ===\n');
  console.log(
    `[Node.js] v${nodeCheck.version} ${nodeCheck.ok ? 'PASS' : 'FAIL (Node 20.19+ / 22.12+ / 23+ 필요)'}`
  );

  console.log('\n[감지된 Chromium 브라우저]');
  for (const b of inspected) {
    if (!b.exists) continue;
    const tags = [];
    if (b.isDefault) tags.push('기본 브라우저');
    if (b.remoteDebuggingEnabled === true) tags.push('원격디버깅 ON');
    else if (b.remoteDebuggingEnabled === false) tags.push('원격디버깅 OFF');
    if (!b.portProbeAvailable && b.activePort?.valid) {
      tags.push(`포트 ${b.activePort.port} (소켓 확인 불가)`);
    } else if (b.portListening) {
      const ownerStr = b.portOwners.length > 0 ? ` (${b.portOwners.join(', ')})` : '';
      tags.push(`포트 ${b.activePort.port} 리스닝 OK${ownerStr}`);
    } else if (b.activePort?.valid) {
      const conflictStr =
        b.portOwners.length > 0 ? `, 포트 점유: ${b.portOwners.join(', ')}` : '';
      tags.push(`포트 ${b.activePort.port} 미실행${conflictStr}`);
    } else {
      tags.push('DevToolsActivePort 없음');
    }

    console.log(`- ${b.name} (${b.id}): ${tags.join(' | ')}`);
    console.log(`  userDataDir: ${b.userDataDir}`);
    if (!b.portListening && b.remoteDebuggingEnabled !== true) {
      console.log(`  설정 주소:   ${b.inspectUrl}`);
    }
  }

  console.log('\n[Antigravity MCP 설정 상태]');
  console.log(`- mcp_config.json: ${mcpStatus.mcpConfigPath} (${mcpStatus.exists ? '존재' : '없음'})`);
  if (mcpStatus.browserConfigPath) {
    console.log(
      `- browser config:  ${mcpStatus.browserConfigPath} (${mcpStatus.browserConfigExists ? '존재' : '없음'})`
    );
  }
  if (mcpStatus.browserConfig) {
    console.log(
      `- resolved:        autoConnect=${Boolean(mcpStatus.browserConfig.autoConnect)}, backgroundNewPages=${Boolean(mcpStatus.browserConfig.backgroundNewPages)}`
    );
    if (mcpStatus.browserConfig.userDataDir) {
      console.log(`- target profile:  ${mcpStatus.browserConfig.userDataDir}`);
    }
  }
  if (mcpStatus.targetActivePort?.valid) {
    const ownerInfo =
      mcpStatus.targetPortOwners.length > 0 ? `, ${mcpStatus.targetPortOwners.join(', ')}` : '';
    const stateLabel = !mcpStatus.targetPortProbeAvailable
      ? '확인 불가'
      : mcpStatus.targetPortListening
        ? `리스닝 OK${ownerInfo}`
        : `미실행${ownerInfo}`;
    console.log(`- active port:     127.0.0.1:${mcpStatus.targetActivePort.port} (${stateLabel})`);
  }

  if (!ready) {
    console.log('\n[조치 필요]');
    for (const issue of issues) {
      console.log(`  ! ${issue}`);
    }
    if (mcpStatus.needsSetup) {
      console.log('\n→ MCP 설정을 자동 생성/갱신하려면: node scripts/setup-browser-mcp.mjs --apply');
    }
  } else {
    console.log('\n[결과] PASS — 주력 브라우저 직결 준비가 완료되었습니다.');
  }

  return ready ? 0 : 1;
}

function runSetup(opts, inspected, listeningPortOwners) {
  const nodeCheck = checkNodeVersion();
  if (!nodeCheck.ok) {
    console.warn(
      `[경고] 현재 Node.js v${nodeCheck.version} 은 chrome-devtools-mcp 권장 버전(20.19+ / 22.12+ / 23+) 미만입니다.`
    );
  }

  const target = selectTargetBrowser(opts, inspected, listeningPortOwners);
  if (!target) {
    console.error('[오류] 설치된 Chromium 브라우저(Edge/Chrome/Brave/Vivaldi/Whale)를 찾지 못했습니다.');
    console.error(
      '직접 경로를 지정하려면: node scripts/setup-browser-mcp.mjs --user-data-dir "<User Data 경로>" --apply'
    );
    return 1;
  }

  if (opts.mode === 'apply' && !target.exists && !opts.force) {
    console.error(`[오류] 대상 프로필 디렉터리가 존재하지 않습니다: ${target.userDataDir}`);
    console.error('브라우저를 1회 실행하거나 경로를 확인하세요 (강제 반영 시 --force 사용).');
    return 1;
  }

  const mcpConfigPath = path.join(opts.configDir, 'mcp_config.json');
  let existingMcp = { mcpServers: {} };
  if (fs.existsSync(mcpConfigPath)) {
    try {
      const parsed = readJsonFileStrict(mcpConfigPath);
      if (!isPlainObject(parsed)) {
        throw new Error('루트가 JSON 객체가 아닙니다.');
      }
      if (parsed.mcpServers !== undefined && !isPlainObject(parsed.mcpServers)) {
        throw new Error('mcpServers 필드가 JSON 객체가 아닙니다.');
      }
      existingMcp = { ...parsed, mcpServers: { ...(parsed.mcpServers || {}) } };
    } catch (err) {
      console.error(`[오류] 기존 ${mcpConfigPath} 파싱에 실패해 안전을 위해 중단합니다: ${err.message}`);
      return 1;
    }
  }

  const existingServer = isPlainObject(existingMcp.mcpServers['chrome-devtools'])
    ? existingMcp.mcpServers['chrome-devtools']
    : {};
  const existingCfgArg = getArgValue(existingServer.args, ['--config']);
  const candidateCfgPath = existingCfgArg ? path.resolve(expandTilde(existingCfgArg)) : null;

  const canReuseExistingCfg =
    candidateCfgPath &&
    samePath(path.dirname(candidateCfgPath), opts.configDir) &&
    !samePath(candidateCfgPath, mcpConfigPath) &&
    !(fs.existsSync(candidateCfgPath) && fs.statSync(candidateCfgPath).isDirectory());

  const browserConfigPath = canReuseExistingCfg
    ? candidateCfgPath
    : path.join(opts.configDir, 'chrome-devtools-browser.json');

  const browserConfig = {
    autoConnect: true,
    userDataDir: target.userDataDir,
    backgroundNewPages: opts.backgroundNewPages,
  };

  const nextMcp = {
    ...existingMcp,
    mcpServers: {
      ...existingMcp.mcpServers,
      'chrome-devtools': {
        ...existingServer,
        command: resolveNpxCommand(),
        args: [
          '-y',
          `chrome-devtools-mcp@${opts.mcpVersion}`,
          `--config=${browserConfigPath}`,
          '--no-usage-statistics',
        ],
      },
    },
  };

  console.log(`=== Price Hunter 브라우저 직결 셋업 (${opts.mode === 'apply' ? 'APPLY' : 'DRY-RUN'}) ===\n`);
  console.log(`- 선택된 브라우저: ${target.name} (${target.id})${target.isDefault ? ' [OS 기본]' : ''}`);
  console.log(`- userDataDir:     ${target.userDataDir}${target.exists ? '' : ' (경고: 경로 미확인)'}`);
  console.log(
    `- 원격 디버깅:     ${target.portListening || target.remoteDebuggingEnabled === true ? 'ON' : `OFF 또는 미확인 → ${target.inspectUrl}`}`
  );
  console.log(
    `- 활성 포트:       ${!target.portProbeAvailable ? '소켓 확인 불가' : target.portListening ? `127.0.0.1:${target.activePort.port} (리스닝 OK)` : '미실행 (브라우저 실행 후 연결 가능)'}`
  );
  console.log(`\n[브라우저 설정 파일] ${browserConfigPath}`);
  console.log(JSON.stringify(browserConfig, null, 2));
  console.log(`\n[MCP 항목] ${mcpConfigPath} -> mcpServers["chrome-devtools"]`);
  console.log(JSON.stringify(nextMcp.mcpServers['chrome-devtools'], null, 2));

  if (opts.mode !== 'apply') {
    console.log('\n※ 현재는 미리보기(--dry-run)입니다. 실제로 반영하려면 아래 명령을 실행하세요:');
    console.log(`   ${formatApplyCommand(opts, target)}`);
    return 0;
  }

  try {
    fs.mkdirSync(opts.configDir, { recursive: true });
    const browserWrite = writeFileAtomically(
      browserConfigPath,
      `${JSON.stringify(browserConfig, null, 2)}\n`
    );
    const mcpWrite = writeFileAtomically(
      mcpConfigPath,
      `${JSON.stringify(nextMcp, null, 2)}\n`
    );

    console.log('\n[반영 완료]');
    if (!browserWrite.changed && !mcpWrite.changed) {
      console.log('- 기존 설정과 동일해 파일을 변경하지 않았습니다.');
    } else {
      if (browserWrite.backupPath) console.log(`- 브라우저 설정 백업: ${browserWrite.backupPath}`);
      if (mcpWrite.backupPath) console.log(`- MCP 설정 백업:      ${mcpWrite.backupPath}`);
    }
  } catch (err) {
    console.error(`[오류] 설정 파일 저장 실패: ${err.message}`);
    return 1;
  }

  console.log('\n[다음 단계]');
  if (!target.portListening && target.remoteDebuggingEnabled !== true) {
    console.log(`1. ${target.name} 에서 ${target.inspectUrl} 를 열고 원격 디버깅 허용을 켜세요.`);
  } else {
    console.log(`1. ${target.name} 원격 디버깅이 이미 활성화되어 있습니다.`);
  }
  console.log('2. Antigravity에서 chrome-devtools MCP를 재로드(또는 앱 재시작)하세요.');
  console.log('3. 첫 브라우저 도구 호출 시 브라우저에 뜨는 "원격 디버깅 허용" 팝업을 1회 승인하세요.');
  return 0;
}

export function main(argv = process.argv.slice(2)) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (err) {
    console.error(`[인자 오류] ${err.message}`);
    return 1;
  }

  if (opts.help) {
    printHelp();
    return 0;
  }

  const defs = getBrowserDefinitions();
  const defaultBrowserId = detectDefaultBrowserId(defs);
  const listeningPortOwners = getListeningPortOwners();
  const inspected = defs.map((d) =>
    inspectUserDataDir(d, defaultBrowserId, listeningPortOwners)
  );

  return opts.mode === 'doctor'
    ? runDoctor(opts, inspected, listeningPortOwners)
    : runSetup(opts, inspected, listeningPortOwners);
}

let isDirectExecution = false;
if (process.argv[1]) {
  try {
    isDirectExecution =
      fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    isDirectExecution =
      path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
  }
}

if (isDirectExecution) {
  process.exit(main());
}
