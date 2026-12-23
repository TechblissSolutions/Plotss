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

export function removeTabContinuation(): string | undefined {
  try {
    const saved = sessionStorage.getItem(continuationStorageKey);
    sessionStorage.removeItem(continuationStorageKey);
    const key: unknown = saved && JSON.parse(saved)?.key;
    return typeof key === 'string' ? key : undefined;
  } catch { return undefined; }
}
