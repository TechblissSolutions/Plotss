import type { Locale } from '../catalogue/regions';

export type LocalNotice = Readonly<{
  id: string; template: 'lead-assigned' | 'visit-confirmed' | 'studio-renewal';
  accountId: string; assignmentRevision: number; locale: Locale; channel: 'mail-sink' | 'sms-double' | 'whatsapp-double' | 'push-double';
  purpose: 'operational' | 'marketing'; attempts: number; nextAttempt: number;
  state: 'queued' | 'delivered' | 'cancelled' | 'dead-letter';
}>;
export type NoticeScope = Readonly<{ accountId: string; assignmentRevision: number; enabled: boolean; consent: boolean; quietUntil: number | null }>;

export function queueLocalNotice(queue: readonly LocalNotice[], notice: LocalNotice) {
  return queue.some(row => row.id === notice.id) ? queue : [...queue, notice];
}

export async function deliverLocalNotice(notice: LocalNotice, scope: NoticeScope, now: number, send: (notice: Pick<LocalNotice,'id'|'template'|'locale'|'channel'|'accountId'>) => Promise<void>) {
  if (notice.state !== 'queued' || notice.nextAttempt > now) return notice;
  if (scope.accountId !== notice.accountId || scope.assignmentRevision !== notice.assignmentRevision || !scope.enabled ||
      (notice.purpose === 'marketing' && !scope.consent)) return { ...notice, state:'cancelled' } as const;
  if (scope.quietUntil !== null && scope.quietUntil > now) return { ...notice, nextAttempt:scope.quietUntil };
  const attempts = notice.attempts + 1;
  try {
    const { id, template, locale, channel, accountId } = notice;
    await send({id,template,locale,channel,accountId});
    return {...notice,attempts,state:'delivered'} as const;
  } catch {
    return attempts >= 3 ? {...notice,attempts,state:'dead-letter'} as const
      : {...notice,attempts,nextAttempt:now+Math.min(15 * 60_000, 60_000 * attempts)};
  }
}
