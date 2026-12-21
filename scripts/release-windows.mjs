// A single local release pipeline keeps the release key out of GitHub/CI.
import { sign } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import assert from 'node:assert/strict';
import { compare, fingerprint, installer, manifest, project, readManifest, validVersion } from '../apps/desktop/update-feed.mjs';

const run = (program, args) => execFileSync(program, args, {encoding:'utf8', maxBuffer:8_000_000}).trim();
const git = (...args) => run('git', args);
const gh = (...args) => run('gh', args);
const api = path => JSON.parse(gh('api', 'repos/' + project + '/' + path));
const pnpm = task => {
  const bin = process.env.npm_execpath || 'pnpm';
  if (/\.[cm]?js$/.test(bin)) execFileSync(process.execPath, [bin, task], {stdio:'inherit'});
  else execFileSync(bin, [task], {stdio:'inherit'});
};
const folder = resolve('dist/desktop');
const assets = [installer, manifest, 'SHA256SUMS.txt'];
const {version} = JSON.parse(await readFile('package.json','utf8'));
assert.ok(validVersion(version));
const tag = 'v' + version;
const preview = version.includes('-beta.');
const revision = git('rev-parse','HEAD');
const notesFile = 'releases/' + tag + '.md';
const notes = (await readFile(notesFile,'utf8')).trim();
assert.ok(notes && notes.length <= 6000);
assert.equal(git('branch','--show-current'), 'main');
const clean = () => {
  assert.equal(git('rev-parse','HEAD'), revision);
  assert.equal(git('status','--porcelain','--untracked-files=no'), '', 'Commit tracked changes first');
  const extra = git('ls-files','--others','--exclude-standard','--','apps','packages','scripts','releases');
  assert.equal(extra, '', 'Review extra build inputs first');
};
const [mode, ...rest] = process.argv.slice(2);
assert.ok(!rest.length && [undefined,'--prepare','--publish'].includes(mode), 'Use --prepare, --publish or no argument');
clean();

if (mode !== '--publish') {
  pnpm('typecheck');
  pnpm('test');
  pnpm('desktop:windows');
  clean();
  const file = join(folder, installer);
  const meta = {format:1, project, file:installer, version, revision, notes, ...await fingerprint(file)};
  const body = Buffer.from(JSON.stringify(meta));
  const key = process.env.FORJA_SIGNING_KEY || join(homedir(), '.config','forja-release','windows-ed25519.pem');
  if (process.platform !== 'win32') assert.equal((await stat(key)).mode & 0o077, 0, 'Protect the release key with chmod 600');
  const envelope = {payload:body.toString('base64'),signature:sign(null,body,await readFile(key)).toString('base64')};
  readManifest(envelope);
  await writeFile(join(folder, manifest), JSON.stringify(envelope) + '\n');
  await writeFile(join(folder, assets[2]), meta.sha256 + '  ' + installer + '\n');
}

const checked = readManifest(JSON.parse(await readFile(join(folder, manifest),'utf8')));
assert.deepEqual(checked, {format:1, project, file:installer, version, revision, notes, ...await fingerprint(join(folder,installer))});
assert.equal(await readFile(join(folder, assets[2]), 'utf8'), checked.sha256 + '  ' + installer + '\n');
console.log('Verified', tag, revision, checked.sha256);
if (mode === '--prepare') process.exit(0);

// Publish the exact files already checked, even after a separate Windows QA pass.
assert.equal(api('branches/main').commit.sha, revision, 'Push this revision to main first');
const latest = api('releases/latest').tag_name.slice(1);
assert.ok(compare(version, latest) > 0, 'Version must be newer than the latest stable release');
const remote = api('releases?per_page=100').find(r => r.tag_name === tag);
if (!remote) {
  assert.equal(git('ls-remote','--tags','origin','refs/tags/' + tag),'','Tag already exists');
  console.log(gh('release','create',tag,'--repo',project,'--draft','--target',revision,
    '--title','Forja ' + version + ' · Windows x64','--notes-file',notesFile,
    ...(preview ? ['--prerelease'] : []), ...assets.map(name => join(folder,name))));
}
const draft = api('releases?per_page=100').find(r => r.tag_name === tag);
assert.ok(draft?.draft && draft.target_commitish === revision && draft.prerelease === preview, 'Unexpected release or revision');
assert.equal(draft.assets.length, assets.length);
for (const name of assets) {
  const asset = draft.assets.find(a => a.name === name);
  const file = await fingerprint(join(folder,name));
  assert.ok(asset && asset.state === 'uploaded' && asset.size === file.bytes && asset.digest === 'sha256:' + file.sha256,
    'Invalid upload: ' + name);
}
assert.equal(api('branches/main').commit.sha, revision);
console.log(gh('release','edit',tag,'--repo',project,'--draft=false','--latest=' + !preview));
assert.equal(api('commits/' + tag).sha, revision);
assert.equal(api('releases/tags/' + tag).draft, false);
if (!preview) assert.equal(api('releases/latest').tag_name, tag);
console.log('Published', tag);
