import type { Currency, Money } from '../catalogue/regions';

export type Invoice = Readonly<{
  id: string;
  quoteRevision: number;
  currency: Currency;
  lines: readonly { kind: 'setup' | 'service'; description: string; amount: Money }[];
  captured: bigint;
  returned: bigint;
  sequence: number;
  cancelled: boolean;
  renewal: boolean;
  events: readonly LedgerEvent[];
}>;
export type LedgerEvent = Readonly<{
  id: string; sequence: number; quoteRevision: number;
} & ({ kind: 'installment' | 'refund' | 'credit'; amount: Money } | { kind: 'failed' | 'cancelled' | 'renewal' })>;

export function invoiceTotal(invoice: Invoice) {
  if (!invoice.lines.length || invoice.lines.some(line => line.amount.currency !== invoice.currency || line.amount.minor < BigInt(0))) return null;
  return invoice.lines.reduce((sum,line) => sum + line.amount.minor, BigInt(0));
}

export function applySandboxEvent(invoice: Invoice, event: LedgerEvent) {
  const total = invoiceTotal(invoice);
  if (total === null || !event.id.trim() || !Number.isSafeInteger(event.sequence)) return { ok:false, error:'invalid' } as const;
  const repeated = invoice.events.find(previous => previous.id === event.id);
  if (repeated) {
    const sameAmount = 'amount' in repeated && 'amount' in event
      ? repeated.amount.currency === event.amount.currency && repeated.amount.minor === event.amount.minor
      : !('amount' in repeated) && !('amount' in event);
    return repeated.kind === event.kind && repeated.sequence === event.sequence && repeated.quoteRevision === event.quoteRevision && sameAmount
      ? { ok:true, duplicate:true, invoice } as const : { ok:false, error:'conflict' } as const;
  }
  if (event.quoteRevision !== invoice.quoteRevision) return {ok:false,error:'quote-revision'} as const;
  if (event.sequence !== invoice.sequence + 1) return {ok:false,error:'order'} as const;
  if ('amount' in event && (event.amount.currency !== invoice.currency || event.amount.minor <= BigInt(0))) return {ok:false,error:'invalid'} as const;

  let { captured, returned, cancelled, renewal } = invoice;
  if (event.kind === 'installment') {
    if (cancelled || captured + event.amount.minor > total) return {ok:false,error:'limit'} as const;
    captured += event.amount.minor;
  }
  if (event.kind === 'refund' || event.kind === 'credit') {
    if (returned + event.amount.minor > captured) return {ok:false,error:'limit'} as const;
    returned += event.amount.minor;
  }
  if (event.kind === 'cancelled') cancelled = true;
  if (event.kind === 'renewal') {
    if (cancelled || renewal || captured - returned !== total) return {ok:false,error:'unsettled'} as const;
    renewal = true;
  }
  return {ok:true,duplicate:false,invoice:{...invoice,captured,returned,cancelled,renewal,sequence:event.sequence,events:[...invoice.events,event]}} as const;
}

export function settlementAccess(invoice: Invoice) {
  const total = invoiceTotal(invoice);
  return total !== null && total > BigInt(0) && !invoice.cancelled && invoice.captured - invoice.returned === total;
}
