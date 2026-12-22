import {packager} from '@electron/packager';
import {build} from 'esbuild';
import {cp,readFile,writeFile,mkdtemp,mkdir,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';

const {version}=JSON.parse(await readFile('package.json','utf8'));
const stage=await mkdtemp(join(tmpdir(),'forja-build-'));
try {
  const dir=join(stage,'app');
  await mkdir(dir);
  await writeFile(join(dir,'package.json'),JSON.stringify({name:'forja',productName:'Forja',version,main:'main.mjs',type:'module',license:'MIT'}));
  await cp('apps/desktop/forja.ico',join(dir,'forja.ico'));
  for (const name of ['main.mjs', 'desktop-updates.mjs', 'preload.cjs', 'updates.mjs', 'update-feed.mjs']) {
    await cp('apps/desktop/'+name, join(dir, name));
  }
  await cp('LICENSE',join(dir,'LICENSE'));
  await cp('apps/web/src/styles/fonts',join(dir,'font-licenses'),{recursive:true,filter:p=>!p.endsWith('.woff2')});
  await cp('apps/web/dist',join(dir,'web'),{recursive:true});
  await build({entryPoints:['apps/server/src/index.mjs'],bundle:true,platform:'node',target:'node24',
    format:'esm',outfile:join(dir,'server.mjs')});
  for(const pair of process.argv.slice(2).length?process.argv.slice(2):[process.platform+'-'+process.arch]){
    const [platform,arch]=pair.split('-');
    const [result]=await packager({dir,name:'Forja',out:resolve('dist/desktop'),platform,arch,
      icon:platform==='win32'?resolve('apps/desktop/forja.ico'):undefined,
      appBundleId:'org.forja.treino',electronVersion:'45.8.2',electronZipDir:process.env.ELECTRON_ZIP_DIR,
      prune:false,asar:false,overwrite:true,osxSign:false});
    console.log(result);
  }
} finally {
  await rm(stage, { recursive: true, force: true });
}
