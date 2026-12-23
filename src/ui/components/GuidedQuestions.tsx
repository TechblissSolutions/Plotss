'use client';

import { useState } from 'react';
import { ClipboardList, FileText, Ruler, Truck, Wallet, Zap } from 'lucide-react';
import { guidedQuestions, questionCategories, type QuestionContext, type QuestionId } from '@/lib/enquiry-questions';

const icons = { measure: Ruler, documents: FileText, access: Truck, services: Zap, money: Wallet };

export function GuidedQuestions({ context, selected, select }: {
  context: QuestionContext; selected: QuestionId[]; select: (ids: QuestionId[]) => void;
}) {
  const questions = guidedQuestions(context);
  const [filter, setFilter] = useState<'all' | 'recommended' | keyof typeof questionCategories>('all');
  const visible = questions.filter(question => filter === 'all' || (filter === 'recommended' ? question.recommended : filter === question.icon));
  const recommended = visible.filter(question => question.recommended);
  const additional = visible.filter(question => !question.recommended);
  function option({ id, title, icon, text, answer, why }: (typeof questions)[number]) {
    const Icon = icons[icon];
    const picked = selected.includes(id);
    return <label key={id} className="flex min-h-11 cursor-pointer items-start gap-2 rounded-sm border border-line bg-white p-2.5 has-checked:border-trust">
      <input type="checkbox" className="mt-1 size-4 shrink-0 accent-trust" aria-label={title} checked={picked}
        onChange={() => select(picked ? selected.filter(item => item !== id) : [...selected, id])} />
      <span className="min-w-0 space-y-1 text-sm">
        <strong className="flex flex-wrap items-center gap-1.5"><Icon size={15} aria-hidden />{title}</strong>
        <span className="block">{text}</span>
        {answer && <span className="block text-stone">Reported: {answer}. Select to reconfirm.</span>}
        {why && <span className="block font-semibold text-clay">{why}</span>}
      </span>
    </label>;
  }
  return <fieldset className="min-w-0 space-y-3 rounded-md border border-line bg-ivory p-3">
    <legend className="px-1 text-sm font-bold text-graphite"><ClipboardList size={16} aria-hidden className="mr-1 inline" /> Guided questions</legend>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-semibold" role="status">{selected.length} selected</p>
      <button type="button" className="market-secondary" disabled={!selected.length} onClick={() => select([])}>Clear selection</button>
    </div>
    <label className="market-label">Question category
      <select className="market-field" value={filter} onChange={event => setFilter(event.target.value as typeof filter)}>
        <option value="all">All questions</option><option value="recommended">Recommended only</option>
        {Object.entries(questionCategories).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <div className="grid max-h-96 gap-2 overflow-y-auto p-1" tabIndex={0} role="group" aria-label="Property questions">
      {!!recommended.length && <><p className="font-bold">Recommended</p>{recommended.map(option)}</>}
      {!!additional.length && <><p className="font-bold">More questions</p>{additional.map(option)}</>}
      {!visible.length && <p className="text-sm text-stone">No questions in this category.</p>}
    </div>
    {selected.length > 0 && <ul className="flex flex-wrap gap-1.5" aria-label="Selected questions">
      {questions.filter(question => selected.includes(question.id)).map(({ id, title }) =>
        <li key={id}><button type="button" className="market-secondary text-xs" aria-label={`Remove ${title}`} onClick={() => select(selected.filter(item => item !== id))}>{title} ×</button></li>)}
    </ul>}
  </fieldset>;
}
