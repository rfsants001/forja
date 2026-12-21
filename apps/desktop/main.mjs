import { app, BrowserWindow, dialog, shell, session } from 'electron';
import { once } from 'node:events';
import { join } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { createForjaServer } from './server.mjs';
import { attachUpdates, isInstalled } from './desktop-updates.mjs';

import { randomUUID } from 'node:crypto';
const desktopToken=randomUUID();
const origin='http://127.0.0.1:35577';
let server;
let main;
async function openWindow() {
  const updates = await isInstalled();
  main=new BrowserWindow({icon:join(app.getAppPath(),'forja.ico'),width:1320,height:900,minWidth:360,minHeight:550,
    backgroundColor:'#141412',autoHideMenuBar:true,
    webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,
      ...(updates ? {preload:join(app.getAppPath(),'preload.cjs')} : {})}});
  if (updates) attachUpdates(main,origin);
  const external=url=>{
    if(!URL.canParse(url))return;
    const target=new URL(url);
    if(target.protocol==='https:'&&!target.username&&!target.password&&!target.port&&
       (['auth.openai.com','www.youtube.com','youtu.be'].includes(target.hostname)||
        dialog.showMessageBoxSync(main,{type:'question',buttons:['Cancelar','Abrir'],defaultId:0,cancelId:0,
          message:'Abrir no navegador?',detail:target.href})===1))
      void shell.openExternal(target.href);
  };
  main.webContents.setWindowOpenHandler(({url})=>{external(url);return {action:'deny'}});
  main.webContents.on('will-navigate',(event,url)=>{
    if(new URL(url).origin!==origin){event.preventDefault();external(url)}
  });
  main.webContents.on('will-redirect',(event,url)=>{
    if(new URL(url).origin!==origin)event.preventDefault();
  });
  main.on('closed',()=>{main=undefined});
  return main.loadURL(origin);
}
if(process.platform==='win32')app.setAppUserModelId('org.forja.treino');
if(!app.requestSingleInstanceLock())app.quit();
else {
  app.on('second-instance',()=>{main?.restore();main?.focus()});
  app.on('window-all-closed',()=>app.quit());
  app.on('before-quit',()=>{server?.close();server?.closeAllConnections()});
  app.whenReady().then(async()=>{
    session.defaultSession.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
    session.defaultSession.setPermissionCheckHandler(()=>false);
    session.defaultSession.webRequest.onBeforeSendHeaders((details,done)=>{
      const headers=details.requestHeaders;
      if(details.url.startsWith(origin+'/api/v1/coach/'))headers['X-Forja-Desktop']=desktopToken;
      done({requestHeaders:headers});
    });
    server=createForjaServer({origin,desktopToken,directory:join(app.getPath('userData'),'data'),
      staticRoot:join(app.getAppPath(),'web'),env:process.env});
    server.listen(35577,'127.0.0.1');
    await once(server,'listening');
    // A previous PWA worker can otherwise serve the old interface on the first
    // launch of an updated binary. Leave the offline cache, IDB, drafts and
    // cookies intact. The bundled page registers its own worker on this launch.
    const marker=join(app.getPath('userData'),'desktop-web-version');
    const version=app.getVersion();
    if(await readFile(marker,'utf8').catch(()=>'')!==version){
      await session.defaultSession.clearStorageData({origin,storages:['serviceworkers']});
    }
    await openWindow();
    await writeFile(marker,version,'utf8').catch(()=>{});
  }).catch(error=>{dialog.showErrorBox('Forja',String(error.message));app.quit()});
}
