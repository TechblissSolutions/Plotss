import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { formatMoney } from '../../src/modules/catalogue/regions.ts';
import { defaultRollout, filterSurface } from '../../src/modules/catalogue/rollout.ts';
import { pilotScope, studioDemos, studioPackages } from '../../src/modules/studio/portfolio.ts';
import { mediaTypes, validateManifest } from '../../src/modules/media/manifest.ts';

const address = '127.0.0.1:43244';
const sample = [
  { id:'in-warehouse', region:'IN', subtype:'warehouse', product:'marketplace' },
  { id:'in-land', region:'IN', subtype:'industrial-land', product:'marketplace' },
  { id:'ae-warehouse', region:'AE', subtype:'warehouse', product:'marketplace' },
  { id:'us-office', region:'US', subtype:'office', product:'marketplace' },
  { id:'studio-villa', region:'AE', subtype:'villa', product:'studio' },
];
const surfaces = new Set(['navigation','results','index','feed']);
const media = new Map();
const rendition = (name, format) => {
  const path = `/media/bench/v1/${name}`;
  const content = readFileSync(new URL(`./fixtures/${name}`, import.meta.url));
  media.set(path, { content, mime:mediaTypes[format] });
  return { path, format, quality:'low', bytes:content.length, width:64, height:64 };
};
const poster = rendition('poster.webp','webp');
const model = { id:'bench',version:'v1',propertyRef:'sample-warehouse',visibility:'public',rights:'Original synthetic test asset',
  alt:'Synthetic media test',kind:'model',poster,coordinates:{axis:'Y-up',units:'m',origin:[0,0,0]},
  renditions:[rendition('shape.glb','glb'),rendition('shape.gltf','gltf')] };
const film = { ...model,kind:'film',renditions:[rendition('sample.webm','webm'),rendition('sample.mp4','mp4')] };
const floorPlan = { ...model,kind:'floor-plan',renditions:[rendition('poster.avif','avif')] };
if (![model,film,floorPlan].every(validateManifest)) throw new Error('Invalid fixture media manifest');
const areas = {
  warehouse: [[10,15,75,65],[92,15,43,65],[10,85,125,18]],
  villa: [[10,15,58,60],[70,15,68,60],[10,77,128,24]],
  apartment: [[10,15,63,42],[75,15,62,42],[10,59,127,44]],
};

function page(title, content) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | Plotss Studio local review</title><style>body{max-width:46rem;margin:0 auto;padding:1rem;font:1rem/1.6 system-ui,sans-serif}h1,h2{line-height:1.2}li{margin-block:.45rem}a{color:#153c62}figure{margin:0;padding:1rem;border:1px solid #abb7bf}svg{max-width:min(100%,500px);height:auto}figcaption{margin-top:.6rem}</style><header><a href="/studio">Plotss Studio local review</a></header><main><h1>${title}</h1>${content}</main></html>`;
}
const portfolio = studioDemos.map(demo => `<li><a href="/studio/${demo.slug}">${demo.title}</a></li>`).join('');
const pricing = studioPackages.map(item => `<li><strong>${item.name}</strong> · ${formatMoney(item.setup, 'en-AE')} setup and ${formatMoney(item.monthly, 'en-AE')} monthly · ${item.includedRevisions} included revisions</li>`).join('');

createServer((request, response) => {
  response.setHeader('Content-Type','text/html; charset=utf-8');
  response.setHeader('X-Robots-Tag','noindex, nofollow');
  response.setHeader('X-Content-Type-Options','nosniff');
  response.setHeader('Cache-Control','no-store');
  response.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
  if(request.headers.host !== address && request.headers.host !== 'localhost:43244') return response.writeHead(421).end();
  if(request.method !== 'GET' && request.method !== 'HEAD') return response.writeHead(405).end();
  if(!request.url?.startsWith('/') || request.url.startsWith('//')) return response.writeHead(400).end();
  const send = (body) => response.end(request.method === 'HEAD' ? undefined : body);
  const { pathname, searchParams } = new URL(request.url,`http://${address}`);
  if (pathname === '/media-review') return send(page('Synthetic media review',`<p>These files are test patterns.</p><img src="${poster.path}" width="64" height="64" alt="Synthetic fallback"><ul>${[...model.renditions,...film.renditions,...floorPlan.renditions].map(file=>`<li><a href="${file.path}">${file.format.toUpperCase()} · ${file.bytes} bytes</a></li>`).join('')}</ul>`));
  const asset = media.get(pathname);
  if (asset) {
    response.setHeader('Content-Type',asset.mime);
    response.setHeader('Content-Length',asset.content.length);
    return send(asset.content);
  }
  const surface = pathname.startsWith('/catalogue/') ? pathname.slice('/catalogue/'.length) : '';
  if(surfaces.has(surface)) {
    const region = searchParams.get('region');
    const subtype = searchParams.get('subtype');
    const requested = sample.filter(item => (!region || item.region === region) && (!subtype || item.subtype === subtype));
    response.setHeader('Content-Type','application/json; charset=utf-8');
    return send(JSON.stringify({ items:filterSurface(defaultRollout,requested,surface) }));
  }
  if(pathname === '/' || pathname === '/studio') return send(page('Property portfolio and pilot pricing',
    `<p>Fictional projects for founder review. Prices are editable pilot hypotheses.</p><h2>Sample projects</h2><ul>${portfolio}</ul><h2>Packages</h2><ul>${pricing}<li>Enterprise · ${pilotScope.enterprise}</li></ul><p>Quoted separately ${pilotScope.separateCosts.join(', ')}.</p><h2>Production steps</h2><ol>${pilotScope.steps.map(step=>`<li>${step}</li>`).join('')}</ol><h2>Consultation</h2><p>Prepare the property type, target buyer, evidence and asset rights for a founder-led consultation.</p>`));
  const demo = studioDemos.find(item => pathname === `/studio/${item.slug}`);
  if(!demo) return response.writeHead(404).end('Review route unavailable');
  const plan = areas[demo.slug].map(([x,y,width,height],i) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="none" stroke="#153c62"/><text x="${x+7}" y="${y+15}" font-size="10">${i+1}</text>`).join('');
  return send(page(demo.title,`<p>${demo.focus}</p><figure><svg viewBox="0 0 148 115" width="500" height="388" role="img" aria-label="Illustrative ${demo.subtype} plan with three numbered zones">${plan}</svg><figcaption>Fictional layout study. Dimensions are illustrative.</figcaption></figure><h2>Project chapters</h2><ol>${demo.chapters.map(chapter=>`<li>${chapter}</li>`).join('')}</ol><p><a href="/studio">View scope and pilot pricing</a></p>`));
}).listen(43244,'127.0.0.1',()=>console.log(`Plotss architecture review http://${address}/studio`));
