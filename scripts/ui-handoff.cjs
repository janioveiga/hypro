// Capture the production build in disposable Chromium contexts with synthetic records.
const {mkdirSync} = require('node:fs');
const {resolve} = require('node:path');
const {chromium} = require('playwright');
const assert = require('node:assert/strict');

async function capture() {
  const {preview} = await import('vite');
  const out = resolve('.superpowers', 'ui', require('../src/releases.json')[0].version);
  mkdirSync(out, {recursive:true});
  const server = await preview({preview:{host:'127.0.0.1',port:0,open:false}});
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
    for (const [width,height,mode] of [[360,800,'Claro'],[390,844,'Escuro'],[1366,768,'Claro']]) {
      const page = await browser.newPage({viewport:{width,height},isMobile:width<500,hasTouch:width<500,serviceWorkers:'block'});
      const errors = [];
      page.on('pageerror',e=>errors.push(e.message));
      page.setDefaultTimeout(15000);
      await page.addInitScript(mode=>localStorage.setItem('gymbay.appearance.v1',
        JSON.stringify({movement:'Máximo',color:'Azul',mode})),mode);
      await page.goto(server.resolvedUrls.local[0]);
      await page.getByRole('button',{name:/Explorar o treino de exemplo/i}).click();
      await page.getByRole('button',{name:'Hoje',exact:true}).waitFor();
      async function check(name){
        await page.evaluate(()=>document.fonts.ready);
        await page.waitForTimeout(700);
        await page.screenshot({path:resolve(out,width+'-'+name+'.png')});
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+' transborda em '+width);
        assert.deepEqual(errors,[]);
      }
      await check('hoje');
      await page.getByRole('button',{name:'Métricas',exact:true}).click();
      await page.getByRole('heading',{name:'Métricas',exact:true}).first().waitFor();
      await check('metricas');
      console.log('OK',width,height,mode);
      await page.close();
    }
    console.log(out);
  } finally {
    await browser?.close();
    await server.close();
  }
}
capture().catch(e=>{console.error(e);process.exitCode=1});
