import { spawn } from 'node:child_process';
import { chmod, mkdir } from 'node:fs/promises';
import { createCoach } from './coach.mjs';
import { claudeCodeProvider, claudeEnvironment, defaultClaudeHome, locateClaude } from './providers/claude-code.mjs';

// Opens Anthropic's own sign-in for the official Claude Code CLI in a dedicated profile.
// Forja never sees the credentials: they stay inside CLAUDE_CONFIG_DIR, managed by the CLI.
const home = process.env.FORJA_CLAUDE_HOME || defaultClaudeHome();
const probeOnly = process.argv.includes('--probe');
const binary = await locateClaude(process.env.FORJA_CLAUDE_BINARY);
if (!binary) {
  console.error('Claude Code CLI não encontrado. Instale: https://code.claude.com/docs/en/setup');
  process.exit(1);
}
await mkdir(home, { recursive: true, mode: 0o700 });
if (process.platform !== 'win32') await chmod(home, 0o700);

if (!probeOnly) {
  console.log('Perfil dedicado do Forja: ' + home);
  const child = spawn(binary, ['auth', 'login', '--claudeai'], { stdio: 'inherit', env: claudeEnvironment(home) });
  const code = await new Promise((done) => child.on('close', done));
  if (code !== 0) process.exit(code ?? 1);
}

const coach = createCoach(claudeCodeProvider({ binary, home, model: process.env.FORJA_CLAUDE_MODEL }));
try {
  const result = await coach.providers();
  if (!result.available) {
    throw new Error(result.reason === 'CLAUDE_LOGIN_REQUIRED'
      ? 'Entre com a assinatura Claude no perfil dedicado: pnpm self-host:claude-login'
      : 'Confira o binário oficial do Claude Code: ' + result.reason);
  }
  await coach.test({ model: result.models[0] });
  console.log('Prova Claude Code concluída com dados sintéticos (modelo ' + result.models[0] + ').');
} catch (error) {
  console.error(error?.code ? 'A prova Claude Code falhou: ' + error.code : error.message);
  process.exitCode = 1;
}
