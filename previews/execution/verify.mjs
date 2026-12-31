import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const origin='http://127.0.0.1:43244';
const server=spawn(process.execPath,['--import','tsx','previews/execution/server.mjs'],{windowsHide:true,stdio:['ignore','pipe','pipe']});
const results=[];
try {
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(([code])=>{throw new Error(`Preview exited ${code}`);}),new Promise((_, reject)=>setTimeout(()=>reject(new Error('Preview start timeout')),9000).unref())]);
  for(const surface of ['navigation','results','index','feed']) {
    for(const criteria of ['', '?region=AE', '?region=US', '?subtype=villa', '?subtype=office', '?subtype=unknown']) {
      const response=await fetch(`${origin}/catalogue/${surface}${criteria}`);
      assert.equal(response.status,200);
      assert.equal(response.headers.get('x-robots-tag'),'noindex, nofollow');
      const {items}=await response.json();
      assert.deepEqual(items.map(row=>row.id),criteria?[]:['in-warehouse','in-land']);
      results.push(`GET /catalogue/${surface}${criteria} checked`);
    }
  }
  assert.equal((await fetch(`${origin}/catalogue/publication`,{method:'POST'})).status,405);
  const media=[];
  for (const [name,mime] of [['poster.webp','image/webp'],['poster.avif','image/avif'],['shape.glb','model/gltf-binary'],['shape.gltf','model/gltf+json'],['sample.webm','video/webm'],['sample.mp4','video/mp4']]) {
    const response=await fetch(`${origin}/media/bench/v1/${name}`);
    assert.equal(response.status,200);
    assert.equal(response.headers.get('content-type'),mime);
    const data=await response.arrayBuffer();
    assert.equal(data.byteLength,Number(response.headers.get('content-length')));
    if(name==='shape.glb') assert.equal((await new GLTFLoader().parseAsync(data,'')).scene.children[0].geometry.attributes.position.count,3);
    if(name==='shape.gltf') assert.equal(JSON.parse(Buffer.from(data).toString()).asset.version,'2.0');
    media.push({ name, bytes:data.byteLength });
  }
  const missing = await fetch(`${origin}/media/bench/v1/unknown.glb`);
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('x-robots-tag'), 'noindex, nofollow');
  await assert.rejects(new GLTFLoader().parseAsync(new Uint8Array([0, 1, 2, 3]).buffer, ''));
  results.push('Missing and malformed model assets were rejected');
  const browser=await chromium.launch();
  try {
    for(const width of [360,1440]) {
      const page=await browser.newPage({viewport:{width,height:860}});
      const mediaRequests=[];
      page.on('request',request=>{if(new URL(request.url()).pathname.startsWith('/media/')) mediaRequests.push(request.url());});
      await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
      const checkWidth=()=>page.evaluate(()=>({viewport:innerWidth,body:document.documentElement.scrollWidth}));
      await page.goto(`${origin}/studio`);
      for(const price of ['799','2,499','5,999','99','149','249']) assert((await page.textContent('main')).includes(price));
      for(const slug of ['warehouse','villa','apartment']) {
        await page.locator(`a[href="/studio/${slug}"]`).click();
        assert.equal(new URL(page.url()).pathname,`/studio/${slug}`);
        assert((await page.textContent('main')).includes('Fictional layout study'));
        const {viewport,body}=await checkWidth(); assert.equal(viewport,body);
        results.push(`${width}px browser navigation and floor plan ${slug}`);
        await page.goBack();
      }
      assert.deepEqual(mediaRequests,[]);
      if(width===1440) {
        await page.goto(`${origin}/media-review`);
        const decode=await page.evaluate(async()=>{
          const picture = document.querySelector('img'); await picture.decode();
          const avif = new Image(); avif.src='/media/bench/v1/poster.avif'; await avif.decode();
          const supported=[];
          for(const format of ['webm','mp4']) {
            const video=document.createElement('video');
            if(!video.canPlayType(`video/${format}`)) continue;
            await new Promise((resolve,reject)=>{
              const timeout=setTimeout(()=>reject(new Error(`Decode timeout ${format}`)),5000);
              video.onloadeddata=()=>{clearTimeout(timeout);resolve();};
              video.onerror=()=>{clearTimeout(timeout);reject(new Error(`Decode failed ${format}`));};
              video.src=`/media/bench/v1/sample.${format}`; video.load();
            });
            supported.push([format,video.videoWidth]); video.removeAttribute('src'); video.load();
          }
          return {webp:picture.naturalWidth,avif:avif.naturalWidth,supported};
        });
        assert.equal(decode.webp,64); assert.equal(decode.avif,64);
        assert(decode.supported.length>0);
        for(const [,width] of decode.supported) assert.equal(width,64);
        results.push({check:'media byte and decode evidence',media,decode,initialStudioMediaRequests:0});
        await page.route(/\/media\/bench\/v1\/poster\.avif\?invalid=1$/, route => route.fulfill({ contentType: 'image/avif', body: 'invalid media fixture' }));
        const fallback = await page.evaluate(async () => {
          const corrupt = new Image();
          corrupt.src = '/media/bench/v1/poster.avif?invalid=1';
          const rejected = await corrupt.decode().then(() => false, () => true);
          const poster = document.querySelector('img');
          return { rejected, fallbackWidth: poster.naturalWidth, fallbackAlt: poster.alt };
        });
        assert.deepEqual(fallback, { rejected: true, fallbackWidth: 64, fallbackAlt: 'Synthetic fallback' });
        results.push({ check: 'malformed browser image leaves the existing fallback usable', ...fallback });
      }
      await page.close();
    }
  } finally { await browser.close(); }
} finally { server.kill(); }
await writeFile(process.argv[2] ?? 'docs/plotss-execution/preview-verification.json',JSON.stringify({checks:results.length,results},null,2)+'\n');
console.log(`${results.length} browser and HTTP checks passed.`);
