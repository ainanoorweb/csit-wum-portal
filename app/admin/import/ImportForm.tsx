'use client';
import { useActionState, useState } from 'react';
import { checkImport, saveImport, type ImportState } from '@/lib/admin/import.ts';
import { SubmitButton } from '@/components/SubmitButton.tsx';

export function ImportForm() {
  const [checked, check] = useActionState<ImportState, FormData>(checkImport, undefined);
  const [saved, save] = useActionState<ImportState, FormData>(saveImport, undefined);
  const [file, setFile] = useState<File | null>(null);
  const [sure, setSure] = useState(false);
  const fileForm = (fd: FormData) => { if (file) fd.set('file', file); return fd; };
  const state = saved ?? checked;
  const changes = checked?.rows?.filter((r) => r.now !== r.file) ?? [];

  return (
    <div className="grid gap-4">
      <form action={(fd) => check(fileForm(fd))} className="card grid gap-3">
        <label className="label" htmlFor="file">1. Choose the workbook</label>
        <input id="file" type="file" required accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => { setFile(e.target.files?.[0] ?? null); setSure(false); }}
          className="text-sm file:mr-3 file:rounded-full file:border-0 file:bg-sunk file:px-3 file:py-1.5 file:font-semibold" />
        <SubmitButton busy="Checking…" disabled={!file} className="btn-primary justify-self-start">Check the file</SubmitButton>
      </form>

      {state?.error && <p className="alert-error" role="alert">{state.error}</p>}

      {!!state?.problems?.length && (
        <div className="card p-0">
          <p className="alert-error m-4">Nothing was saved. Fix {state.problems.length === 1 ? 'this problem' : `these ${state.problems.length}${state.problems.length === 200 ? '+' : ''} problems`} in the file and check it again.</p>
          <div className="max-h-[28rem] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-white text-left text-muted"><tr className="border-b border-line"><th className="px-5 py-2 font-semibold">Sheet</th><th className="px-3 py-2 font-semibold">Row</th><th className="px-5 py-2 font-semibold">Problem</th></tr></thead>
              <tbody className="divide-y divide-line">{state.problems.map((p, i) => <tr key={i}><td className="px-5 py-2 font-semibold">{p.sheet}</td><td className="px-3 py-2 tabular-nums">{p.row || '-'}</td><td className="px-5 py-2">{p.problem}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
      )}

      {checked?.stage === 'checked' && saved?.stage !== 'saved' && (
        <form action={(fd) => save(fileForm(fd))} className="card grid gap-4">
          <h2 className="font-bold">2. Preview: no problems found</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-muted"><tr className="border-b border-line"><th className="py-2 font-semibold">Sheet</th><th className="py-2 text-right font-semibold">Now in the portal</th><th className="py-2 text-right font-semibold">In the file</th></tr></thead>
            <tbody className="divide-y divide-line">{checked.rows!.map((r) => (
              <tr key={r.sheet} className={r.now !== r.file ? 'bg-yellow-tint' : ''}><td className="py-1.5">{r.sheet}</td><td className="py-1.5 text-right tabular-nums">{r.now}</td><td className="py-1.5 text-right font-semibold tabular-nums">{r.file}</td></tr>
            ))}</tbody>
          </table>
          <p className="text-sm text-muted">{changes.length ? `${changes.length} sheet(s) have a different number of rows (highlighted).` : 'Same number of rows in every sheet. Changed values inside rows will still be saved.'}</p>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} className="mt-1 size-4 accent-blue" />
            I want to replace the portal&apos;s data with this file. Rows not in the file will be removed.</label>
          <SubmitButton busy="Saving everything…" disabled={!sure || !file} className="btn-primary justify-self-start">3. Save everything</SubmitButton>
        </form>
      )}

      {saved?.stage === 'saved' && (
        <div className="card">
          <p className="alert-ok" role="status">Saved. The portal now has the data from the file.</p>
          <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">{saved.rows!.map((r) => <li key={r.sheet} className="flex justify-between"><span>{r.sheet}</span><b className="tabular-nums">{r.now}</b></li>)}</ul>
        </div>
      )}
    </div>
  );
}
