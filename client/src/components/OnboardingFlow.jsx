import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import AnimatedLogo from './AnimatedLogo.jsx';
import './OnboardingFlow.css';

const HEARD_FROM_OPTIONS = ['Online ads', 'Social media', 'Friend or colleague', 'ChatGPT', 'Google', 'Other'];
const ROLE_OPTIONS = ['Freelancer / Agency', 'Working professional', 'Student', 'Business owner', 'Startup founder', 'Other'];

const ARROW = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
    <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const listVariants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.15 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0 },
};

function OnboardingFlow({ stage, user, logoSrc, onWelcomeContinue, onOnboardingComplete, onLoadingDone }) {
  const [step, setStep] = useState(0);
  const [heardFrom, setHeardFrom] = useState('');

  useEffect(() => {
    if (stage !== 'welcome') return;
    const t = setTimeout(onWelcomeContinue, 1800);
    return () => clearTimeout(t);
  }, [stage, onWelcomeContinue]);

  useEffect(() => {
    if (stage !== 'loading') return;
    const t = setTimeout(onLoadingDone, 1600);
    return () => clearTimeout(t);
  }, [stage, onLoadingDone]);

  const chooseHeardFrom = (value) => {
    setHeardFrom(value);
    setStep(1);
  };

  const chooseRole = (value) => {
    onOnboardingComplete(heardFrom, value);
  };

  const skip = () => {
    if (step === 0) setStep(1);
    else onOnboardingComplete(heardFrom, '');
  };

  return (
    <div className="onboarding-flow">
      <div className="onboarding-aurora" />
      <div className="onboarding-grid" />
      <AnimatePresence mode="wait">
        {stage === 'welcome' && (
          <motion.div
            key="welcome"
            className="onboarding-welcome"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 180, damping: 18 }}
          >
            <motion.span
              className="onboarding-welcome-hey"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.4 }}
            >
              Hey,
            </motion.span>
            <motion.span
              className="onboarding-welcome-name"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25, duration: 0.5, ease: 'easeOut' }}
            >
              {(user?.displayName || user?.name)?.split(' ')[0] || 'there'}
            </motion.span>
          </motion.div>
        )}

        {stage === 'onboarding' && step === 0 && (
          <motion.div
            key="step-0"
            className="onboarding-card"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
          >
            <h2>How did you hear about us?</h2>
            <p>We're curious how you found Meetora.</p>
            <motion.div className="onboarding-options" variants={listVariants} initial="hidden" animate="show">
              {HEARD_FROM_OPTIONS.map((opt) => (
                <motion.button
                  key={opt}
                  className="onboarding-option"
                  variants={itemVariants}
                  whileHover={{ scale: 1.02, x: 2 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => chooseHeardFrom(opt)}
                >
                  <span>{opt}</span>
                  {ARROW}
                </motion.button>
              ))}
            </motion.div>
            <div className="onboarding-footer">
              <span className="onboarding-dots">
                <span className="onboarding-dot active" />
                <span className="onboarding-dot" />
              </span>
              <button className="onboarding-skip" onClick={skip}>Skip</button>
            </div>
          </motion.div>
        )}

        {stage === 'onboarding' && step === 1 && (
          <motion.div
            key="step-1"
            className="onboarding-card"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
          >
            <h2>What do you do?</h2>
            <p>Builders here come from every background.</p>
            <motion.div className="onboarding-options" variants={listVariants} initial="hidden" animate="show">
              {ROLE_OPTIONS.map((opt) => (
                <motion.button
                  key={opt}
                  className="onboarding-option"
                  variants={itemVariants}
                  whileHover={{ scale: 1.02, x: 2 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => chooseRole(opt)}
                >
                  <span>{opt}</span>
                  {ARROW}
                </motion.button>
              ))}
            </motion.div>
            <div className="onboarding-footer">
              <button className="onboarding-back" onClick={() => setStep(0)}>Back</button>
              <span className="onboarding-dots">
                <span className="onboarding-dot" />
                <span className="onboarding-dot active" />
              </span>
              <button className="onboarding-skip" onClick={skip}>Skip</button>
            </div>
          </motion.div>
        )}

        {stage === 'loading' && (
          <motion.div
            key="loading"
            className="onboarding-loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
          >
            <AnimatedLogo logoSrc={logoSrc} size={80} />
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.5 }}
            >
              Start building your next big thing.<br />Just a moment while we set things up.
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default OnboardingFlow;
