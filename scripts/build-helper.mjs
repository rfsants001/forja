import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

export async function buildHelper(root) {
  const source = resolve('apps/desktop/ForjaUpdate.cs');
  const target = join(root, 'ForjaUpdate.exe');
  const compiler = 'Microsoft.NET/Framework64/v4.0.30319/csc.exe';
  const wsl = '/mnt/c/Windows/' + compiler;
  const compile = (csc, file, out) => execFileSync(csc,
    ['/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/out:' + out, file], { stdio: 'inherit' });
  if (process.platform === 'win32') {
    compile(join(process.env.SystemRoot, compiler), source, target);
  } else if (existsSync(wsl)) {
    const work = await mkdtemp(join(tmpdir(), 'forja-helper-'));
    const win = path => execFileSync('wslpath', ['-w', path], { encoding: 'utf8' }).trim();
    try {
      const out = join(work, 'ForjaUpdate.exe');
      compile(wsl, win(source), win(out));
      await copyFile(out, target);
    } finally { await rm(work, { recursive: true, force: true }); }
  } else {
    execFileSync('mcs', ['-target:winexe', '-platform:x64', '-optimize+', '-out:' + target, source], { stdio: 'inherit' });
  }
}
