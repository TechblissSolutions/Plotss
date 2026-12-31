import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const sources = { phase6:'http://127.0.0.1:43237', phase7a:'http://127.0.0.1:43240' };
const viewports = [{width:390,height:844},{width:1440,height:900}];
const paths = { home:'/', search:'/search?category=Warehousing&city=Ghaziabad&type=rent' };
const browser = await chromium.launch({args:['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
const data = { browser:browser.version(), measurements:[] };
try {
  for(const viewport of viewports) {
    for(const [route,path] of Object.entries(paths)) {
      for(let index=0;index<3;index++) {
        for(const [source,origin] of Object.entries(sources)) {
          const mobile = viewport.width < 450;
          const context=await browser.newContext({viewport,deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile});
          try {
            const page=await context.newPage();
            const cdp=await context.newCDPSession(page);
            await cdp.send('Network.enable');
            await cdp.send('Network.setBlockedURLs',{urls:['https://*']});
            await page.addInitScript(()=>{
              localStorage.setItem('plotss_consent','denied');
              window.phase7Perf={lcp:0,cls:0,longTasks:0,lcpElement:''};
              new PerformanceObserver((items)=>{
                const last=items.getEntries().at(-1);
                if(last){window.phase7Perf.lcp=last.startTime;window.phase7Perf.lcpElement=last.element?.tagName??'';}
              }).observe({type:'largest-contentful-paint',buffered:true});
              new PerformanceObserver((items)=>{
                for(const entry of items.getEntries()) if(!entry.hadRecentInput) window.phase7Perf.cls+=entry.value;
              }).observe({type:'layout-shift',buffered:true});
              new PerformanceObserver((items)=>{window.phase7Perf.longTasks+=items.getEntries().length;}).observe({type:'longtask',buffered:true});
            });
            for(const temperature of ['cold','warm']) {
              const response=temperature==='cold' ? await page.goto(origin+path,{waitUntil:'load',timeout:20000}) : await page.reload({waitUntil:'load',timeout:20000});
              assert.equal(response.status(),200);
              if(route==='search') {
                const first=page.getByText('Synthetic loading court',{exact:true});
                const second=page.getByText('Synthetic freight warehouse',{exact:true});
                await first.first().waitFor(); await second.first().waitFor();
              }
              await page.waitForTimeout(620);
              const metrics=await page.evaluate(()=>{
                const resources=performance.getEntriesByType('resource');
                const navigation=performance.getEntriesByType('navigation')[0];
                const sum=(matcher)=>resources.filter(e=>matcher.test(new URL(e.name).pathname)).reduce((acc,e)=>acc+e.transferSize,0);
                const control=[...document.querySelectorAll('button')].find(e=>/Search (properties|listings)|Apply filters/.test(e.textContent));
                const rect=control?.getBoundingClientRect();
                return {...window.phase7Perf,lcp:Math.round(window.phase7Perf.lcp),ttfb:Math.round(navigation.responseStart),
                  requests:resources.filter(e=>e.transferSize>0).length+1,resourceEntries:resources.length,jsBytes:sum(/\.m?js$/),imageBytes:sum(/\.(webp|avif|png|jpe?g|svg)$/),
                  totalBytes:resources.reduce((acc,e)=>acc+e.transferSize,navigation.transferSize),
                  three:resources.filter(e=>/three|webgl|\.glb|\.gltf|inspection.*worker/i.test(e.name)).map(e=>new URL(e.name).pathname),
                  ctaY:rect?Math.round(rect.top):null,ctaBottom:rect?Math.round(rect.bottom):null};
              });
              assert(metrics.lcp>0);
              data.measurements.push({source,route,viewport,index,temperature,...metrics});
              console.log(`${source} ${route} ${viewport.width} ${index+1} ${temperature} LCP=${metrics.lcp} CLS=${metrics.cls}`);
            }
          } finally {await context.close();}
        }
      }
    }
  }
} finally {
  await browser.close();
  await writeFile(process.argv[2] || 'docs/phase7a-review/performance.json',JSON.stringify(data,null,2)+'\n');
}
