'use client';
import { useActionState, useEffect, useRef } from 'react';
import { saveRecord, enrol, unenrol, setLoginActive, createLogin, type ActionState } from '@/lib/admin/actions.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';

export type Field = { name: string; label: string; type?: 'text' | 'number' | 'email' | 'select'; options?: { value: string; label: string }[]; required?: boolean; wide?: boolean };
const Msg = ({ s }: { s: ActionState }) => <>{s?.error && <p className="alert-error" role="alert">{s.error}</p>}{s?.ok && <p className="alert-ok" role="status">{s.ok}</p>}</>;

export function RecordForm({ table, fields, record, keyField }: { table: string; fields: Field[]; record?: Record<string, unknown>; keyField: string }) {
  const [state, action] = useActionState<ActionState, FormData>(saveRecord, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.ok && !record) ref.current?.reset(); }, [state, record]);
  return (
    <form ref={ref} action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <input type="hidden" name="_table" value={table} />
      <input type="hidden" name="_mode" value={record ? 'edit' : 'new'} />
      {record && <input type="hidden" name="_id" value={String(record[keyField])} />}
      {fields.map((f) => (
        <label key={f.name} className={`field ${f.wide ? 'sm:col-span-2' : ''}`}>
          <span className="label">{f.label}{f.required === false && <span className="font-normal text-muted"> (optional)</span>}</span>
          {f.type === 'select' ? (
            <select name={f.name} className="input" defaultValue={String(record?.[f.name] ?? f.options?.[0]?.value ?? '')}>
              {f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ) : (
            <input name={f.name} type={f.type ?? 'text'} className="input" defaultValue={record?.[f.name] == null ? '' : String(record[f.name])}
              required={f.required !== false} readOnly={!!record && f.name === keyField} aria-readonly={!!record && f.name === keyField} />
          )}
        </label>
      ))}
      <div className="grid gap-2 sm:col-span-2 lg:col-span-4"><Msg s={state} />
        <SubmitButton busy="Saving…" className="btn-primary justify-self-start">{record ? 'Save changes' : 'Add'}</SubmitButton></div>
    </form>
  );
}

export function EnrolForm({ sectionId, students }: { sectionId: string; students: { reg_no: string; name: string }[] }) {
  const [state, action] = useActionState<ActionState, FormData>(enrol, undefined);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="section_id" value={sectionId} />
      <label className="field min-w-56 flex-1"><span className="label">Add a student</span>
        <select name="reg_no" className="input" defaultValue=""><option value="">Choose…</option>{students.map((s) => <option key={s.reg_no} value={s.reg_no}>{s.reg_no} · {s.name}</option>)}</select></label>
      <SubmitButton busy="Adding…" className="btn-primary">Add to class</SubmitButton>
      <div className="w-full"><Msg s={state} /></div>
    </form>
  );
}

export function UnenrolButton({ sectionId, regNo }: { sectionId: string; regNo: string }) {
  const [state, action] = useActionState<ActionState, FormData>(unenrol, undefined);
  return (
    <form action={action} onSubmit={(e) => { if (!confirm(`Remove ${regNo} from this class?`)) e.preventDefault(); }}>
      <input type="hidden" name="section_id" value={sectionId} /><input type="hidden" name="reg_no" value={regNo} />
      <SubmitButton busy="…" className="text-sm font-semibold text-danger hover:underline">Remove</SubmitButton>
      {state?.error && <p className="mt-1 max-w-xs text-xs text-danger">{state.error}</p>}
    </form>
  );
}

export function LoginToggle({ userId, active }: { userId: string; active: boolean }) {
  const [state, action] = useActionState<ActionState, FormData>(setLoginActive, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="user_id" value={userId} /><input type="hidden" name="active" value={String(!active)} />
      <SubmitButton busy="…" className={`text-sm font-semibold hover:underline ${active ? 'text-danger' : 'text-ok'}`}>{active ? 'Turn off' : 'Turn on'}</SubmitButton>
      {state?.error && <p className="mt-1 text-xs text-danger">{state.error}</p>}
    </form>
  );
}

export function CreateLoginForm({ enabled }: { enabled: boolean }) {
  const [state, action] = useActionState<ActionState, FormData>(createLogin, undefined);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-3">
      <label className="field"><span className="label">Role</span>
        <select name="role" className="input" defaultValue="student"><option value="student">Student</option><option value="teacher">Teacher</option><option value="admin">HOD / Admin</option></select></label>
      <label className="field"><span className="label">Reg no or employee ID</span><input name="link" className="input" placeholder="BSCS-F24-002 or T-02" /></label>
      <label className="field"><span className="label">Email <span className="font-normal text-muted">(admins only)</span></span><input name="email" type="email" className="input" /></label>
      <div className="grid gap-2 sm:col-span-3">
        {!enabled && <p className="alert-error">Creating accounts needs the Supabase secret key on the server. Until it is added, accounts can be created in the Supabase dashboard.</p>}
        <Msg s={state} />
        {state?.secret && <p className="rounded-xl border-2 border-dashed border-ink bg-yellow-tint px-4 py-3 font-mono text-lg tracking-wider select-all">{state.secret}</p>}
        <SubmitButton busy="Creating…" disabled={!enabled} className="btn-primary justify-self-start">Create account</SubmitButton>
      </div>
    </form>
  );
}
