import { describe, expect, it } from 'vitest';
import { changeStudioProject, studioRole, type StudioProject, type ProjectAction } from '@/modules/studio/projects';
import { miniSiteAccess, miniSiteBlocks, validMiniSiteSlug, type MiniSite } from '@/modules/studio/mini-sites';

const project: StudioProject = { id:'p1',tenantId:'agency-a',subtype:'villa',client:'client-a',producer:'producer-a',reviewer:'reviewer-a',
  stage:'brief',revision:0,assetRevision:0,approvedAssetRevision:null,renewals:0,events:[] };
const actor = (role: 'client'|'producer'|'reviewer') => ({ accountId:`${role}-a`,tenantId:'agency-a' });
const at = new Date('2026-12-26T08:00:00Z');
const send = (p:StudioProject,role:Parameters<typeof actor>[0],action:ProjectAction,assetRevision?:number) =>
  changeStudioProject(p,actor(role),{id:`e${p.revision}`,action,revision:p.revision,assetRevision},at);
function next(...args:Parameters<typeof send>) {
  const result=send(...args);
  if(!result.ok) throw Error(result.error);
  return result.project;
}

describe('Studio local domain',()=>{
  it('scopes role and prevents cross-tenant reads, unauthorized quotes and pending deposits from granting approval',()=>{
    expect(studioRole(project,{ accountId:'client-a',tenantId:'agency-b' })).toBeNull();
    expect(studioRole(project,{ accountId:'client-b',tenantId:'agency-a' })).toBeNull();
    expect(send(project,'client','quote')).toEqual({ok:false,error:'denied'});
    expect(send(project,'reviewer','approve',0)).toEqual({ok:false,error:'invalid-stage'});
    expect(send(project,'client','cancel')).toMatchObject({ok:true,project:{stage:'cancelled'}});
  });
  it('stores versioned transitions, keeps retries idempotent and rejects a prior asset revision',()=>{
    const quote = next(project,'producer','quote');
    expect(changeStudioProject(quote,actor('producer'),{id:'e0',action:'quote',revision:0},at)).toEqual({ok:true,duplicate:true,project:quote});
    const funded=next(next(quote,'client','accept'),'producer','record-test-deposit');
    expect(send(funded,'producer','request-review')).toEqual({ok:false,error:'invalid-stage'});
    const first=next(next(funded,'producer','attach-assets'),'producer','request-review');
    const revised=next(next(next(first,'reviewer','request-revision'),'producer','attach-assets'),'producer','request-review');
    expect(send(revised,'reviewer','approve',1)).toEqual({ok:false,error:'stale-asset'});
    const approved=next(revised,'reviewer','approve',2);
    const delivered=next(approved,'producer','deliver');
    expect(next(delivered,'client','renew').renewals).toBe(1);
    expect(delivered.events.at(-2)?.assetRevision).toBe(2);
  });
  it('denies stale or unrelated previews and keeps domain and missing assets outside publication',()=>{
    const site:MiniSite={ projectId:'p1',slug:'villa-a',theme:'editorial',revision:2,publishedRevision:null,publicAllowed:false,
      domain:{hostname:'preview.example.test',state:'pending'},blocks:[{kind:'media',label:'Tour',assetId:'test-film'}] };
    expect(miniSiteAccess(site,project,actor('client'),2)).toBe('private-preview');
    expect(miniSiteAccess(site,project,actor('client'),1)).toBe('denied');
    expect(miniSiteAccess(site,project,{accountId:'client-a',tenantId:'agency-b'},2)).toBe('denied');
    expect(miniSiteAccess(site,project)).toBe('denied');
    expect(validMiniSiteSlug(site.slug,[site.slug])).toBe(false);
    expect(validMiniSiteSlug('new-villa',[])).toBe(true);
    expect(miniSiteBlocks(site,[])[0].fallback).toBe(true);
    expect(miniSiteBlocks(site,['test-film'])[0].fallback).toBe(false);
  });
});
