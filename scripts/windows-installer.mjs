import { readdir,writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const root=resolve('dist/desktop/Forja-win32-x64');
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
if(!files.includes('Forja.exe'))throw new Error('Build the Windows package first');
const uninstall=[...files.map(f=>'Delete "$INSTDIR\\'+f.replaceAll('/','\\')+'"'),
  ...folders.map(d=>'RMDir "$INSTDIR\\'+d.replaceAll('/','\\')+'"')];
await writeFile(resolve('dist/desktop/installed-files.nsh'),uninstall.join('\n'));
execFileSync('makensis',['-V2',resolve('apps/desktop/installer.nsi')],{stdio:'inherit'});
