import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import './AuthGate.css';

function AuthGate({
  clientId,
  theme,
  logoSrc,
  onCredential,
  authError,
  initialAuthMode = 'google',
  resetToken,
  onEmailLogin,
  onEmailSignup,
  onForgotPassword,
  onResetPassword,
  onClearError,
}) {
  const [mode, setMode] = useState(initialAuthMode);
  const [submitting, setSubmitting] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');

  useEffect(() => {
    let timeoutId;

    const setupButton = () => {
      if (!window.google) {
        timeoutId = setTimeout(setupButton, 150);
        return;
      }
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: onCredential,
      });
      const el = document.getElementById('auth-gate-google-btn');
      if (el) {
        window.google.accounts.id.renderButton(el, {
          theme: theme === 'dark' ? 'filled_black' : 'outline',
          size: 'large',
          shape: 'pill',
          width: 300,
        });
      }
    };

    if (mode === 'google') setupButton();
    return () => clearTimeout(timeoutId);
  }, [clientId, theme, onCredential, mode]);

  const switchMode = (next) => {
    onClearError();
    setForgotSent(false);
    setPassword('');
    setConfirmPassword('');
    setMode(next);
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    await onEmailLogin(email.trim(), password);
    setSubmitting(false);
  };

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      return; // AuthGate keeps this purely client-side; server never sees confirmPassword.
    }
    setSubmitting(true);
    await onEmailSignup(email.trim(), password, name.trim());
    setSubmitting(false);
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    await onForgotPassword(email.trim());
    setSubmitting(false);
    setForgotSent(true);
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    if (password !== confirmPassword) return;
    setSubmitting(true);
    await onResetPassword(resetToken, password);
    setSubmitting(false);
  };

  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword;

  return (
    <div className="auth-gate">
      <div className="auth-gate-aurora" />
      <div className="auth-gate-grid" />
      <motion.div
        className="auth-gate-card"
        initial={{ opacity: 0, y: 30, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
      >
        <motion.img
          src={logoSrc}
          alt="Meetora"
          className="auth-gate-logo"
          initial={{ opacity: 0, scale: 0.6, rotate: -20 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          transition={{ duration: 0.6, delay: 0.1, ease: 'easeOut' }}
        />

        {mode === 'google' && (
          <>
            <motion.h1
              className="auth-gate-title"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
            >
              Describe your idea<br />
              <span className="grad">Build websites with AI</span>
            </motion.h1>
            <motion.p
              className="auth-gate-sub"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.3 }}
            >
              Sign in to start building — your projects and history are saved to your account.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.4 }}
              style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center' }}
            >
              <div id="auth-gate-google-btn" className="auth-gate-google-btn" />

              <button className="auth-gate-email-btn" onClick={() => switchMode('email-login')}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="2" />
                  <path d="M3 7l9 6 9-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Continue with Email
              </button>
            </motion.div>
          </>
        )}

        {mode === 'email-login' && (
          <form className="auth-gate-form" onSubmit={handleLoginSubmit}>
            <h2 className="auth-gate-form-title">Sign in</h2>
            <input
              className="auth-gate-input"
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoFocus
              required
            />
            <input
              className="auth-gate-input"
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button type="button" className="auth-gate-link" onClick={() => switchMode('forgot-password')}>
              Forgot password?
            </button>
            <button className="auth-gate-submit" type="submit" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
            <p className="auth-gate-switch">
              Don't have an account?{' '}
              <button type="button" className="auth-gate-link" onClick={() => switchMode('email-signup')}>Sign up</button>
            </p>
            <button type="button" className="auth-gate-back" onClick={() => switchMode('google')}>← Back</button>
          </form>
        )}

        {mode === 'email-signup' && (
          <form className="auth-gate-form" onSubmit={handleSignupSubmit}>
            <h2 className="auth-gate-form-title">Create your account</h2>
            <input
              className="auth-gate-input"
              type="text"
              placeholder="Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
              required
            />
            <input
              className="auth-gate-input"
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <input
              className="auth-gate-input"
              type="password"
              placeholder="Password (min. 8 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />
            <input
              className="auth-gate-input"
              type="password"
              placeholder="Confirm password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
            {passwordsMismatch && <div className="auth-gate-field-error">Passwords don't match</div>}
            <button className="auth-gate-submit" type="submit" disabled={submitting || passwordsMismatch}>
              {submitting ? 'Creating account…' : 'Create account'}
            </button>
            <p className="auth-gate-switch">
              Already have an account?{' '}
              <button type="button" className="auth-gate-link" onClick={() => switchMode('email-login')}>Sign in</button>
            </p>
            <button type="button" className="auth-gate-back" onClick={() => switchMode('google')}>← Back</button>
          </form>
        )}

        {mode === 'forgot-password' && (
          <form className="auth-gate-form" onSubmit={handleForgotSubmit}>
            <h2 className="auth-gate-form-title">Reset your password</h2>
            {forgotSent ? (
              <p className="auth-gate-sub">If an account exists for that email, we've sent a reset link. Check your inbox.</p>
            ) : (
              <>
                <p className="auth-gate-sub">Enter your email and we'll send you a reset link.</p>
                <input
                  className="auth-gate-input"
                  type="email"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoFocus
                  required
                />
                <button className="auth-gate-submit" type="submit" disabled={submitting}>
                  {submitting ? 'Sending…' : 'Send reset link'}
                </button>
              </>
            )}
            <button type="button" className="auth-gate-back" onClick={() => switchMode('email-login')}>← Back to sign in</button>
          </form>
        )}

        {mode === 'reset-password' && (
          <form className="auth-gate-form" onSubmit={handleResetSubmit}>
            <h2 className="auth-gate-form-title">Choose a new password</h2>
            <input
              className="auth-gate-input"
              type="password"
              placeholder="New password (min. 8 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              autoFocus
              required
            />
            <input
              className="auth-gate-input"
              type="password"
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
            {passwordsMismatch && <div className="auth-gate-field-error">Passwords don't match</div>}
            <button className="auth-gate-submit" type="submit" disabled={submitting || passwordsMismatch}>
              {submitting ? 'Saving…' : 'Set new password'}
            </button>
          </form>
        )}

        {authError && <div className="auth-gate-error">{authError}</div>}

        <motion.p
          className="auth-gate-terms"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.5 }}
        >
          By continuing, you agree to Meetora's Terms of Service and Privacy Policy.
        </motion.p>
      </motion.div>
    </div>
  );
}

export default AuthGate;
