import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import './CreateProjectModal.css';

const MAX_TOTAL_BYTES = 4 * 1024 * 1024;

function isSupportedFileType(type) {
  return !!type && (type.startsWith('image/') || type.startsWith('text/') || type === 'application/json');
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function totalBytes(files) {
  return files.reduce((sum, f) => sum + Math.floor((f.data || '').length * 0.75), 0);
}

function CreateProjectModal({ open, existingProject, onClose, onSubmit }) {
  const [name, setName] = useState('');
  const [instructions, setInstructions] = useState('');
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setName(existingProject?.name || '');
    setInstructions(existingProject?.instructions || '');
    setFiles(existingProject?.files || []);
    setError('');
  }, [open, existingProject]);

  if (!open) return null;

  const handleFilesSelected = async (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length === 0) return;

    const unsupported = picked.find((f) => !isSupportedFileType(f.type));
    if (unsupported) {
      setError(`Unsupported file type: ${unsupported.name}. Only images, text, and JSON files are supported.`);
      return;
    }

    const encoded = await Promise.all(
      picked.map(async (f) => ({ name: f.name, type: f.type, data: await readFileAsBase64(f) }))
    );

    const merged = [...files, ...encoded];
    if (totalBytes(merged) > MAX_TOTAL_BYTES) {
      setError('These files would put the project over the 4MB combined limit.');
      return;
    }

    setError('');
    setFiles(merged);
  };

  const removeFile = (index) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setError('');
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      setError('Project name is required.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onSubmit({ name: name.trim(), instructions, files });
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    }
    setSubmitting(false);
  };

  const usedMB = (totalBytes(files) / (1024 * 1024)).toFixed(1);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <motion.div
        className="create-project-modal"
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
      >
        <h2>{existingProject ? 'Edit project' : 'New project'}</h2>

        <label className="modal-label">Name</label>
        <input
          className="modal-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Client landing pages"
          autoFocus
        />

        <label className="modal-label">Instructions</label>
        <textarea
          className="modal-textarea"
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="Applied to every build in this project — e.g. 'Always use our brand colors and a dark theme.'"
        />

        <label className="modal-label">Reference files ({usedMB}MB / 4MB)</label>
        <div className="modal-files">
          {files.map((f, i) => (
            <div key={i} className="modal-file-chip">
              <span>{f.name}</span>
              <button onClick={() => removeFile(i)}>×</button>
            </div>
          ))}
          <input
            type="file"
            multiple
            ref={fileInputRef}
            onChange={handleFilesSelected}
            accept="image/*,text/*,.json"
            style={{ display: 'none' }}
          />
          <button className="modal-add-file-btn" onClick={() => fileInputRef.current.click()}>
            + Add files
          </button>
        </div>

        {error && <div className="modal-error">{error}</div>}

        <div className="modal-actions">
          <button className="modal-cancel-btn" onClick={onClose}>Cancel</button>
          <button className="modal-submit-btn" onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Saving…' : existingProject ? 'Save changes' : 'Create project'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export default CreateProjectModal;
