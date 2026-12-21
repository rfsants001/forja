import { readdir,readFile,writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { validVersion } from '../apps/desktop/update-feed.mjs';
import { buildHelper } from './build-helper.mjs';

const root=resolve('dist/desktop/Forja-win32-x64');
const {version}=JSON.parse(await readFile(resolve(root,'resources/app/package.json'),'utf8'));
if(!validVersion(version)||version!==JSON.parse(await readFile('package.json','utf8')).version)
  throw new Error('Rebuild the Windows package for the current release');
await buildHelper(root);
const files=[],folders=[];
async function inventory(path=''){
  for(const entry of await readdir(resolve(root,path),{withFileTypes:true})){
    if(/[$"\\]/.test(entry.name)||entry.isSymbolicLink())throw new Error('Unsupported file name');
    const child=path+entry.name;
    if(entry.isDirectory()){
      await inventory(child+'/');
      folders.push(child);
    }else files.push(child);
  }
}
await inventory();
const inventoryName = 'forja-files.txt';
if (!files.includes(inventoryName)) files.push(inventoryName);
await writeFile(resolve(root, inventoryName), [
  ...files.filter(name => name !== inventoryName), 'forja-installed.txt', 'Desinstalar.exe',
  ...folders
].map(name => name.replaceAll('/', '\\')).join('\n'));
if(!files.includes('Forja.exe'))throw new Error('Build the Windows package first');
const uninstall=[...files.map(f=>'Delete "$INSTDIR\\'+f.replaceAll('/','\\')+'"'),
  ...folders.map(d=>'RMDir "$INSTDIR\\'+d.replaceAll('/','\\')+'"')];
await writeFile(resolve('dist/desktop/installed-files.nsh'),uninstall.join('\n'));
execFileSync('makensis',['-V2','-DFORJA_VERSION='+version,'-DFORJA_NUMERIC_VERSION='+version.split('-')[0],
  resolve('apps/desktop/installer.nsi')],{stdio:'inherit'});
