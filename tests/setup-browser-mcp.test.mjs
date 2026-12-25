import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  expandTilde,
  formatApplyCommand,
  getBrowserDefinitions,
  inspectMcpConfig,
  isPortOwnedByBrowser,
  parseArgs,
  parseLinuxSs,
  parseMacLaunchServicesJson,
  parseMacLsof,
  parseWindowsNetstat,
} from '../scripts/setup-browser-mcp.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SCRIPT_PATH = path.join(REPO_ROOT, 'scripts', 'setup-browser-mcp.mjs');

function runCli(args, envOverrides = {}) {
  try {
    const stdout = execFileSync(process.execPath, [SCRIPT_PATH, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...envOverrides },
    });
    return { code: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      code: err.status ?? 1,
      stdout: err.stdout?.toString() ?? '',
      stderr: err.stderr?.toString() ?? '',
    };
  }
}

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'price-hunter-test-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('CLI rejects unknown flags, conflicting modes, swallowed flags, and invalid versions', () => {
  assert.notEqual(runCli(['--bogus-option']).code, 0);
  assert.notEqual(runCli(['--browser', 'firefox']).code, 0);
  assert.notEqual(runCli(['--doctor', '--apply']).code, 0);
  assert.notEqual(runCli(['--apply', '--dry-run']).code, 0);
  assert.notEqual(runCli(['--user-data-dir', '--apply']).code, 0);
  assert.notEqual(runCli(['--mcp-version', '1.0;rm -rf /']).code, 0);
  assert.equal(runCli(['--help']).code, 0);
  assert.equal(parseArgs(['--browser', 'AUTO']).browser, 'auto');
});

test('expandTilde expands leading ~ paths reliably on all OSes', () => {
  const home = path.resolve('/fake/home');
  assert.equal(expandTilde('~/.gemini/config', home), path.join(home, '.gemini/config'));
  assert.equal(expandTilde('~\\.gemini\\config', home), path.join(home, '.gemini\\config'));
  assert.equal(expandTilde('~', home), home);
});

test('--dry-run prints exact copy-pasteable --apply command preserving custom flags', () => {
  withTempDir((tmp) => {
    const fakeProfile = path.join(tmp, 'My Browser', 'User Data');
    fs.mkdirSync(fakeProfile, { recursive: true });

    const res = runCli([
      '--user-data-dir',
      fakeProfile,
      '--config-dir',
      tmp,
      '--mcp-version',
      '1.15.0',
      '--no-background',
    ]);
    assert.equal(res.code, 0, res.stderr);
    assert.equal(fs.existsSync(path.join(tmp, 'mcp_config.json')), false);
    assert.ok(res.stdout.includes(`--user-data-dir "${fakeProfile}"`));
    assert.ok(res.stdout.includes('--mcp-version 1.15.0'));
    assert.ok(res.stdout.includes('--no-background'));
    assert.ok(res.stdout.includes('--apply'));

    const cmd = formatApplyCommand(
      parseArgs(['--user-data-dir', fakeProfile, '--config-dir', tmp, '--no-background']),
      { id: 'custom' }
    );
    assert.ok(cmd.includes('--user-data-dir'));
    assert.ok(!cmd.includes('--browser auto'));
  });
});

test('--apply refuses missing userDataDir without --force and succeeds with existing profile', () => {
  withTempDir((tmp) => {
    const missing = path.join(tmp, 'DoesNotExist');
    const failRes = runCli(['--user-data-dir', missing, '--config-dir', tmp, '--apply']);
    assert.notEqual(failRes.code, 0);
    assert.equal(fs.existsSync(path.join(tmp, 'mcp_config.json')), false);

    fs.mkdirSync(missing, { recursive: true });
    const okRes = runCli(['--user-data-dir', missing, '--config-dir', tmp, '--apply']);
    assert.equal(okRes.code, 0, okRes.stderr);

    const browserCfg = JSON.parse(
      fs.readFileSync(path.join(tmp, 'chrome-devtools-browser.json'), 'utf8')
    );
    assert.deepEqual(browserCfg, {
      autoConnect: true,
      userDataDir: missing,
      backgroundNewPages: true,
    });
  });
});

test('--apply preserves sibling MCP servers, extra server keys (env), reuses --config, and is idempotent', () => {
  withTempDir((tmp) => {
    const fakeProfile = path.join(tmp, 'EdgeData');
    fs.mkdirSync(fakeProfile, { recursive: true });

    const existingBrowserCfg = path.join(tmp, 'chrome-devtools-chrome.json');
    fs.writeFileSync(existingBrowserCfg, '{"channel":"stable"}\n', 'utf8');
    fs.writeFileSync(
      path.join(tmp, 'mcp_config.json'),
      JSON.stringify({
        mcpServers: {
          sibling: { url: 'https://example.com/mcp' },
          'chrome-devtools': {
            command: 'npx',
            env: { HTTP_PROXY: 'http://127.0.0.1:8888' },
            args: ['-y', 'chrome-devtools-mcp@1.0.0', `--config=${existingBrowserCfg}`],
          },
        },
      }),
      'utf8'
    );

    const first = runCli(['--user-data-dir', fakeProfile, '--config-dir', tmp, '--apply']);
    assert.equal(first.code, 0, first.stderr);

    const mcp = JSON.parse(fs.readFileSync(path.join(tmp, 'mcp_config.json'), 'utf8'));
    assert.equal(mcp.mcpServers.sibling.url, 'https://example.com/mcp');
    assert.deepEqual(mcp.mcpServers['chrome-devtools'].env, {
      HTTP_PROXY: 'http://127.0.0.1:8888',
    });
    assert.ok(mcp.mcpServers['chrome-devtools'].args.includes(`--config=${existingBrowserCfg}`));

    const backupsAfterFirst = fs.readdirSync(tmp).filter((f) => f.includes('.bak.'));
    assert.equal(backupsAfterFirst.length, 2);

    // Re-running identical --apply should NOT create extra backups
    const second = runCli(['--user-data-dir', fakeProfile, '--config-dir', tmp, '--apply']);
    assert.equal(second.code, 0, second.stderr);
    const backupsAfterSecond = fs.readdirSync(tmp).filter((f) => f.includes('.bak.'));
    assert.equal(backupsAfterSecond.length, 2);
  });
});

test('--apply refuses malformed JSON, array mcpServers, and self-overwriting --config=mcp_config.json', () => {
  withTempDir((tmp) => {
    const mcpPath = path.join(tmp, 'mcp_config.json');
    const badJson = '{ malformed json';
    fs.writeFileSync(mcpPath, badJson, 'utf8');
    assert.notEqual(runCli(['--user-data-dir', tmp, '--config-dir', tmp, '--apply']).code, 0);
    assert.equal(fs.readFileSync(mcpPath, 'utf8'), badJson);

    fs.writeFileSync(mcpPath, JSON.stringify({ mcpServers: [] }), 'utf8');
    assert.notEqual(runCli(['--user-data-dir', tmp, '--config-dir', tmp, '--apply']).code, 0);

    // If existing --config points to mcp_config.json itself, must write separate chrome-devtools-browser.json
    fs.writeFileSync(
      mcpPath,
      JSON.stringify({
        mcpServers: {
          'chrome-devtools': { command: 'npx', args: [`--config=${mcpPath}`] },
        },
      }),
      'utf8'
    );
    const safeRes = runCli(['--user-data-dir', tmp, '--config-dir', tmp, '--apply']);
    assert.equal(safeRes.code, 0, safeRes.stderr);
    const updatedMcp = JSON.parse(fs.readFileSync(mcpPath, 'utf8'));
    assert.ok(updatedMcp.mcpServers['chrome-devtools']);
    assert.equal(fs.existsSync(path.join(tmp, 'chrome-devtools-browser.json')), true);
  });
});

test('inspectMcpConfig catches inline --autoConnect without running browser, JSON null, and unavailable port probe', () => {
  withTempDir((tmp) => {
    const profileDir = path.join(tmp, 'ChromeProfile');
    fs.mkdirSync(profileDir, { recursive: true });
    fs.writeFileSync(path.join(profileDir, 'DevToolsActivePort'), '9222\n/devtools/browser/abc\n');

    const fakeInspected = [
      {
        id: 'chrome',
        name: 'Google Chrome',
        inspectUrl: 'chrome://inspect/#remote-debugging',
        processNames: ['chrome.exe'],
        userDataDir: profileDir,
        exists: true,
        activePort: { valid: true, port: 9222, wsPath: '/devtools/browser/abc' },
        portListening: false,
        portOwners: ['msedge.exe'],
      },
    ];

    // 1) Inline --autoConnect with Edge owning port 9222 -> MUST FAIL (no false PASS!)
    fs.writeFileSync(
      path.join(tmp, 'mcp_config.json'),
      JSON.stringify({
        mcpServers: {
          'chrome-devtools': {
            command: 'npx',
            args: ['-y', 'chrome-devtools-mcp@latest', '--autoConnect', `--user-data-dir=${profileDir}`],
          },
        },
      })
    );
    const inlineFail = inspectMcpConfig(
      tmp,
      fakeInspected,
      new Map([[9222, new Set(['msedge.exe'])]]),
      'win32'
    );
    assert.ok(inlineFail.errors.length > 0, 'Inline --autoConnect must fail when browser is not listening');

    // 2) Inline --autoConnect when Chrome actually owns 9222 -> PASS
    const inlinePass = inspectMcpConfig(
      tmp,
      [
        {
          ...fakeInspected[0],
          portListening: true,
          portOwners: ['chrome.exe'],
        },
      ],
      new Map([[9222, new Set(['chrome.exe'])]]),
      'win32'
    );
    assert.equal(inlinePass.errors.length, 0);

    // 3) Socket probe unavailable (null) -> must NOT falsely pass
    const probeNull = inspectMcpConfig(tmp, fakeInspected, null, 'win32');
    assert.ok(probeNull.errors.length > 0);

    // 4) Browser config containing JSON null -> must return error, not throw TypeError
    const nullCfgPath = path.join(tmp, 'null.json');
    fs.writeFileSync(nullCfgPath, 'null\n');
    fs.writeFileSync(
      path.join(tmp, 'mcp_config.json'),
      JSON.stringify({
        mcpServers: {
          'chrome-devtools': { command: 'npx', args: [`--config=${nullCfgPath}`] },
        },
      })
    );
    const nullRes = inspectMcpConfig(tmp, fakeInspected, new Map(), 'win32');
    assert.ok(nullRes.errors.length > 0);
  });
});

test('Real browser definitions reject stale-port collisions and unrelated Microsoft/Google processes', () => {
  const winDefs = getBrowserDefinitions('win32');
  const edge = winDefs.find((d) => d.id === 'edge');
  const chrome = winDefs.find((d) => d.id === 'chrome');

  const edgeOwns9222 = new Map([[9222, new Set(['msedge.exe'])]]);
  assert.equal(isPortOwnedByBrowser(edge, 9222, edgeOwns9222), true);
  assert.equal(isPortOwnedByBrowser(chrome, 9222, edgeOwns9222), false);

  const unrelatedProcs = new Map([
    [9222, new Set(['microsoftedgeupdate.exe', 'googledrivefs.exe'])],
  ]);
  assert.equal(isPortOwnedByBrowser(edge, 9222, unrelatedProcs), false);
  assert.equal(isPortOwnedByBrowser(chrome, 9222, unrelatedProcs), false);
});

test('Cross-platform OS parsers handle Windows IPv6/non-English netstat, macOS plutil/lsof, and Linux ss', () => {
  // Windows netstat (German locale + IPv4 + IPv6)
  const netstatFixture = [
    '  TCP    127.0.0.1:9222         0.0.0.0:0              ABHÖREN         20740',
    '  TCP    [::1]:9223             [::]:0                 LISTENING       31000',
    '  TCP    127.0.0.1:9222         127.0.0.1:54321        HERGESTELLT     20740',
  ].join('\r\n');
  const pidMap = new Map([
    [20740, 'msedge.exe'],
    [31000, 'chrome.exe'],
  ]);
  const winOwners = parseWindowsNetstat(netstatFixture, pidMap);
  assert.deepEqual([...winOwners.get(9222)], ['msedge.exe']);
  assert.deepEqual([...winOwners.get(9223)], ['chrome.exe']);

  // macOS LaunchServices JSON (keys in any order)
  const macDefs = getBrowserDefinitions('darwin');
  const plistJson = JSON.stringify({
    LSHandlers: [
      { LSHandlerRoleAll: 'com.microsoft.edgemac', LSHandlerURLScheme: 'https' },
    ],
  });
  assert.equal(parseMacLaunchServicesJson(plistJson, macDefs), 'edge');

  // macOS lsof +c 0 escaped spaces
  const lsofFixture =
    'Microsoft\\x20Edge 1234 user 42u IPv4 0x1 0t0 TCP 127.0.0.1:9222 (LISTEN)\n';
  const macOwners = parseMacLsof(lsofFixture);
  assert.equal(
    isPortOwnedByBrowser(
      macDefs.find((d) => d.id === 'edge'),
      9222,
      macOwners
    ),
    true
  );

  // Linux ss scoped IPv4/IPv6 + unbracketed :::
  const ssFixture = [
    'State  Recv-Q Send-Q Local Address:Port Peer Address:Port Process',
    'LISTEN 0 128 127.0.0.1%lo:9222 0.0.0.0:* users:(("msedge",pid=111,fd=9))',
    'LISTEN 0 128 [::1%lo]:9223 [::]:* users:(("chrome",pid=222,fd=9))',
    'LISTEN 0 128 :::9224 :::* users:(("brave",pid=333,fd=9))',
  ].join('\n');
  const linuxOwners = parseLinuxSs(ssFixture);
  assert.deepEqual([...linuxOwners.get(9222)], ['msedge']);
  assert.deepEqual([...linuxOwners.get(9223)], ['chrome']);
  assert.deepEqual([...linuxOwners.get(9224)], ['brave']);
});
