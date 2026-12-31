import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, firefox, webkit, expect } from '@playwright/test';
import axe from 'axe-core';

const origin = 'http://127.0.0.1:43240';
const phase6 = 'http://127.0.0.1:43237';
const output = resolve(process.argv[2] || 'docs/phase7a-review');
await mkdir(output, { recursive: true });
const results = [];
const failures = [];
const wait = 4500;
expect.configure({ timeout: wait });
async function check(engine, name, task) {
  try {
    const detail = await task();
    results.push({ engine, name, status: 'pass', detail });
    console.log(`${engine} PASS ${name}`);
  } catch (error) {
    const message = String(error.message).slice(0, 1100);
    failures.push({ engine, name, message });
    results.push({ engine, name, status: 'fail', message });
    console.log(`${engine} FAIL ${name}: ${message}`);
  }
}
async function capture(page, name) {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.screenshot({ path: resolve(output, `${name}.png`), animations: 'disabled' });
}
const loaded = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

for (const [engine, launcher] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await launcher.launch();
  const viewports = [[360,740],[390,844],[768,1024],[954,800],[1024,768],[1280,800],[1440,900],[1920,1080]];
  const page = await browser.newPage({ viewport: { width:1440, height:900 } });
  const go = (path = '') => page.goto(origin + '/' + path, { waitUntil:'load' });
  try {
    for (const [width, height] of viewports) {
      await check(engine, `layout and fonts ${width}px × day/night, C1/C2`, async () => {
        await page.setViewportSize({ width, height });
        const detail = [];
        for (const [type, display, body] of [['c1','Fraunces','Hanken'],['c2','Instrument','Manrope']]) {
          for (const theme of ['day','night']) {
            await go(`?typeface=${type}&theme=${theme}`);
            const h = await page.locator('h1').boundingBox();
            const b = await page.getByRole('button',{name:'Search properties'}).boundingBox();
            const img = await page.locator('.hero-image').boundingBox();
            const proof = await page.evaluate(async ({display,body}) => {
              await document.fonts.ready;
              return { noOverflow:document.documentElement.scrollWidth === innerWidth,
                fonts:[...document.fonts].filter((face)=>face.status==='loaded').map((face)=>face.family.replaceAll('"','')),
                correct:[display, body].every((name)=>document.fonts.check(`16px ${name}`)),
                resources:performance.getEntriesByType('resource').map(({name})=>new URL(name).pathname) };
            },{display,body});
            assert(proof.noOverflow); assert(proof.correct); assert.deepEqual(new Set(proof.fonts),new Set([display,body]));
            assert(b.y + b.height <= height && b.height >= 44);
            assert(!proof.resources.some((path)=>/\.glb|\.gltf|three|webgl|\.mp4/i.test(path)));
            if (width < 610) assert(b.y + b.height < img.y);
            else assert(h.x + h.width <= img.x + 1);
            detail.push({type,theme,ctaY:Math.round(b.y),ctaBottom:Math.round(b.y+b.height),fonts:proof.fonts});
            if (engine === 'chromium' && [390,1024,1440].includes(width) && theme === 'day') await capture(page,`${type}-${width}`);
            if (engine === 'chromium' && width === 390 && theme === 'night' && type === 'c1') await capture(page,'night-390');
          }
        }
        return detail;
      });
    }
    await check(engine,'desktop keyboard, Discover, Escape, outside and Back', async () => {
      await page.setViewportSize({width:1440,height:900});
      await go(); await page.keyboard.press('Tab');
      await expect(page.getByRole('link',{name:'Skip to content'})).toBeFocused();
      await page.keyboard.press('Enter'); await expect(page.locator('main')).toBeFocused();
      const link = page.locator('summary');
      await link.focus(); await page.keyboard.press('Enter');
      await expect(page.getByRole('link',{name:'Industrial land',exact:true})).toBeVisible();
      if(engine === 'chromium') await capture(page,'navigation-1440');
      await page.keyboard.press('Escape'); await expect(link).toBeFocused();
      await expect(page.locator('.discover')).not.toHaveAttribute('open','');
      await expect.poll(() => page.evaluate(() => Boolean(history.state?.phase7Menu))).toBe(false);
      await link.click(); await page.locator('h1').click(); await expect(page.locator('.discover')).not.toHaveAttribute('open','');
      await expect.poll(() => page.evaluate(() => Boolean(history.state?.phase7Menu))).toBe(false);
      await link.click(); await page.goBack(); await expect(page.locator('.discover')).not.toHaveAttribute('open','');
      await expect(link).toBeFocused();
    });
    await check(engine,'mobile navigation and account review', async () => {
      await page.setViewportSize({width:390,height:844}); await go();
      const menu = page.getByRole('button',{name:'Menu',exact:true});
      await menu.click(); await page.locator('summary').click();
      await expect(page.getByRole('link',{name:'Compare properties',exact:true})).toBeVisible();
      if(engine === 'chromium') await capture(page,'navigation-390');
      await page.keyboard.press('Escape'); await expect(page.locator('summary')).toBeFocused();
      await page.keyboard.press('Escape'); await expect(menu).toBeFocused();
      await expect.poll(() => page.evaluate(() => Boolean(history.state?.phase7Menu))).toBe(false);
      await menu.click(); await page.goBack(); await expect(menu).toBeFocused();
      await menu.click(); await page.mouse.click(20,640);
      await expect(menu).toBeFocused();
      await expect.poll(() => page.evaluate(() => Boolean(history.state?.phase7Menu))).toBe(false);
      await go('?account=review'); await menu.click();
      await page.getByRole('link',{name:'Review account',exact:true}).click();
      await expect(page.getByRole('heading',{name:'Signed-in navigation study.'})).toBeVisible();
      await page.getByRole('link',{name:'Exit account review'}).click();
      await menu.click(); await expect(page.getByRole('link',{name:'Sign in',exact:true})).toBeVisible();
    });
    await check(engine,'search, real gateway, missing photo, Cancel, Escape, Back', async () => {
      await page.setViewportSize({width:390,height:844}); await go();
      await page.getByLabel('Location').selectOption('Ghaziabad');
      await page.evaluate(()=>scrollTo(0,120)); await loaded(page);
      await page.getByRole('button',{name:'Search properties'}).click();
      await expect(page.getByRole('heading',{name:'Synthetic loading court'})).toBeVisible();
      await expect(page.getByRole('heading',{name:'Synthetic freight warehouse'})).toBeVisible();
      await expect(page.getByText('Photo unavailable')).toBeVisible();
      await expect(page.getByText('Explore synthetic listings from the local Plotss marketplace.')).toBeVisible();
      assert(page.url().includes('category=Warehousing') && page.url().includes('type=rent'));
      if(engine === 'chromium') await capture(page,'search-390');
      await page.getByLabel('Deal').selectOption('lease'); await page.getByRole('button',{name:'Cancel changes'}).click();
      await expect(page.getByLabel('Deal')).toHaveValue('rent');
      await page.getByLabel('Location').selectOption('Noida'); await page.getByLabel('Location').press('Escape');
      await expect(page.getByLabel('Location')).toHaveValue('Ghaziabad');
      await page.goBack(); await expect(page.getByRole('button',{name:'Search properties'})).toBeFocused();
      await expect(page.getByLabel('Location')).toHaveValue('Ghaziabad');
      assert.equal(await page.evaluate(()=>scrollY),120);
      if(engine === 'chromium') {
        const desktop = await browser.newPage({viewport:{width:1440,height:900}});
        try {
          await desktop.goto(`${origin}/search?category=Warehousing&city=Ghaziabad&type=rent`);
          await capture(desktop,'search-1440');
        } finally { await desktop.close(); }
      }
    });
    await check(engine,'empty, failed read, retry, clear, disabled category', async () => {
      const noResults = await go('search?category=Warehousing&city=Noida&type=lease');
      assert.equal(noResults.status(),200);
      await expect(page.getByRole('heading',{name:'No properties match these filters.'})).toBeVisible();
      await page.getByRole('link',{name:'Clear filters'}).click();
      await expect(page.getByRole('heading',{name:'Synthetic industrial plot'})).toBeVisible();
      await page.getByRole('link',{name:'Back to search brief'}).click();
      await expect(page.getByLabel('Property')).toHaveValue('');
      await expect(page.getByLabel('Deal')).toHaveValue('');
      const fault = await go('search?category=Warehousing&city=Ghaziabad&type=rent&scenario=unavailable');
      assert.equal(fault.status(),503); await expect(page.getByRole('alert')).toContainText('temporarily unavailable');
      if(engine === 'chromium') await capture(page,'search-retry');
      await page.getByRole('link',{name:'Retry search'}).click();
      await expect(page.getByRole('heading',{name:'Synthetic loading court'})).toBeVisible();
      const invalid = await go('search?category=office');
      assert.equal(invalid.status(),400); await expect(page.getByRole('heading',{name:'Unsupported search'})).toBeVisible();
      assert.equal(await page.locator('option').filter({hasText:/office|apartment|commercial|residential|dubai/i}).count(),0);
      const comparison = await go('compare?category=Industrial&type=sale');
      assert.equal(comparison.status(),200);
      await expect(page.getByRole('table')).toContainText('Synthetic industrial plot');
      await expect(page.getByRole('table')).toContainText('2,400 m²');
    });
    await check(engine,'pending and interruption recovery', async () => {
      await go();
      let release;
      const pending = new Promise((done)=>{ release=done; });
      await page.route('**/search?*',async route=>{ await pending; await route.continue(); }, {times:1});
      try {
        const pendingProof = page.waitForEvent('console', { predicate:(message)=>message.text().startsWith('search pending:'), timeout:5000 });
        await page.evaluate(() => {
          const form = document.querySelector('[data-search]');
          form.addEventListener('submit', () => console.info(`search pending: ${form.querySelector('.search-submit').disabled} ${form.querySelector('[data-search-status]').textContent}`), { once:true });
          setTimeout(() => form.requestSubmit(), 0);
        });
        assert.equal((await pendingProof).text(),'search pending: true Searching properties.');
      } finally { release(); }
      await expect(page.getByRole('heading',{name:'Synthetic loading court'})).toBeVisible();
      await page.goBack();
      await expect(page.getByRole('button',{name:'Search properties'})).toBeEnabled();
      const t = Date.now(); await go('search?scenario=slow'); assert(Date.now()-t>=750);
    });
    await check(engine,'first scroll and measurements, reduced motion, no JS', async () => {
      await page.setViewportSize({width:1440,height:900});
      await go(); await page.getByRole('link',{name:'Explore the inspection'}).click();
      await expect(page.getByRole('heading',{name:'Can a truck reach the loading bay?'})).toBeVisible();
      await expect(page.locator('.inspection-plan')).toHaveClass(/in-view/);
      if(engine === 'chromium') await capture(page,'inspection-1440');
      await page.getByRole('link',{name:'Skip to measurements'}).click();
      await expect(page.locator('#access-facts')).toBeFocused();
      assert.deepEqual(await page.locator('dd').allTextContents(),['7.5 m','9 m','1.5 m']);
      await page.emulateMedia({reducedMotion:'reduce'}); await go();
      await page.getByRole('link',{name:'Explore the inspection'}).click();
      await expect(page.locator('.route-line')).toHaveCSS('animation-name','none');
      await page.emulateMedia({reducedMotion:'no-preference'});
      const noJs = await browser.newPage({ javaScriptEnabled:false, viewport:{width:390,height:844} });
      try {
        await noJs.goto(origin); await expect(noJs.getByText('1.5 m',{exact:true})).toBeVisible();
        await noJs.getByRole('button',{name:'Search properties'}).click();
        await expect(noJs.getByRole('heading',{name:'Synthetic loading court'})).toBeVisible();
      } finally { await noJs.close(); }
      if(engine === 'chromium') {
        await page.setViewportSize({width:390,height:844}); await go();
        await page.getByRole('link',{name:'Explore the inspection'}).click();
        await capture(page,'inspection-390');
      }
    });
    if(engine === 'chromium') {
      await check(engine,'touch tap and dismissal on mobile emulation', async () => {
        const mobile = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
        try {
          await mobile.goto(origin);
          await mobile.getByRole('button',{name:'Menu',exact:true}).tap();
          await mobile.locator('summary').tap();
          await expect(mobile.getByRole('link',{name:'Industrial land',exact:true})).toBeVisible();
          await mobile.touchscreen.tap(20,650);
          await expect(mobile.getByRole('button',{name:'Menu',exact:true})).toBeVisible();
          await mobile.getByLabel('Property').selectOption('Industrial');
          await mobile.getByLabel('Deal').selectOption('sale');
          await mobile.getByRole('button',{name:'Search properties'}).tap();
          await expect(mobile.getByRole('heading',{name:'Synthetic industrial plot'})).toBeVisible();
        } finally { await mobile.close(); }
      });
      await check(engine,'axe accessibility, light and dark on homepage and results', async () => {
        const detail = [];
        for(const path of ['','?theme=night','search?category=Industrial','search?scenario=unavailable&theme=night']) {
          await go(path); await page.evaluate(axe.source);
          const { passes, violations } = await page.evaluate(()=>window.axe.run({ runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']} }));
          assert.deepEqual(violations.map(({id,nodes})=>({id,nodes:nodes.map(({target})=>target)})),[]);
          detail.push({route:path,passes:passes.length});
        }
        return detail;
      });
    }
  } finally { await browser.close(); }
}

const single = await fetch(`${phase6}/search?category=Warehousing&city=Ghaziabad&type=rent`);
await check('http','Phase 6 guarded query and preview noindex',async()=>{
  const html=await single.text();
  assert.equal(single.status,200); assert(html.includes('Synthetic loading court')&&html.includes('Synthetic freight warehouse'));
  assert(!html.includes('Industrial real estate</p>'));
  const response=await fetch(origin);
  assert.equal(response.headers.get('x-robots-tag'),'noindex, nofollow');
  assert.equal((await fetch(origin+'/sitemap.xml')).status,404);
  assert.equal((await fetch(origin,{method:'POST'})).status,405);
});
await writeFile(resolve(output,'browser-results.json'),JSON.stringify({results,failures},null,2)+'\n');
if (failures.length) process.exitCode=1;
