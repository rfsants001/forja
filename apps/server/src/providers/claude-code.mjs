import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdtemp, realpath, rm, stat } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { ApiError } from '../storage.mjs';

// Claude Code by subscription: the owner signs in to the official, unmodified `claude` binary
// through Anthropic's own flow (`pnpm self-host:claude-login`). Forja never reads, stores or
// forwards the credentials; it only runs the CLI with a dedicated CLAUDE_CONFIG_DIR.
const destination = 'Anthropic · Claude (Claude Code)';
const defaultModels = ['sonnet', 'haiku', 'opus'];
const maxOutput = 1024 * 1024;
const windowsKeys = [
  'Path', 'SystemRoot', 'windir', 'ComSpec', 'ProgramData', 'ProgramFiles', 'ProgramFiles(x86)',
  'TEMP', 'TMP', 'APPDATA', 'LOCALAPPDATA', 'USERPROFILE', 'NUMBER_OF_PROCESSORS', 'PATHEXT',
];
const passthrough = ['PATH', 'HOME', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'TMPDIR', 'XDG_RUNTIME_DIR',
  'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'http_proxy', 'https_proxy', 'no_proxy', 'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE'];

export const defaultClaudeHome = () => join(homedir(), '.local', 'share', 'forja-claude');

async function executable(path) {
  try {
    const actual = await realpath(path);
    if ((await stat(actual)).isFile()) {
      await access(actual, constants.X_OK);
      return actual;
    }
  } catch { /* Continue the lookup. */ }
}

export async function locateClaude(binary, platform = process.platform, env = process.env) {
  if (binary) return executable(resolve(binary));
  const windows = platform === 'win32';
  const names = windows ? ['claude.exe', 'claude.cmd'] : ['claude'];
  const path = (env.PATH ?? env.Path ?? '').split(windows ? ';' : ':').map((item) => item.trim().replace(/^"|"$/g, ''));
  path.push(join(homedir(), '.local', 'bin'), join(homedir(), '.claude', 'local'));
  if (windows && env.APPDATA) path.push(join(env.APPDATA, 'npm'));
  for (const dir of new Set(path.filter(isAbsolute))) {
    for (const name of names) {
      const found = await executable(join(dir, name));
      if (found) return found;
    }
  }
}

/**
 * Child environment with only what the CLI needs. API keys and tokens are dropped so a run can
 * only use the subscription sign-in stored in the dedicated profile, never API billing.
 */
export function claudeEnvironment(home, env = process.env, platform = process.platform) {
  const child = { CLAUDE_CONFIG_DIR: home, NO_COLOR: '1', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' };
  for (const key of platform === 'win32' ? windowsKeys : passthrough) {
    const value = env[key] ?? env[key.toUpperCase()];
    if (value) child[key] = value;
  }
  return child;
}

export async function cliRun({ binary, argv, env, timeout, signal, input }) {
  const cwd = await mkdtemp(join(tmpdir(), 'forja-claude-'));
  try {
    const child = spawn(binary, argv, { cwd, env, timeout, signal, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    const result = new Promise((done, fail) => {
      let stdout = '';
      let stderr = '';
      const collect = (target) => (chunk) => {
        if (stdout.length + stderr.length > maxOutput) { child.kill(); return; }
        if (target === 'out') stdout += chunk; else stderr += chunk;
      };
      child.stdout.on('data', collect('out'));
      child.stderr.on('data', collect('err'));
      child.on('error', fail);
      child.on('close', (code) => code === 0 ? done(stdout)
        : fail(Object.assign(new Error('claude exited with ' + code), { code, stdout, stderr })));
    });
    child.stdin?.on('error', () => {});
    child.stdin?.end(input ?? '');
    return await result;
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}

export function claudeCodeProvider({
  binary, home = defaultClaudeHome(), model, run = cliRun, platform = process.platform, env = process.env,
} = {}) {
  const models = model ? [model] : defaultModels;

  async function runtime() {
    if (!['linux', 'darwin', 'win32'].includes(platform)) throw new ApiError(503, 'PROVIDER_UNAVAILABLE');
    const installed = await locateClaude(binary, platform, env);
    if (!installed) throw new ApiError(503, 'CLAUDE_CLI_MISSING');
    const directory = await realpath(home).catch(() => undefined);
    const userHome = await realpath(homedir()).catch(() => homedir());
    // The personal ~/.claude profile carries hooks, plugins and MCP servers; only a dedicated one is used.
    if (!directory || directory === dirname(directory) || directory === userHome || directory === join(userHome, '.claude')) {
      throw new ApiError(503, 'CLAUDE_LOGIN_REQUIRED');
    }
    const folder = await stat(directory);
    if (!folder.isDirectory() || (platform !== 'win32' && ((folder.mode & 0o077) !== 0 || folder.uid !== process.getuid()))) {
      throw new ApiError(503, 'CLAUDE_LOGIN_REQUIRED');
    }
    return { binary: installed, env: claudeEnvironment(directory, env, platform) };
  }

  async function listModels(signal) {
    try {
      const config = await runtime();
      const output = await run({ ...config, argv: ['auth', 'status', '--json'], timeout: 10_000, signal });
      let status;
      try { status = JSON.parse(output); } catch { throw new ApiError(503, 'CLAUDE_LOGIN_REQUIRED'); }
      // Only a Claude subscription sign-in is accepted here; API billing has its own provider.
      if (status?.loggedIn !== true || status.authMethod !== 'claude.ai') throw new ApiError(503, 'CLAUDE_LOGIN_REQUIRED');
      return { destination, models, available: true };
    } catch (error) {
      const reason = error instanceof ApiError ? error.code : error?.code === 1 ? 'CLAUDE_LOGIN_REQUIRED' : 'PROVIDER_UNAVAILABLE';
      return { destination, models: [], available: false, reason };
    }
  }

  async function generate(selected, system, input, schema, signal) {
    assert(models.includes(selected));
    const config = await runtime();
    const argv = [
      '-p', '--output-format', 'json', '--json-schema', JSON.stringify(schema),
      '--system-prompt', system, '--tools', '', '--strict-mcp-config', '--disable-slash-commands',
      '--no-session-persistence', '--setting-sources', '', '--model', selected,
    ];
    let output;
    try {
      output = await run({ ...config, argv, timeout: 150_000, signal, input: 'Dados (JSON):\n' + JSON.stringify(input) });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (/rate.?limit|usage limit|limit reached/i.test(String(error?.stdout ?? '') + String(error?.stderr ?? ''))) {
        throw new ApiError(429, 'CLAUDE_USAGE_LIMIT');
      }
      throw new ApiError(503, 'PROVIDER_UNAVAILABLE');
    }
    let envelope;
    try { envelope = JSON.parse(output); } catch { throw new ApiError(502, 'INVALID_PROVIDER_RESPONSE'); }
    if (envelope?.is_error) {
      if (envelope.api_error_status === 429 || /limit/i.test(String(envelope.result ?? ''))) throw new ApiError(429, 'CLAUDE_USAGE_LIMIT');
      throw new ApiError(502, 'INVALID_PROVIDER_RESPONSE');
    }
    if (envelope?.structured_output && typeof envelope.structured_output === 'object') return envelope.structured_output;
    try { return JSON.parse(envelope?.result); } catch { throw new ApiError(502, 'INVALID_PROVIDER_RESPONSE'); }
  }

  return { id: 'claude-code', listModels, generate };
}

function assert(condition) {
  if (!condition) throw new ApiError(422, 'MODEL_UNAVAILABLE');
}
