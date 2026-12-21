import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
import {createForjaServer} from '../apps/server/src/index.mjs';
const directory=await mkdtemp(join(tmpdir(),'forja-layout-'));
const origin='http://127.0.0.1:18460';
const artifacts=process.env.FORJA_QA_ARTIFACTS||directory;
const server=createForjaServer({directory,origin,desktopToken:'test-only'});

const routes = {
  home:'/', routines:'/treinos', templates:'/treinos?planos=1', manual:'/treinos/rotina/nova',
  history:'/historico', progress:'/progresso', exercises:'/exercicios', profile:'/perfil',
  providers:'/perfil/ia', equipment:'/perfil/equipamentos', assistant:'/perfil/assistente',
  review:'/perfil/assistente?aba=revisao', devices:'/perfil/dispositivos',
  import:'/perfil/assistente?modo=port#montar-treino', pairing:'/conectar', workout:'/treino',
};
const widths = [1366,390,320,768,1024];
const failures = [];
let browser;
try {
  server.listen(18460, '127.0.0.1');
  await once(server,'listening');
  browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined});
  const page = await browser.newPage({extraHTTPHeaders:{'X-Forja-Desktop':'test-only'}, reducedMotion:'reduce'});
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => failures.push(e.message));

  async function scan(name) {
    for (const width of widths) {
      await page.setViewportSize({width, height:width === 320 ? 640 : 820});
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      const problems = await page.evaluate(() => {
        const result = [];
        if (document.documentElement.scrollWidth > innerWidth) result.push('horizontal scroll');
        for (const el of document.querySelectorAll('input,button,a,select,textarea,summary,h1,h2,p,label')) {
          if (!el.offsetHeight || !el.offsetWidth || !el.checkVisibility({contentVisibilityAuto:true})) continue;
          if (el.closest('details:not([open])') && !el.matches('summary')) continue;
          if (el.matches('.visually-hidden[tabindex="-1"]')) continue;
          const rect = el.getBoundingClientRect();
          const name = el.tagName + ' ' + (el.id || el.className || el.innerText.slice(0,35));
          if (rect.left < -2 || rect.right > innerWidth+2) result.push('out of bounds ' + name);
          if (!el.matches('select,input') && el.clientWidth && el.scrollWidth > el.clientWidth+4 &&
            getComputedStyle(el).overflowX !== 'auto') result.push('clipped ' + name);
          if (el.matches('button,a,input,select,summary') && el.offsetHeight < 24 &&
              !el.matches('[type=checkbox],[type=radio]')) result.push('short target ' + name);
          if (el.matches('input,select,button,textarea') && !el.getAttribute('aria-label') &&
              !el.getAttribute('aria-labelledby') && !el.labels?.length && !el.innerText.trim() && !el.title)
            result.push('missing label ' + name);
        }
        return result;
      });
      if (problems.length) failures.push({name,width,problems});
      if (process.env.FORJA_QA_ARTIFACTS && [390,1366].includes(width))
        await page.screenshot({path:join(artifacts,name+'-'+width+'.png')});
    }
  }
  await page.goto(origin);
  const skip = page.getByRole('button',{name:'Pular introdução',exact:true});
  await skip.waitFor();
  await scan('intro');
  await page.locator('.intro-hide input').check();
  await skip.click();
  await page.locator('.app-navigation').waitFor();
  for (const [name, path] of Object.entries(routes)) {
    await page.goto(origin+path);
    await page.locator('.app-navigation').waitFor();
    await page.locator('#conteudo > :not(.empty)').last().waitFor({state:'attached'});
    await page.waitForTimeout(350);
    await scan(name);
  }
  assert.deepEqual(failures,[]);
  console.log('Layout OK', widths.length*(1+Object.keys(routes).length), 'combinations');
} finally {
  await browser?.close();
  server.closeAllConnections();
  server.close();
  await rm(directory,{recursive:true,force:true});
}
