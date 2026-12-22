// File rules shared by the browser (quick feedback) and the server (the real check).
export const BUCKET = 'portal-files';
export const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB, also set on the storage bucket

const PK = [0x50, 0x4b, 0x03, 0x04]; // DOCX, PPTX, XLSX and ZIP are all zip files
export const FILE_TYPES: Record<string, { mime: string; magic: number[] }> = {
  pdf: { mime: 'application/pdf', magic: [0x25, 0x50, 0x44, 0x46] }, // %PDF
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', magic: PK },
  pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', magic: PK },
  xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', magic: PK },
  zip: { mime: 'application/zip', magic: PK },
  jpg: { mime: 'image/jpeg', magic: [0xff, 0xd8, 0xff] },
  jpeg: { mime: 'image/jpeg', magic: [0xff, 0xd8, 0xff] },
  png: { mime: 'image/png', magic: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
};
export const ACCEPT = Object.keys(FILE_TYPES).map((e) => '.' + e).join(',');
export const ALLOWED_TEXT = 'PDF, DOCX, PPTX, XLSX, ZIP, JPG or PNG, up to 10 MB';

export function extOf(name: string) {
  const m = /\.([a-z0-9]+)$/i.exec(name.trim());
  return m ? m[1].toLowerCase() : '';
}

// The problem with a file's name and size, or null if it is fine.
export function fileProblem(name: string, size: number): string | null {
  if (!FILE_TYPES[extOf(name)]) return `This type of file is not allowed. Use ${ALLOWED_TEXT}.`;
  if (!(size > 0)) return 'The file is empty.';
  if (size > MAX_FILE_BYTES) return `The file is ${(size / 1048576).toFixed(1)} MB. The limit is 10 MB.`;
  return null;
}

// Do the first bytes really belong to this type? (A renamed .exe is refused.)
export function looksLike(ext: string, head: Uint8Array) {
  const t = FILE_TYPES[ext];
  return !!t && head.length >= t.magic.length && t.magic.every((b, i) => head[i] === b);
}

// A safe name to show and to download as: no folders, no control characters.
export function cleanName(name: string) {
  const base = name.split(/[\\/]/).pop() ?? '';
  const ext = extOf(base);
  const stem = base.slice(0, ext ? -(ext.length + 1) : undefined).replace(/[\u0000-\u001f\u007f"<>:|?*]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'file';
  return ext ? `${stem}.${ext}` : stem;
}

// Material type from the file, for the weekly list
export function materialType(ext: string) {
  return ext === 'pdf' ? 'PDF' : ext === 'pptx' ? 'Slides' : 'File';
}
