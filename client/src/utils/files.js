const ALLOWED_FILE_EXTENSIONS = ['.html', '.css', '.js', '.json', '.txt'];

export function stripFences(text) {
  return text.replace(/```html/g, '').replace(/```/g, '').trim();
}

// Mirrors server/index.js's sanitizeFileName exactly — both sides parse the
// same raw stream independently (client for immediate UI state, server for
// persistence), so they must agree on what counts as a safe filename.
export function sanitizeFileName(rawName) {
  let name = (rawName || '').replace(/\0/g, '').replace(/\\/g, '/');
  name = name.split('/').pop() || '';
  name = name.replace(/^\.+/, '');
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : '';
  if (!name || !ALLOWED_FILE_EXTENSIONS.includes(ext)) return null;
  return name;
}

export function parseFiles(text, nonce) {
  const boundary = new RegExp(`^===FILE:${nonce}:(.+?)===$`, 'm');
  const parts = text.split(boundary);
  const byName = new Map();
  for (let i = 1; i < parts.length; i += 2) {
    const name = sanitizeFileName((parts[i] || '').trim());
    const content = stripFences(parts[i + 1] || '');
    if (name && content) byName.set(name, { name, content });
  }
  return [...byName.values()];
}

export function getPrimaryFile(files) {
  if (!files || !files.length) return null;
  return files.find((f) => f.name === 'index.html') || files.find((f) => f.name.endsWith('.html')) || files[0];
}

// A follow-up edit only re-emits changed files; this merges that partial
// response into the previous full set by name so an unedited page is never
// silently dropped from what's shown/persisted.
export function mergeFiles(previousFiles, newFiles) {
  if (!previousFiles || previousFiles.length === 0) return newFiles;
  const merged = previousFiles.map((f) => ({ ...f }));
  for (const nf of newFiles) {
    const idx = merged.findIndex((f) => f.name === nf.name);
    if (idx >= 0) merged[idx] = nf;
    else merged.push(nf);
  }
  return merged;
}

export function derivePhase(text) {
  const matches = [...text.matchAll(/===FILE:[a-f0-9]+:([\w.-]+)===/g)];
  if (matches.length) return `Writing ${matches[matches.length - 1][1]}…`;
  return 'Structuring the layout…';
}

// Backward compat: a History/Project record saved before multi-file support
// only has `html`. Normalize it into the same shape as a real multi-file set.
export function normalizeToFiles(record) {
  if (record?.files?.length) return record.files;
  if (record?.html) return [{ name: 'index.html', content: record.html }];
  return [];
}

export function generateNonce() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  return Math.random().toString(16).slice(2, 10);
}
