import { expect, it, vi } from 'vitest';
import { chooseMedia, mediaLifetime, validateManifest, type MediaManifest } from '@/modules/media/manifest';

const manifest: MediaManifest = {
  id:'scene',version:'v1',propertyRef:'sample-warehouse',visibility:'public',rights:'Original teaching fixture',alt:'Three-dimensional sample approach',kind:'model',
  poster:{format:'webp',quality:'low',path:'/media/scene/v1/poster.webp',bytes:128,width:64,height:32},
  renditions:[{format:'glb',quality:'low',path:'/media/scene/v1/shape.glb',bytes:450}],
  coordinates:{axis:'Y-up',units:'m',origin:[0,0,0]},
  views:[{name:'Approach',position:[1,1,1],target:[0,0,0]}],
  hotspots:[{id:'gate',label:'Example gate',at:[0,0,0],measure:{value:0,unit:'m',source:'illustrative'}}],
};
const capabilities={activated:true,authorized:false,reducedMotion:false,constrained:true,supported:['glb'] as const};

it('requires activation, compatible formats and scope before exposing renditions',()=>{
  expect(validateManifest(manifest)).toBe(true);
  expect(chooseMedia(manifest,capabilities)?.format).toBe('glb');
  expect(chooseMedia(manifest,{...capabilities,activated:false})).toBe(manifest.poster);
  expect(chooseMedia(manifest,{...capabilities,reducedMotion:true})).toBe(manifest.poster);
  expect(chooseMedia(manifest,{...capabilities,supported:[]})).toBe(manifest.poster);
  expect(chooseMedia({...manifest,visibility:'private'},capabilities)).toBeNull();
  expect(validateManifest({...manifest,poster:{...manifest.poster,path:'/other/poster.webp'}})).toBe(false);
  expect(validateManifest({...manifest,coordinates:undefined})).toBe(false);
});

it('releases 20 resources exactly once and disposes a late result after cancellation',async()=>{
  const lifetime=mediaLifetime();
  const dispose=vi.fn();
  for(let i=0;i<20;i++) await lifetime.activate(async()=>({dispose}));
  lifetime.release(); lifetime.release();
  expect(dispose).toHaveBeenCalledTimes(20);
  const late=Promise.withResolvers<{dispose:()=>void}>();
  const attempt=lifetime.activate(()=>late.promise);
  lifetime.release();
  late.resolve({dispose});
  await expect(attempt).resolves.toBeNull();
  expect(dispose).toHaveBeenCalledTimes(21);
  await expect(lifetime.activate(async()=>{throw Error('Cannot decode');})).rejects.toThrow('Cannot decode');
  await expect(lifetime.activate(async()=>({dispose}))).resolves.toEqual({dispose});
  lifetime.release();
});
