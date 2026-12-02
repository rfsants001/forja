import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { locateCodex } from '../src/providers/codex-cli.mjs';
import { compatibleProvider } from '../src/providers/compatible.mjs';
import { sandboxRun } from '../src/providers/sandbox-run.mjs';

test('resolve the Windows native Codex bundled with the npm shim', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'forja win path '));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const shim = join(directory, 'codex.cmd');
  const binary = join(directory, 'node_modules', '@openai', 'codex', 'vendor', 'x86_64-pc-windows-msvc', 'bin', 'codex.exe');
  await mkdir(dirname(binary), { recursive: true });
  await writeFile(shim, '@echo off');
  await writeFile(binary, 'test fixture', { mode: 0o700 });
  assert.equal(await locateCodex(undefined, 'win32', 'x64', { Path: directory }), await realpath(binary));
  assert.equal(await locateCodex(shim, 'win32', 'x64', {}), await realpath(binary));
});

test('native runner keeps host secrets out and resolves response files with spaces', async (t) => {
  const home = await mkdtemp(join(tmpdir(), 'forja native home '));
  t.after(() => rm(home, { recursive: true, force: true }));
  const result = await sandboxRun({
    platform: process.platform === 'win32' ? 'win32' : 'darwin',
    binary: process.execPath, home, timeout: 5_000, schema: { type: 'object' },
    env: { ...process.env, OPENAI_API_KEY: 'fixture-must-not-be-inherited', HTTPS_PROXY: 'http://proxy.invalid' },
    argv: ['-e', `const assert = require('node:assert/strict');
      const { readFileSync, writeFileSync } = require('node:fs');
      assert.equal(process.env.OPENAI_API_KEY, undefined);
      assert.equal(process.env.HTTPS_PROXY, 'http://proxy.invalid');
      assert(process.env.NO_PROXY.includes('127.0.0.1'));
      assert(process.env.CODEX_HOME.includes('forja native home '));
      const [schemaFlag, schema, responseFlag, response] = process.argv.slice(1);
      assert.equal(schemaFlag, '--output-schema');
      assert.equal(responseFlag, '--output-last-message');
      assert.equal(JSON.parse(readFileSync(schema)).type, 'object');
      writeFileSync(response, '{"ok":true}');`, '--', '--output-schema', 'schema.json', '--output-last-message', 'response.json'],
  });
  assert.deepEqual(JSON.parse(result), { ok: true });
});

test('compatible API keeps the URL prefix and sends the API key to its own host', async (t) => {
  let received;
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    received = [request.url, request.headers.authorization, JSON.parse(body)];
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ choices: [{ message: { content: '{"summary":"OK","suggestions":[]}' } }] }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const api = compatibleProvider({ endpoint: 'http://127.0.0.1:' + server.address().port + '/provider/v1', model: 'test', key: 'example' });
  assert.deepEqual((await api.listModels()).models, ['test']);
  assert.deepEqual(await api.generate('test', 'Review', { workouts: 2 }, { type: 'object' }), { summary: 'OK', suggestions: [] });
  assert.deepEqual(received.slice(0, 2), ['/provider/v1/chat/completions', 'Bearer example']);
  assert.equal(JSON.parse(received[2].messages[1].content).workouts, 2);
  assert.equal((await compatibleProvider({ endpoint: 'http://example.com/v1', model: 'test' }).listModels()).available, false);
});

test('claude-code runs the official CLI with a dedicated profile, no tools and no API keys', async (t) => {
  const { claudeCodeProvider } = await import('../src/providers/claude-code.mjs');
  const root = await mkdtemp(join(tmpdir(), 'forja-claude-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const home = join(root, 'profile');
  await mkdir(home, { mode: 0o700 });
  const binary = join(root, 'claude');
  await writeFile(binary, '#!/bin/sh\n', { mode: 0o755 });
  const calls = [];
  const provider = claudeCodeProvider({ binary, home, platform: 'linux',
    env: { PATH: '/usr/bin', HOME: root, ANTHROPIC_API_KEY: 'sk-secret', CLAUDE_CODE_OAUTH_TOKEN: 'oauth-secret' },
    async run(call) {
      calls.push(call);
      if (call.argv[0] === 'auth') return JSON.stringify({ loggedIn: true, authMethod: 'claude.ai' });
      return JSON.stringify({ type: 'result', is_error: false, result: '{"ok":1}', structured_output: { ok: 2 } });
    } });
  const models = await provider.listModels();
  assert.equal(models.available, true);
  assert.deepEqual(models.models, ['sonnet', 'haiku', 'opus']);
  assert.deepEqual(await provider.generate('sonnet', 'system', { a: 1 }, { type: 'object' }), { ok: 2 });
  const generation = calls.at(-1);
  assert.equal(generation.env.CLAUDE_CONFIG_DIR, await realpath(home));
  assert.equal(generation.env.ANTHROPIC_API_KEY, undefined);
  assert.equal(generation.env.CLAUDE_CODE_OAUTH_TOKEN, undefined);
  for (const flag of ['-p', '--json-schema', '--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence']) {
    assert(generation.argv.includes(flag), flag);
  }
  assert.equal(generation.argv[generation.argv.indexOf('--tools') + 1], '');
  assert.equal(generation.argv[generation.argv.indexOf('--setting-sources') + 1], '');
  assert.match(generation.input, /"a":1/);
  await assert.rejects(provider.generate('gpt-4', 's', {}, {}), { code: 'MODEL_UNAVAILABLE' });
});

test('claude-code rejects API-key sign-in, the personal profile and usage limits', async (t) => {
  const { claudeCodeProvider } = await import('../src/providers/claude-code.mjs');
  const root = await mkdtemp(join(tmpdir(), 'forja-claude-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const home = join(root, 'profile');
  await mkdir(home, { mode: 0o700 });
  const binary = join(root, 'claude');
  await writeFile(binary, '#!/bin/sh\n', { mode: 0o755 });
  const console = claudeCodeProvider({ binary, home, platform: 'linux', env: {},
    async run() { return JSON.stringify({ loggedIn: true, authMethod: 'console' }); } });
  assert.equal((await console.listModels()).reason, 'CLAUDE_LOGIN_REQUIRED');
  const open = join(root, 'open');
  await mkdir(open, { mode: 0o755 });
  const shared = claudeCodeProvider({ binary, home: open, platform: 'linux', env: {},
    async run() { return JSON.stringify({ loggedIn: true, authMethod: 'claude.ai' }); } });
  assert.equal((await shared.listModels()).reason, 'CLAUDE_LOGIN_REQUIRED');
  const missing = claudeCodeProvider({ binary: join(root, 'nope'), home, platform: 'linux', env: {} });
  assert.equal((await missing.listModels()).reason, 'CLAUDE_CLI_MISSING');
  const limited = claudeCodeProvider({ binary, home, platform: 'linux', env: {},
    async run() { return JSON.stringify({ is_error: true, api_error_status: 429, result: 'Usage limit reached' }); } });
  await assert.rejects(limited.generate('sonnet', 's', {}, {}), { code: 'CLAUDE_USAGE_LIMIT' });
});
