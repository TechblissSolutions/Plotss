import type { QuestionId } from './enquiry-questions';

export type EnquiryContinuation = {
  note: string;
  customNote: string;
  generated?: string;
  questions: QuestionId[];
  reviewed: QuestionId[];
  type: 'callback' | 'visit';
  dates?: { date: string; start: string; end: string };
};

export const continuationStorageKey = 'plotss-enquiry-continuation';
export const continuationMinutes = 10;
type TabContinuation = { slug: string; key?: string };

export function readTabContinuation(): TabContinuation | undefined {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(continuationStorageKey) ?? 'null');
    if (!value || typeof value !== 'object' || !('slug' in value) || typeof value.slug !== 'string' || !value.slug) return;
    return { slug: value.slug, ...('key' in value && typeof value.key === 'string' && { key: value.key }) };
  } catch { return undefined; }
}

export function removeTabContinuation(): string | undefined {
  try {
    const saved = readTabContinuation();
    sessionStorage.removeItem(continuationStorageKey);
    return saved?.key;
  } catch { return undefined; }
}
