import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import JSZip from 'jszip';
import './App.css';
import DocsPage from './DocsPage.jsx';
import AuthGate from './components/AuthGate.jsx';
import OnboardingFlow from './components/OnboardingFlow.jsx';
import LiveCodePanel from './components/LiveCodePanel.jsx';
import PreviewFrame from './components/PreviewFrame.jsx';
import ProjectsPanel from './components/ProjectsPanel.jsx';
import CreateProjectModal from './components/CreateProjectModal.jsx';
import MicButton from './components/MicButton.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import Avatar from './components/Avatar.jsx';
import { parseFiles, mergeFiles, getPrimaryFile, derivePhase, normalizeToFiles, generateNonce } from './utils/files.js';

const SUGGESTIONS = [
  'A landing page for a fintech startup',
  'A personal portfolio with a dark theme',
  'A restaurant site with menu and booking',
  'A SaaS pricing page with three tiers',
];

const HERO_PARTICLES = [
  { left: '12%', top: '20%', size: 5, delay: 0, duration: 7 },
  { left: '28%', top: '55%', size: 4, delay: 1.2, duration: 8.5 },
  { left: '45%', top: '15%', size: 6, delay: 0.6, duration: 6.5 },
  { left: '60%', top: '40%', size: 4, delay: 2, duration: 9 },
  { left: '75%', top: '65%', size: 5, delay: 0.3, duration: 7.5 },
  { left: '85%', top: '25%', size: 4, delay: 1.6, duration: 8 },
  { left: '20%', top: '75%', size: 5, delay: 0.9, duration: 7.2 },
  { left: '55%', top: '80%', size: 4, delay: 2.4, duration: 9.5 },
  { left: '35%', top: '35%', size: 3, delay: 1.1, duration: 6.8 },
  { left: '68%', top: '15%', size: 5, delay: 0.4, duration: 8.2 },
  { left: '8%', top: '45%', size: 4, delay: 1.8, duration: 7.8 },
  { left: '92%', top: '50%', size: 4, delay: 0.7, duration: 8.6 },
];

const heroVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.09, delayChildren: 0.05 } },
};

const heroItemVariants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: 'easeOut' } },
};

const GOOGLE_CLIENT_ID = '64434170664-gpkgvqcfpjj8t2bkn61962shvbpqu8js.apps.googleusercontent.com';
const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:5000';

function readUserFromStorage() {
  const saved = localStorage.getItem('meetora-user');
  if (!saved) return null;
  try {
    return JSON.parse(saved);
  } catch {
    localStorage.removeItem('meetora-user');
    return null;
  }
}

function App() {
  const [themeMode, setThemeMode] = useState(() => localStorage.getItem('meetora-theme-mode') || localStorage.getItem('meetora-theme') || 'system');
  const [systemPrefersDark, setSystemPrefersDark] = useState(
    () => window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
  );
  const [chatFont, setChatFont] = useState(() => localStorage.getItem('meetora-chat-font') || 'sans');
  const [reducedMotion, setReducedMotion] = useState(() => localStorage.getItem('meetora-reduced-motion') === 'true');
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const theme = themeMode === 'system' ? (systemPrefersDark ? 'dark' : 'light') : themeMode;
  const [page, setPage] = useState('home');
  const [prompt, setPrompt] = useState('');
  const [started, setStarted] = useState(false);
  const [user, setUser] = useState(readUserFromStorage);
  const [resetToken] = useState(() => new URLSearchParams(window.location.search).get('token'));
  const [flowStage, setFlowStage] = useState(() => {
    if (resetToken) return 'gate';
    const stored = readUserFromStorage();
    if (!stored) return 'gate';
    if (!stored.onboarded) return 'onboarding';
    return 'app';
  });
  const [authError, setAuthError] = useState('');
  const [showUsage, setShowUsage] = useState(false);
  const [usage, setUsage] = useState({ count: 0, limit: 100 });
  const [projects, setProjects] = useState([]);
  const [showProjectMenu, setShowProjectMenu] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showProjectsPanel, setShowProjectsPanel] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [activeProject, setActiveProject] = useState(null);
  const [lastPrompt, setLastPrompt] = useState('');
  const [messages, setMessages] = useState([]);
  const [files, setFiles] = useState([]);
  const [activeFileName, setActiveFileName] = useState(null);
  const [loading, setLoading] = useState(false);
  const [liveCode, setLiveCode] = useState('');
  const [buildPhase, setBuildPhase] = useState('Structuring the layout…');
  const [view, setView] = useState('preview');
  const [followUp, setFollowUp] = useState('');
  const [attachedFile, setAttachedFile] = useState(null);
  const fileInputRef = useRef(null);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState([]);
  const logRef = useRef(null);
  const userMenuRef = useRef(null);
  const activeFile = files.find((f) => f.name === activeFileName) || files[0] || null;
  const isActiveHtml = !activeFile || activeFile.name.endsWith('.html');

  useEffect(() => {
    if (!showUserMenu) return;
    const handleClickOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setShowUserMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showUserMenu]);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [messages, loading]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('meetora-theme-mode', themeMode);
  }, [themeMode]);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--chat-font',
      chatFont === 'serif' ? 'Georgia, \'Times New Roman\', serif' : chatFont === 'mono' ? 'var(--mono)' : 'var(--sans)'
    );
    localStorage.setItem('meetora-chat-font', chatFont);
  }, [chatFont]);

  useEffect(() => {
    document.documentElement.setAttribute('data-reduced-motion', reducedMotion ? 'true' : 'false');
    localStorage.setItem('meetora-reduced-motion', String(reducedMotion));
  }, [reducedMotion]);

  useEffect(() => {
    if (user) {
      loadProjects(user._id);
      loadHistory(user._id);
      fetchUsage();
    } else {
      setProjects([]);
      setHistory([]);
    }
  }, [user]);

  const toggleTheme = () => setThemeMode(theme === 'dark' ? 'light' : 'dark');
  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) setAttachedFile(file);
    e.target.value = '';
  };

  const removeAttachedFile = () => setAttachedFile(null);
  const fetchUsage = async () => {
    if (!user) return;
    try {
      const res = await fetch(`${API_BASE}/usage/${user._id}`);
      const data = await res.json();
      setUsage(data);
    } catch (err) {
      console.error(err);
    }
  };

  const readFileAsBase64 = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    
  const completeSignIn = (signedInUser) => {
    setAuthError('');
    setUser(signedInUser);
    localStorage.setItem('meetora-user', JSON.stringify(signedInUser));
    setFlowStage((stage) => (stage === 'gate' ? 'welcome' : stage));
  };

  const handleGoogleResponse = async (response) => {
    console.log('[GoogleAuth] callback fired. credential present:', !!response?.credential);
    try {
      const res = await fetch(`${API_BASE}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: response.credential }),
      });
      console.log('[GoogleAuth] /auth/google HTTP status:', res.status);
      const data = await res.json();
      console.log('[GoogleAuth] /auth/google response body:', data);
      if (!res.ok || !data.user) {
        throw new Error(data.error || 'Sign-in failed');
      }
      completeSignIn(data.user);
      console.log('[GoogleAuth] sign-in complete, user set:', data.user);
    } catch (err) {
      console.error('[GoogleAuth] sign-in failed:', err);
      setAuthError(err.message || 'Sign-in failed. Please try again.');
    }
  };

  const handleEmailLogin = async (email, password) => {
    setAuthError('');
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.user) throw new Error(data.error || 'Sign-in failed');
      completeSignIn(data.user);
    } catch (err) {
      setAuthError(err.message || 'Sign-in failed. Please try again.');
    }
  };

  const handleEmailSignup = async (email, password, name) => {
    setAuthError('');
    try {
      const res = await fetch(`${API_BASE}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
      });
      const data = await res.json();
      if (!res.ok || !data.user) throw new Error(data.error || 'Could not create account');
      completeSignIn(data.user);
    } catch (err) {
      setAuthError(err.message || 'Could not create account. Please try again.');
    }
  };

  const handleForgotPassword = async (email) => {
    try {
      await fetch(`${API_BASE}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
    } catch (err) {
      console.error('[ForgotPassword] request failed:', err);
    }
  };

  const handleResetPassword = async (token, password) => {
    setAuthError('');
    try {
      const res = await fetch(`${API_BASE}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.user) throw new Error(data.error || 'Could not reset password');
      window.history.replaceState({}, '', window.location.pathname);
      completeSignIn(data.user);
    } catch (err) {
      setAuthError(err.message || 'Could not reset password. Please try again.');
    }
  };

  const handleWelcomeContinue = () => {
    setFlowStage(user?.onboarded ? 'loading' : 'onboarding');
  };

  const handleOnboardingComplete = async (heardFrom, role) => {
    try {
      const res = await fetch(`${API_BASE}/users/${user._id}/onboarding`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ heardFrom, role }),
      });
      const data = await res.json();
      if (data.user) {
        setUser(data.user);
        localStorage.setItem('meetora-user', JSON.stringify(data.user));
      }
    } catch (err) {
      console.error('[Onboarding] failed to save answers:', err);
    }
    setFlowStage('loading');
  };

  const handleLoadingDone = () => setFlowStage('app');

  const signOut = () => {
    setUser(null);
    localStorage.removeItem('meetora-user');
    setFlowStage('gate');
  };

  const handleSaveProfile = async (fields) => {
    try {
      const res = await fetch(`${API_BASE}/users/${user._id}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fields),
      });
      const data = await res.json();
      if (data.user) {
        setUser(data.user);
        localStorage.setItem('meetora-user', JSON.stringify(data.user));
      }
    } catch (err) {
      console.error('[Settings] failed to save:', err);
    }
  };

  const loadProjects = async (userId) => {
    try {
      const res = await fetch(`${API_BASE}/projects/${userId}`);
      const data = await res.json();
      setProjects(data);
    } catch (err) {
      console.error(err);
    }
  };

  const loadHistory = async (userId) => {
    try {
      const res = await fetch(`${API_BASE}/history/${userId}`);
      const data = await res.json();
      setHistory(data);
    } catch (err) {
      console.error(err);
    }
  };

  const deleteHistoryEntry = async (id) => {
    try {
      await fetch(`${API_BASE}/history/${id}`, { method: 'DELETE' });
      setHistory((prev) => prev.filter((h) => h._id !== id));
    } catch (err) {
      console.error(err);
    }
  };

  const clearAllHistory = async () => {
    if (!user) return;
    try {
      await fetch(`${API_BASE}/history/clear/${user._id}`, { method: 'DELETE' });
      setHistory([]);
    } catch (err) {
      console.error(err);
    }
  };

  const openHistoryEntry = (entry) => {
    const entryFiles = normalizeToFiles(entry);
    setFiles(entryFiles);
    setActiveFileName(getPrimaryFile(entryFiles)?.name || null);
    setView('preview');
    setMessages([
      { role: 'user', text: entry.prompt },
      { role: 'system', text: 'Loaded from history.' },
    ]);
    setStarted(true);
    setShowHistory(false);
  };

  const groupHistoryByDate = () => {
    const groups = {};
    history.forEach((h) => {
      const d = new Date(h.createdAt);
      const label = d.toDateString() === new Date().toDateString()
        ? 'Today'
        : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
      if (!groups[label]) groups[label] = [];
      groups[label].push(h);
    });
    return groups;
  };

  const saveToProject = async (projectId, promptText, filesToSave) => {
    try {
      await fetch(`${API_BASE}/projects/${projectId}/chats`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: promptText, files: filesToSave }),
      });
      setShowProjectMenu(false);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateOrUpdateProject = async ({ name, instructions, files }) => {
    const isEdit = !!editingProject;
    const url = isEdit ? `${API_BASE}/projects/${editingProject._id}` : `${API_BASE}/projects`;
    const body = isEdit ? { name, instructions, files } : { userId: user._id, name, instructions, files };
    const res = await fetch(url, {
      method: isEdit ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not save project');

    if (isEdit) {
      setProjects((prev) => prev.map((p) => (p._id === data._id ? { ...p, name: data.name, instructions: data.instructions, files: data.files } : p)));
      setActiveProject((prev) => (prev && prev._id === data._id ? { ...prev, name: data.name, instructions: data.instructions, files: data.files } : prev));
    } else {
      setProjects((prev) => [data, ...prev]);
    }
    setShowCreateModal(false);
    setEditingProject(null);
  };

  const openProject = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/projects/single/${id}`);
      const project = await res.json();
      if (!res.ok) throw new Error(project.error || 'Could not load project');

      const hydrated = [];
      project.chats.forEach((chat) => {
        hydrated.push({ role: 'user', text: chat.prompt });
        hydrated.push({ role: 'system', text: 'Built — click to view this version.', chatFiles: normalizeToFiles(chat) });
      });

      const lastChat = project.chats[project.chats.length - 1];
      const lastFiles = lastChat ? normalizeToFiles(lastChat) : [];

      setMessages(hydrated);
      setFiles(lastFiles);
      setActiveFileName(getPrimaryFile(lastFiles)?.name || null);
      setView('preview');
      setActiveProject(project);
      setStarted(true);
      setShowProjectsPanel(false);
    } catch (err) {
      console.error('[openProject] failed:', err);
    }
  };

  const deleteProject = async (id) => {
    try {
      await fetch(`${API_BASE}/projects/${id}`, { method: 'DELETE' });
      setProjects((prev) => prev.filter((p) => p._id !== id));
      if (activeProject?._id === id) {
        setActiveProject(null);
        setStarted(false);
        setMessages([]);
        setFiles([]);
        setActiveFileName(null);
      }
    } catch (err) {
      console.error('[deleteProject] failed:', err);
    }
  };

  const logoSrc = theme === 'dark' ? '/logo.svg' : '/logo2.svg';

  const triggerDownload = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const downloadSource = async () => {
    if (!files.length) return;
    const slug = (activeProject?.name || 'meetora-site')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'meetora-site';

    if (files.length === 1) {
      triggerDownload(new Blob([files[0].content], { type: 'text/html' }), files[0].name || `${slug}.html`);
      return;
    }

    const zip = new JSZip();
    for (const f of files) zip.file(f.name, f.content);
    const blob = await zip.generateAsync({ type: 'blob' });
    triggerDownload(blob, `${slug}.zip`);
  };

  const handleActiveFileChange = (name) => {
    setActiveFileName(name);
    const target = files.find((f) => f.name === name);
    if (target && !target.name.endsWith('.html')) setView('code');
  };

  const historyPanel = (
    <div className={`history-panel ${showHistory ? 'open' : ''}`}>
      <div className="history-panel-inner">
        <div className="history-panel-header">
          <span>History</span>
          <div className="history-panel-actions">
            {history.length > 0 && (
              <button className="history-clear-btn" onClick={clearAllHistory}>Clear all</button>
            )}
            <div className="icon-btn" onClick={() => setShowHistory(false)}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
          </div>
        </div>
        <div className="history-panel-body">
          {history.length === 0 && <div className="history-empty">No builds yet. Generate something to start your history.</div>}
          {Object.entries(groupHistoryByDate()).map(([label, entries]) => (
            <div key={label} className="history-group">
              <div className="history-group-label">{label}</div>
              {entries.map((h) => (
                <div key={h._id} className="history-item">
                  <div className="history-item-main" onClick={() => openHistoryEntry(h)}>
                    <div className="history-item-prompt">{h.prompt}</div>
                    <div className="history-item-time">
                      {new Date(h.createdAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                  <button className="history-item-delete" onClick={() => deleteHistoryEntry(h._id)} title="Delete">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                      <path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0l-1 14a2 2 0 01-2 2H7a2 2 0 01-2-2L4 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const projectsPanel = (
    <ProjectsPanel
      open={showProjectsPanel}
      projects={projects}
      onClose={() => setShowProjectsPanel(false)}
      onOpenProject={openProject}
      onDeleteProject={deleteProject}
      onNewProject={() => {
        setEditingProject(null);
        setShowCreateModal(true);
        setShowProjectsPanel(false);
      }}
    />
  );

  const runGeneration = async (text, file) => {
    setLastPrompt(text);
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setLoading(true);
    setLiveCode('');
    setBuildPhase('Structuring the layout…');
    const nonce = generateNonce();
    try {
      const payload = { prompt: text, nonce };
      if (user) payload.userId = user._id;
      if (activeProject) payload.projectId = activeProject._id;
      if (files.length) payload.previousFiles = files;
      if (file) {
        payload.fileData = await readFileAsBase64(file);
        payload.fileType = file.type;
        payload.fileName = file.name;
      }
      const res = await fetch(`${API_BASE}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'No output returned');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        setLiveCode(accumulated);
        setBuildPhase(derivePhase(accumulated));
      }
      accumulated += decoder.decode();

      const parsedFiles = parseFiles(accumulated, nonce);
      const finalFiles = mergeFiles(files, parsedFiles);
      const primary = getPrimaryFile(finalFiles);
      if (!finalFiles.length || !primary) throw new Error('No output returned');

      setFiles(finalFiles);
      setActiveFileName(primary.name);
      setView('preview');
      fetchUsage();
      if (user) loadHistory(user._id);
      if (activeProject) {
        setActiveProject((prev) => prev && { ...prev, chats: [...prev.chats, { prompt: text, html: primary.content, files: finalFiles }] });
      }
      setMessages((prev) => [
        ...prev,
        { role: 'system', text: 'Your site is ready. Preview it on the right.', chatFiles: finalFiles },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'system', text: `Generation failed: ${err.message}` },
      ]);
    }
    setLoading(false);
  };

  const handleFirstSubmit = () => {
    if (!prompt.trim()) return;
    setStarted(true);
    runGeneration(prompt.trim(), attachedFile);
    setPrompt('');
    setAttachedFile(null);
  };

  const handleFollowUp = () => {
    if (!followUp.trim() || loading) return;
    runGeneration(followUp.trim(), attachedFile);
    setFollowUp('');
    setAttachedFile(null);
  };

  if (flowStage === 'gate') {
    return (
      <AuthGate
        clientId={GOOGLE_CLIENT_ID}
        theme={theme}
        logoSrc={logoSrc}
        onCredential={handleGoogleResponse}
        authError={authError}
        initialAuthMode={resetToken ? 'reset-password' : 'google'}
        resetToken={resetToken}
        onEmailLogin={handleEmailLogin}
        onEmailSignup={handleEmailSignup}
        onForgotPassword={handleForgotPassword}
        onResetPassword={handleResetPassword}
        onClearError={() => setAuthError('')}
      />
    );
  }

  if (flowStage === 'welcome' || flowStage === 'onboarding' || flowStage === 'loading') {
    return (
      <OnboardingFlow
        stage={flowStage}
        user={user}
        logoSrc={logoSrc}
        onWelcomeContinue={handleWelcomeContinue}
        onOnboardingComplete={handleOnboardingComplete}
        onLoadingDone={handleLoadingDone}
      />
    );
  }

  if (page === 'docs') {
    return <DocsPage onBack={() => setPage('home')} theme={theme} toggleTheme={toggleTheme} logoSrc={logoSrc} />;
  }

  if (!started) {
    return (
      <div className="landing-shell">
        {historyPanel}
        {projectsPanel}
        <div className="landing">
        <div className="hero-particles">
          {HERO_PARTICLES.map((p, i) => (
            <span
              key={i}
              className="particle"
              style={{
                left: p.left,
                top: p.top,
                width: p.size,
                height: p.size,
                animationDelay: `${p.delay}s`,
                animationDuration: `${p.duration}s`,
              }}
            />
          ))}
        </div>
        <div className="topbar">
          <div className="brand">
            <img src={logoSrc} alt="Meetora" className="brand-mark" />
            <span className="brand-name">Meetora</span>
          </div>
          <div className="topbar-links">
            <a onClick={() => setPage('docs')}>Docs</a>
            <div className="user-chip-wrap" ref={userMenuRef}>
              <div className="user-chip" onClick={() => setShowUserMenu((v) => !v)} title={user.name}>
                <Avatar user={user} size={24} />
                <span>{(user.displayName || user.name).split(' ')[0]}</span>
              </div>
              {showUserMenu && (
                <div className="user-menu">
                  <div className="user-menu-info">
                    <Avatar user={user} size={36} />
                    <div>
                      <div className="user-menu-name">{user.displayName || user.name}</div>
                      <div className="user-menu-email">{user.email}</div>
                    </div>
                  </div>
                  <button
                    className="user-menu-settings"
                    onClick={() => { setShowUserMenu(false); setShowSettingsModal(true); }}
                  >
                    Settings
                  </button>
                  <button className="user-menu-signout" onClick={() => { setShowUserMenu(false); signOut(); }}>
                    Sign out
                  </button>
                </div>
              )}
            </div>
            <div className="theme-toggle" onClick={() => setShowProjectsPanel((v) => !v)} title="Projects">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="theme-toggle" onClick={() => setShowUsage((v) => !v)} title="Toggle usage meter">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M4 20h16M6 20V10M12 20V4M18 20v-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="theme-toggle" onClick={() => setShowHistory((v) => !v)} title="History">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M3 12a9 9 0 1 0 3-6.7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path d="M3 5v5h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M12 8v4l3 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="theme-toggle" onClick={toggleTheme}>
              {theme === 'dark' ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="5" stroke="currentColor" strokeWidth="2" />
                  <path d="M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <path d="M21 12.8A9 9 0 1111.2 3 7 7 0 0021 12.8z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                </svg>
              )}
            </div>
          </div>
        </div>

        <motion.div className="hero-zone" variants={heroVariants} initial="hidden" animate="show">
          <motion.div className="hero-badge" variants={heroItemVariants}>
            <span className="dot" />
            Now building with Gemini 2.5
          </motion.div>
          <motion.h1 className="hero-title" variants={heroItemVariants}>
            Describe it. <span className="grad">Meetora builds it.</span>
          </motion.h1>
          <motion.p className="hero-sub" variants={heroItemVariants}>
            Type what you want and get a fully working website in seconds. No setup, no code, just your idea.
          </motion.p>

          <motion.div className="prompt-shell" variants={heroItemVariants}>
            <textarea
              className="prompt-textarea"
              placeholder="Describe the website you want to build..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleFirstSubmit();
                }
              }}
            />
            <div className="prompt-footer">
              <div className="prompt-tools">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileSelect}
                  style={{ display: 'none' }}
                />
                <div className="icon-chip" title="Attach a file" onClick={() => fileInputRef.current.click()}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path d="M21.44 11.05l-9.19 9.19a5.5 5.5 0 01-7.78-7.78l9.19-9.19a3.5 3.5 0 014.95 4.95l-9.2 9.19a1.5 1.5 0 01-2.12-2.12l8.49-8.48" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
                {attachedFile && (
                  <div className="attached-chip">
                    <span>{attachedFile.name}</span>
                    <button onClick={removeAttachedFile}>×</button>
                  </div>
                )}
              </div>
              <div className="prompt-send-group">
                <MicButton onResult={(text) => setPrompt((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))} />
                <button
                  className={`send-btn ${prompt.trim() ? 'active' : ''}`}
                  onClick={handleFirstSubmit}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
              </div>
            </div>
            {showUsage && (
              <div className="usage-bar-wrap">
                <div className="usage-bar-track">
                  <div
                    className="usage-bar-fill"
                    style={{
                      width: `${Math.min(100, Math.round((usage.count / usage.limit) * 100))}%`,
                      background:
                        usage.count / usage.limit < 0.5
                          ? '#0057ff'
                          : usage.count / usage.limit < 0.8
                          ? '#f5a623'
                          : '#ff4d4f',
                    }}
                  />
                </div>
                <span className="usage-label">{usage.count} / {usage.limit} requests today</span>
              </div>
            )}
          </motion.div>

          <motion.div className="suggestion-row" variants={heroItemVariants}>
            {SUGGESTIONS.map((s) => (
              <motion.div
                key={s}
                className="suggestion-pill"
                whileHover={{ scale: 1.03, y: -1 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => setPrompt(s)}
              >
                {s}
              </motion.div>
            ))}
          </motion.div>
        </motion.div>
        </div>
        <CreateProjectModal
          open={showCreateModal}
          existingProject={editingProject}
          onClose={() => { setShowCreateModal(false); setEditingProject(null); }}
          onSubmit={handleCreateOrUpdateProject}
        />
        <SettingsModal
          open={showSettingsModal}
          user={user}
          onClose={() => setShowSettingsModal(false)}
          onSaveProfile={handleSaveProfile}
          themeMode={themeMode}
          onThemeModeChange={setThemeMode}
          chatFont={chatFont}
          onChatFontChange={setChatFont}
          reducedMotion={reducedMotion}
          onReducedMotionChange={setReducedMotion}
        />
      </div>
    );
  }

  return (
    <div className="workspace">
      {historyPanel}
      {projectsPanel}
      <div className="chat-pane">
        <div className="chat-header">
          <div
            className="chat-header-brand"
            onClick={() => {
              setStarted(false);
              setMessages([]);
              setFiles([]);
              setActiveFileName(null);
              setActiveProject(null);
            }}
            title="Back to home"
          >
            <img src={logoSrc} alt="Meetora" className="brand-mark" style={{ width: 22, height: 22 }} />
            <span className="brand-name" style={{ fontSize: 15 }}>Meetora</span>
            {activeProject && <span className="chat-header-project-name">/ {activeProject.name}</span>}
          </div>
          {activeProject && (
            <div
              className="icon-btn"
              onClick={() => { setEditingProject(activeProject); setShowCreateModal(true); }}
              title="Edit project"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <path d="M12 20h9M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4L16.5 3.5z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          )}
        </div>
        <div className="chat-log" ref={logRef}>
          {messages.map((m, i) => (
            <div
              key={i}
              className={`msg ${m.role}${m.chatFiles?.length ? ' clickable' : ''}`}
              onClick={m.chatFiles?.length ? () => {
                setFiles(m.chatFiles);
                setActiveFileName(getPrimaryFile(m.chatFiles)?.name || null);
                setView('preview');
              } : undefined}
            >
              {m.text}
            </div>
          ))}
          {loading && (
            <div className="msg system building">
              <div className="spinner" />
              {buildPhase}
            </div>
          )}
        </div>
        <div className="chat-input-bar">
          <div className="chat-input-shell">
            <textarea
              className="chat-textarea"
              placeholder="Ask for a change..."
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleFollowUp();
                }
              }}
            />
           <div className="chat-input-footer">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileSelect}
                style={{ display: 'none' }}
              />
              <div className="icon-chip" title="Attach a file" onClick={() => fileInputRef.current.click()}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                  <path d="M21.44 11.05l-9.19 9.19a5.5 5.5 0 01-7.78-7.78l9.19-9.19a3.5 3.5 0 014.95 4.95l-9.2 9.19a1.5 1.5 0 01-2.12-2.12l8.49-8.48" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              {attachedFile && (
                <div className="attached-chip">
                  <span>{attachedFile.name}</span>
                  <button onClick={removeAttachedFile}>×</button>
                </div>
              )}
              <div className="icon-chip-spacer" />
              {!activeProject && (
                <div className="icon-chip" title="Save to project" onClick={() => setShowProjectMenu((v) => !v)}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                    <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                    <path d="M12 11v4M10 13h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </div>
              )}
              <MicButton onResult={(text) => setFollowUp((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))} />
              <button
                className={`send-btn ${followUp.trim() ? 'active' : ''}`}
                onClick={handleFollowUp}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                  <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
            {showProjectMenu && (
              <div className="project-menu">
                {projects.length === 0 && <div className="project-menu-hint">No projects yet — create one from the Projects panel.</div>}
                {projects.map((p) => (
                  <div key={p._id} className="project-menu-item" onClick={() => saveToProject(p._id, lastPrompt, files)}>
                    {p.name}
                  </div>
                ))}
              </div>
            )}
            {showUsage && (
              <div className="usage-bar-wrap">
                <div className="usage-bar-track">
                  <div
                    className="usage-bar-fill"
                    style={{
                      width: `${Math.min(100, Math.round((usage.count / usage.limit) * 100))}%`,
                      background:
                        usage.count / usage.limit < 0.5
                          ? '#0057ff'
                          : usage.count / usage.limit < 0.8
                          ? '#f5a623'
                          : '#ff4d4f',
                    }}
                  />
                </div>
                <span className="usage-label">{usage.count} / {usage.limit} requests today</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="preview-pane">
        <div className="preview-toolbar">
          <div className="view-tabs">
            <button
              className={`view-tab ${view === 'preview' ? 'active' : ''}`}
              onClick={() => isActiveHtml && setView('preview')}
              disabled={!isActiveHtml}
              title={isActiveHtml ? undefined : "This file type can't be previewed"}
            >
              Preview
            </button>
            <button className={`view-tab ${view === 'code' ? 'active' : ''}`} onClick={() => setView('code')}>
              Code
            </button>
          </div>
          <div className="preview-actions">
            <div className="theme-toggle" onClick={() => setShowProjectsPanel((v) => !v)} title="Projects">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="theme-toggle" onClick={() => setShowHistory((v) => !v)} title="History">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M3 12a9 9 0 1 0 3-6.7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <path d="M3 5v5h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M12 8v4l3 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="theme-toggle" onClick={toggleTheme}>
              {theme === 'dark' ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="5" stroke="currentColor" strokeWidth="2" />
                  <path d="M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <path d="M21 12.8A9 9 0 1111.2 3 7 7 0 0021 12.8z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                </svg>
              )}
            </div>
            <div className="icon-btn" onClick={() => setFiles((f) => [...f])} title="Reload preview">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path d="M4 4v6h6M20 20v-6h-6M20 4a8 8 0 00-14 4M4 20a8 8 0 0014-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            {files.length > 0 && !loading && (
              <div className="icon-btn" onClick={downloadSource} title="Download source code">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 19h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            )}
          </div>
        </div>

        <div className="preview-frame-wrap">
          {loading && <LiveCodePanel code={liveCode} phase={buildPhase} />}
          {!loading && files.length === 0 && (
            <div className="empty-preview">Your generated site will show up here</div>
          )}
          {!loading && files.length > 0 && (
            <PreviewFrame
              files={files}
              activeFileName={activeFile?.name}
              onActiveFileChange={handleActiveFileChange}
              view={view}
            />
          )}
        </div>
      </div>
      <CreateProjectModal
        open={showCreateModal}
        existingProject={editingProject}
        onClose={() => { setShowCreateModal(false); setEditingProject(null); }}
        onSubmit={handleCreateOrUpdateProject}
      />
    </div>
  );
}

export default App;