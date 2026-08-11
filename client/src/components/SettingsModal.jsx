import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import Avatar from './Avatar.jsx';
import './SettingsModal.css';

const ROLE_OPTIONS = ['Freelancer / Agency', 'Working professional', 'Student', 'Business owner', 'Startup founder', 'Other'];
const MAX_AVATAR_BYTES = 1.5 * 1024 * 1024;

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function SettingsModal({
  open,
  user,
  onClose,
  onSaveProfile,
  themeMode,
  onThemeModeChange,
  chatFont,
  onChatFontChange,
  reducedMotion,
  onReducedMotionChange,
}) {
  const [section] = useState('general');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState('');
  const [instructions, setInstructions] = useState('');
  const [avatarError, setAvatarError] = useState('');
  const avatarInputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setDisplayName(user?.displayName || '');
    setRole(user?.role || '');
    setInstructions(user?.globalInstructions || '');
    setAvatarError('');
  }, [open, user]);

  if (!open) return null;

  const handleAvatarSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAvatarError('Please choose an image file.');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError('Please choose an image under 1.5MB.');
      return;
    }
    setAvatarError('');
    const dataUrl = await readFileAsDataUrl(file);
    onSaveProfile({ picture: dataUrl });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <motion.div
        className="settings-modal"
        onClick={(e) => e.stopPropagation()}
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
      >
        <div className="settings-nav">
          <div className="settings-nav-title">Settings</div>
          <div className={`settings-nav-item ${section === 'general' ? 'active' : ''}`}>General</div>
        </div>

        <div className="settings-content">
          <div className="icon-btn settings-close" onClick={onClose}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>

          <h3 className="settings-section-title">Profile</h3>

          <div className="settings-row">
            <span className="settings-label">Avatar</span>
            <div className="settings-avatar-wrap">
              <div
                className="settings-avatar-edit"
                onClick={() => avatarInputRef.current.click()}
                title="Change avatar"
              >
                <Avatar user={user} size={48} />
                <div className="settings-avatar-overlay">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                    <path d="M4 7h3l2-2h6l2 2h3a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V8a1 1 0 011-1z" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
                    <circle cx="12" cy="13" r="3.5" stroke="#fff" strokeWidth="2" />
                  </svg>
                </div>
              </div>
              <input
                type="file"
                ref={avatarInputRef}
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handleAvatarSelect}
              />
              {user?.picture && (
                <button className="settings-avatar-remove" onClick={() => onSaveProfile({ picture: '' })}>
                  Remove
                </button>
              )}
            </div>
          </div>
          {avatarError && <div className="settings-field-error">{avatarError}</div>}

          <label className="settings-label">Full name</label>
          <input className="settings-input" value={user?.name || ''} disabled />

          <label className="settings-label">What should Meetora call you?</label>
          <input
            className="settings-input"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            onBlur={() => onSaveProfile({ displayName })}
            placeholder={user?.name?.split(' ')[0] || 'Your name'}
          />

          <label className="settings-label">What best describes your work?</label>
          <select
            className="settings-input"
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              onSaveProfile({ role: e.target.value });
            }}
          >
            <option value="">Not set</option>
            {ROLE_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>

          <label className="settings-label">Instructions for Meetora</label>
          <p className="settings-hint">Applied to everything you build, in every project.</p>
          <textarea
            className="settings-textarea"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            onBlur={() => onSaveProfile({ globalInstructions: instructions })}
            placeholder="e.g. Always use a clean, minimal design with plenty of whitespace."
          />

          <h3 className="settings-section-title">Preferences</h3>

          <label className="settings-label">Appearance</label>
          <div className="settings-segmented">
            {['system', 'light', 'dark'].map((mode) => (
              <button
                key={mode}
                className={`settings-segment ${themeMode === mode ? 'active' : ''}`}
                onClick={() => onThemeModeChange(mode)}
              >
                {mode === 'system' ? 'System' : mode === 'light' ? 'Light' : 'Dark'}
              </button>
            ))}
          </div>

          <label className="settings-label">Chat font</label>
          <select className="settings-input" value={chatFont} onChange={(e) => onChatFontChange(e.target.value)}>
            <option value="sans">Sans</option>
            <option value="serif">Serif</option>
            <option value="mono">Monospace</option>
          </select>

          <div className="settings-row settings-row-toggle">
            <div>
              <span className="settings-label" style={{ marginTop: 0 }}>Reduce motion</span>
              <p className="settings-hint">Turns off looping animations (particles, pulses, spinners).</p>
            </div>
            <button
              className={`settings-toggle ${reducedMotion ? 'on' : ''}`}
              onClick={() => onReducedMotionChange(!reducedMotion)}
            >
              <span className="settings-toggle-knob" />
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export default SettingsModal;
