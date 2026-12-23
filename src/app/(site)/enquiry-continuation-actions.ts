'use server';

import { randomUUID } from 'node:crypto';
import { getLiveListings } from '@/lib/db/listings';
import { getSession } from '@/lib/session';
import { clerkRuntime } from '@/lib/identity/runtime';
import { normalizeUuid } from '@/lib/identity/contract';
import { createLegacySessionClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { questionEntry } from '@/lib/enquiry-questions';
import { continuationMinutes, type EnquiryContinuation } from '@/lib/enquiry-continuation';

type Entry = { listing: string; actor: string; session: string; draft: EnquiryContinuation; expires: number; timer: NodeJS.Timeout };
const runtime = globalThis as typeof globalThis & { plotssEnquiryContinuations?: Map<string, Entry> };
const entries = runtime.plotssEnquiryContinuations ??= new Map();

function remove(key: string) {
  const entry = entries.get(key);
  if (entry) clearTimeout(entry.timer);
  entries.delete(key);
}

async function buyer() {
  if (!isSupabaseConfigured || clerkRuntime()) return null;
  const actor = await getSession();
  if (!actor?.canBuy || actor.isAdmin) return null;
  const supabase = await createLegacySessionClient();
  const { data, error } = await supabase.auth.getClaims();
  const session = !error && data?.claims.sub === actor.id && normalizeUuid(data.claims.session_id);
  return session ? { actor, session } : null;
}

function cleanDraft(value: EnquiryContinuation): EnquiryContinuation | null {
  if (!value || (value.type !== 'callback' && value.type !== 'visit')) return null;
  const validText = (text: unknown) => typeof text === 'string' && text.length <= 1000;
  const validIds = (ids: unknown): ids is EnquiryContinuation['questions'] =>
    Array.isArray(ids) && ids.length <= 36 && ids.every(id => typeof id === 'string' && questionEntry(id));
  if (!validText(value.note) || !validText(value.customNote) || (value.generated !== undefined && !validText(value.generated)) ||
    !validIds(value.questions) || !validIds(value.reviewed) || (!value.note.trim() && !value.questions.length)) return null;
  const dates = value.type === 'visit' ? value.dates : undefined;
  if (dates && (typeof dates.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dates.date) ||
    typeof dates.start !== 'string' || typeof dates.end !== 'string' || !/^\d{2}:\d{2}$/.test(dates.start) || !/^\d{2}:\d{2}$/.test(dates.end))) return null;
  return { note: value.note, customNote: value.customNote, generated: value.generated, questions: [...new Set(value.questions)],
    reviewed: [...new Set(value.reviewed)], type: value.type, ...(dates && { dates: { date: dates.date, start: dates.start, end: dates.end } }) };
}

export async function holdEnquiryForSignIn(listing: string, value: EnquiryContinuation) {
  const id = normalizeUuid(listing);
  const draft = cleanDraft(value);
  if (!id || !draft) return null;
  const identity = await buyer();
  if (!identity || !(await getLiveListings(undefined, [id]))[0]) return null;
  if (entries.size >= 128 || [...entries.values()].filter(entry => entry.actor === identity.actor.id).length >= 4) return null;
  const key = randomUUID();
  const duration = continuationMinutes * 60_000;
  const timer = setTimeout(() => remove(key), duration).unref();
  entries.set(key, { draft, listing: id, session: identity.session, actor: identity.actor.id, expires: Date.now() + duration, timer });
  return key;
}

export async function continueEnquiry(key: string, purpose: 'locate' | 'consume' | 'discard', listing?: string) {
  if (!normalizeUuid(key) || !['locate', 'consume', 'discard'].includes(purpose)) return null;
  const entry = entries.get(key);
  if (!entry) return null;
  if (entry.expires <= Date.now()) { remove(key); return null; }
  const identity = await buyer();
  if (!identity || entry.actor !== identity.actor.id || entry.session !== identity.session) {
    remove(key);
    return null;
  }
  if (purpose === 'discard') { remove(key); return null; }
  if (!identity.actor.isOnboarded || (purpose === 'consume' && listing !== entry.listing)) return null;
  const [offer] = await getLiveListings(undefined, [entry.listing]);
  if (!offer) { remove(key); return null; }
  if (entries.get(key) !== entry || entry.expires <= Date.now()) return null;
  if (purpose === 'locate') return { slug: offer.slug, draft: null };
  remove(key);
  return { slug: offer.slug, draft: entry.draft };
}
