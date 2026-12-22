'use client';
import { useUpload, useFileRef, FileInput, Msg } from '@/components/FilePicker.tsx';
import { startGroupFile, sendProposal, sendMilestone } from '@/lib/files/actions.ts';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function ProposalForm({ groupId, title, abstract }: { groupId: number; title: string; abstract: string }) {
  const { busy, msg, upload } = useUpload();
  const [plain, setPlain] = useState<{ error?: string; ok?: string }>({});
  const [sending, setSending] = useState(false);
  const router = useRouter();
  const file = useFileRef();
  return (
    <form className="grid gap-3" onSubmit={async (e) => {
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      const t = String(form.get('title') ?? ''), a = String(form.get('abstract') ?? '');
      const f = file.current?.files?.[0];
      setPlain({});
      if (f) {
        await upload(f, (x) => startGroupFile(groupId, x.name, x.size), (path, x) => sendProposal(groupId, t, a, path, x.name));
      } else {
        setSending(true);
        const r = await sendProposal(groupId, t, a, null, null);
        setSending(false); setPlain(r);
        if (r.ok) router.refresh();
      }
    }}>
      <label className="field"><span className="label">Project title</span><input name="title" className="input" required minLength={2} maxLength={200} defaultValue={title} /></label>
      <label className="field"><span className="label">Abstract <span className="font-normal text-muted">(what you will build and why, at least 20 characters)</span></span>
        <textarea name="abstract" className="input min-h-32 py-3" required minLength={20} maxLength={3000} defaultValue={abstract} /></label>
      <div className="field"><span className="label">Proposal document <span className="font-normal text-muted">(optional)</span></span><FileInput inputRef={file} /></div>
      <Msg m={msg} /><Msg m={plain} />
      <button type="submit" className="btn-primary justify-self-start" disabled={!!busy || sending}>{busy ?? (sending ? 'Sending…' : 'Send to supervisor')}</button>
    </form>
  );
}

export function MilestoneUpload({ groupId, milestoneId, again }: { groupId: number; milestoneId: number; again: boolean }) {
  const { busy, msg, upload } = useUpload();
  const file = useFileRef();
  return (
    <form className="grid gap-2" onSubmit={async (e) => {
      e.preventDefault();
      const ok = await upload(file.current?.files?.[0], (x) => startGroupFile(groupId, x.name, x.size), (path, x) => sendMilestone(groupId, milestoneId, path, x.name));
      if (ok && file.current) file.current.value = '';
    }}>
      <div className="flex flex-wrap items-start gap-3">
        <FileInput inputRef={file} required />
        <button type="submit" disabled={!!busy} className={again ? 'btn-ghost' : 'btn-primary'}>{busy ?? (again ? 'Send a new version' : 'Submit')}</button>
      </div>
      <Msg m={msg} />
    </form>
  );
}
