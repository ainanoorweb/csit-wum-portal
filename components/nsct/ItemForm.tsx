'use client';
import { useActionState } from 'react';
import { saveItem, type ItemState } from '@/lib/nsct/actions.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';
import { SKILLS } from '@/lib/nsct/facts.ts';

export type BankItem = { id: string; topic_id: string; difficulty: number; skill: string; stem: string; code: string | null;
  option_a: string; option_b: string; option_c: string; option_d: string; answer: string; explanation: string; status: string; updated_by: string | null };

// add or edit one question (the database checks the teacher or HOD role again)
export function ItemForm({ item, topics, defaultTopic }: { item?: BankItem; topics: { id: string; title: string }[]; defaultTopic?: string }) {
  const [state, action] = useActionState<ItemState, FormData>(saveItem, undefined);
  return (
    <form action={action} className="grid gap-3">
      {item && <input type="hidden" name="id" value={item.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="field sm:col-span-3"><span className="label">Topic</span>
          <select name="topic_id" className="input" defaultValue={item?.topic_id ?? defaultTopic}>{topics.map((t) => <option key={t.id} value={t.id}>{t.id} · {t.title}</option>)}</select></label>
        <label className="field"><span className="label">Level</span>
          <select name="difficulty" className="input" defaultValue={item?.difficulty ?? 2}><option value="1">Easy</option><option value="2">Moderate</option><option value="3">Hard</option></select></label>
        <label className="field"><span className="label">Thinking skill</span>
          <select name="skill" className="input" defaultValue={item?.skill ?? 'understand'}>{SKILLS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
        <label className="field"><span className="label">Status</span>
          <select name="status" className="input" defaultValue={item?.status ?? 'active'}><option value="active">Active</option><option value="retired">Retired (hidden)</option></select></label>
      </div>
      <label className="field"><span className="label">Question</span><textarea name="stem" required maxLength={2000} className="input min-h-24 py-3" defaultValue={item?.stem} /></label>
      <label className="field"><span className="label">Code (optional)</span><textarea name="code" maxLength={3000} className="input min-h-20 py-3 font-mono text-sm" defaultValue={item?.code ?? ''} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        {(['a', 'b', 'c', 'd'] as const).map((l) => (
          <label key={l} className="field"><span className="label">Option {l.toUpperCase()}</span>
            <input name={`option_${l}`} required maxLength={500} className="input" defaultValue={item?.[`option_${l}`]} /></label>
        ))}
      </div>
      <fieldset className="flex flex-wrap items-center gap-3"><legend className="label mb-1">Right answer</legend>
        {['A', 'B', 'C', 'D'].map((l) => <label key={l} className="flex items-center gap-1.5"><input type="radio" name="answer" value={l} required defaultChecked={item?.answer === l} className="size-4" />{l}</label>)}
      </fieldset>
      <label className="field"><span className="label">Explanation (shown after answering)</span><textarea name="explanation" required maxLength={2000} className="input min-h-20 py-3" defaultValue={item?.explanation} /></label>
      {state?.error && <p className="alert-error">{state.error}</p>}
      {state?.ok && <p className="alert-ok">{state.ok}</p>}
      <SubmitButton busy="Saving…" className="btn-primary justify-self-start">{item ? 'Save changes' : 'Add question'}</SubmitButton>
    </form>
  );
}
