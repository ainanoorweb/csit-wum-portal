import { PageTitle } from '@/components/PortalShell.tsx';
import { ImportForm } from './ImportForm.tsx';

export const metadata = { title: 'Import data' };

export default function ImportPage() {
  return (
    <>
      <PageTitle kicker="Import data" title="Import the workbook">
        Upload the department workbook. It is checked first; nothing changes until you press Save. Then everything is saved, or nothing.
      </PageTitle>
      <div className="grid gap-6 lg:grid-cols-[1fr_18rem] lg:items-start">
        <ImportForm />
        <aside className="card grid gap-3 text-sm">
          <h2 className="font-bold">Before you start</h2>
          <a className="btn-ghost" href="/admin/import/template">Download the blank template</a>
          <p>Fill in every sheet. Each sheet&apos;s first row must be the column names, as in the template. The READ_ME sheet explains every column.</p>
          <p>The file replaces the term&apos;s data: rows in the file are added or updated, rows missing from the file are removed. Login accounts stay.</p>
          <p>Up to 5 MB, .xlsx only. Use only real student data with the department&apos;s permission.</p>
        </aside>
      </div>
    </>
  );
}
