import { expect, it, vi } from 'vitest';
import { applySandboxEvent, settlementAccess, type Invoice, type LedgerEvent } from '@/modules/billing/sandbox';
import { advanceCrmLead, pipelineSummary, type CrmLead } from '@/modules/crm/pipeline';
import { deliverLocalNotice, queueLocalNotice, type LocalNotice } from '@/modules/notifications/local-outbox';
import { reviewPlacement } from '@/modules/advertising/sandbox';
import { defaultRollout } from '@/modules/catalogue/rollout';

const minor = (amount: number) => ({ minor:BigInt(amount),currency:'AED' } as const);
const invoice:Invoice={ id:'trial',quoteRevision:2,currency:'AED',lines:[{kind:'setup',description:'Trial setup',amount:minor(500)},{kind:'service',description:'Trial service',amount:minor(100)}],
  captured:BigInt(0),returned:BigInt(0),sequence:0,cancelled:false,renewal:false,events:[] };
const payment = (sequence:number,amount:number):LedgerEvent => ({id:`event-${sequence}`,sequence,quoteRevision:2,kind:'installment',amount:minor(amount)});
function commit(state:Invoice,event:LedgerEvent) {
  const result=applySandboxEvent(state,event);
  if(!result.ok) throw Error(result.error);
  return result.invoice;
}

it('handles exact sandbox installments, duplicate and reordered events, refunds, credits and cancellations',()=>{
  const one=payment(1,150), two=payment(2,450);
  expect(applySandboxEvent(invoice,two)).toEqual({ok:false,error:'order'});
  const partial=commit(invoice,one);
  expect(settlementAccess(partial)).toBe(false);
  expect(applySandboxEvent(partial,one)).toEqual({ok:true,duplicate:true,invoice:partial});
  expect(applySandboxEvent(partial,{...one,kind:'installment',amount:minor(5)})).toEqual({ok:false,error:'conflict'});
  expect(applySandboxEvent(partial,{...two,quoteRevision:1})).toEqual({ok:false,error:'quote-revision'});
  const settled=commit(partial,two);
  expect(settlementAccess(settled)).toBe(true);
  expect(applySandboxEvent(settled,{...payment(3,601),kind:'refund',amount:minor(601)})).toEqual({ok:false,error:'limit'});
  const credited=commit(settled,{id:'credit',sequence:3,quoteRevision:2,kind:'credit',amount:minor(25)});
  expect(settlementAccess(credited)).toBe(false);
  expect(applySandboxEvent(credited,{id:'renew',sequence:4,quoteRevision:2,kind:'renewal'})).toEqual({ok:false,error:'unsettled'});
  const cancelled=commit(credited,{id:'stop',sequence:4,quoteRevision:2,kind:'cancelled'});
  expect(settlementAccess(cancelled)).toBe(false);
});

it('rejects revoked and unrelated staff, guards assignment races and separates Studio lead counts',()=>{
  const lead:CrmLead={id:'lead-a',agencyId:'a',source:'marketplace',assigneeId:'staff-a',revision:1,stage:'open',nextActionAt:null,outcomeReason:null,recentEvent:null};
  const staff={id:'staff-a',agencyId:'a',active:true,owner:false};
  const command={id:'contact',revision:1,stage:'contacted',nextActionAt:'2026-12-27T14:00:00Z'} as const;
  expect(advanceCrmLead(lead,{...staff,agencyId:'b'},command)).toEqual({ok:false,error:'denied'});
  expect(advanceCrmLead(lead,{...staff,active:false},command)).toEqual({ok:false,error:'denied'});
  const result=advanceCrmLead(lead,staff,command);
  if(!result.ok) throw Error(result.error);
  expect(advanceCrmLead(result.lead,staff,command)).toMatchObject({ok:true,duplicate:true});
  expect(advanceCrmLead(result.lead,staff,{...command,id:'conflicting'})).toEqual({ok:false,error:'conflict'});
  expect(advanceCrmLead(result.lead,staff,{...command,id:'loss',revision:2,stage:'lost'})).toEqual({ok:false,error:'invalid'});
  expect(pipelineSummary([result.lead,{...lead,id:'studio',source:'studio'}],'marketplace','staff-a')).toMatchObject({total:1,counts:{contacted:1}});
});

it('deduplicates the local outbox and obeys revised recipient, quiet hours, opt-out and retry limits',async()=>{
  const notice:LocalNotice={id:'lead-1',template:'lead-assigned',accountId:'a',assignmentRevision:3,locale:'en-IN',channel:'mail-sink',purpose:'operational',attempts:0,nextAttempt:0,state:'queued'};
  const scope={accountId:'a',assignmentRevision:3,enabled:true,consent:false,quietUntil:null};
  const send=vi.fn().mockRejectedValue(new Error('Synthetic sink offline'));
  expect(queueLocalNotice(queueLocalNotice([],notice),notice)).toHaveLength(1);
  expect((await deliverLocalNotice(notice,{...scope,assignmentRevision:4},0,send)).state).toBe('cancelled');
  expect((await deliverLocalNotice({...notice,purpose:'marketing'},scope,0,send)).state).toBe('cancelled');
  expect((await deliverLocalNotice(notice,{...scope,quietUntil:1000},0,send)).nextAttempt).toBe(1000);
  const first=await deliverLocalNotice(notice,scope,0,send);
  const second=await deliverLocalNotice(first,scope,first.nextAttempt,send);
  const third=await deliverLocalNotice(second,scope,second.nextAttempt,send);
  expect(third.state).toBe('dead-letter');
  const recovered=await deliverLocalNotice({...third,state:'queued',attempts:0},scope,third.nextAttempt,vi.fn().mockResolvedValue(undefined));
  expect(recovered.state).toBe('delivered');
  expect(send.mock.calls[0][0]).not.toHaveProperty('purpose');
});

it('keeps organic rank and evidence identical while enforcing simulated sponsorship rules',()=>{
  const results=[{id:'one',region:'IN',subtype:'warehouse',product:'marketplace',expiresAt:30,available:true,evidence:'public facts',score:5}] as const;
  const campaign={id:'campaign',offerId:'one',context:'warehouse',approved:true,from:0,until:25,budgetMinor:10,impressionMinor:10,perSessionLimit:1};
  const withAd=reviewPlacement(defaultRollout,results,campaign,'warehouse',10,'session','e1',[]);
  expect(withAd.organic).toBe(results);
  expect(withAd.sponsored?.label).toBe('Sponsored placement');
  for(const after of [reviewPlacement(defaultRollout,results,campaign,'warehouse',10,'session','e2',[withAd.event!]),
    reviewPlacement(defaultRollout,results,campaign,'warehouse',29,'session','e2',[]),
    reviewPlacement(defaultRollout,results,{...campaign,approved:false},'warehouse',10,'session','e2',[])]) {
    expect(after.organic).toBe(results);
    expect(after.sponsored).toBeNull();
  }
});
