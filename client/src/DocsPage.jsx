import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import './DocsPage.css';

const SECTIONS = [
  {
    id: 'overview',
    title: 'Overview',
    body: 'Meetora turns a plain text description into a fully working website. Type what you want, Meetora generates the HTML, CSS and JS with Gemini, and streams it into view as it builds. Sign in is required to use Meetora, since every build, project, and history entry is tied to your account.',
  },
  {
    id: 'getting-started',
    title: 'Getting started',
    body: 'Sign in with Google on the first screen. New accounts get a short one-time welcome and two quick questions (how you found Meetora, and what you do) — both are skippable. After that you land on the home screen: type a description of the site you want and press Enter. Meetora builds it and drops you into the workspace view where you can keep refining it.',
  },
  {
    id: 'watching-it-build',
    title: 'Watching it build',
    body: 'While Meetora is generating, the preview pane shows the actual code streaming in live, line by line, instead of a blank loading spinner. The label above the chat input tracks the build phase — structuring the layout, styling it, then adding interactivity — based on what has actually appeared in the response so far. Once the stream finishes, the panel swaps over to the real preview.',
  },
  {
    id: 'refining',
    title: 'Refining your build',
    body: 'Inside the workspace, use the chat box on the left to ask for changes. Each message replaces the current preview with an updated version based on your instruction. Click the Meetora logo in the workspace header at any time to return to the home screen and start a fresh build.',
  },
  {
    id: 'attachments',
    title: 'Attaching a file',
    body: 'Use the paperclip icon next to the prompt box to attach a reference file. Images are sent to the model as visual reference for layout, colors, or content. Text and JSON files have their contents included alongside your prompt (up to the first 8,000 characters) so Meetora can build from existing copy or data.',
  },
  {
    id: 'projects',
    title: 'Projects',
    body: 'Use the folder icon next to the chat input to save the current build into a named project. Projects keep every prompt and result you save into them, so you can group related builds together and come back to them later.',
  },
  {
    id: 'history',
    title: 'History',
    body: 'Every generation you make is saved to your build history automatically. Open it from the clock icon in the top bar — entries are grouped by day, and clicking one reloads that exact prompt and result back into the workspace. You can delete individual entries or clear your whole history from the same panel.',
  },
  {
    id: 'usage',
    title: 'Usage & rate limits',
    body: 'Click the meter icon in the top bar to show a live usage bar inside the prompt box. It tracks how many generations you have made today against your daily limit (20 by default) and changes color as you get closer to it.',
  },
  {
    id: 'themes',
    title: 'Light & dark mode',
    body: 'Use the sun and moon icon to switch between light and dark themes. Your choice is remembered the next time you open Meetora.',
  },
  {
    id: 'shortcuts',
    title: 'Keyboard shortcuts',
    body: 'Press Enter in the prompt box to submit. Use Shift+Enter to add a line break without submitting, if your description needs multiple lines.',
  },
  {
    id: 'faq',
    title: 'FAQ & troubleshooting',
    body: 'Why did my build fail? Usually a rate limit or a temporary model issue — the chat log will show the specific error message. Can I export the code? Switch to the Code tab in the workspace to view and copy the raw HTML. Why don’t I see the onboarding questions again? They only run once per account; you can still update how you found us later by asking support to reset it.',
  },
  {
    id: 'about',
    title: 'About Meetora',
    body: 'Meetora is built by Dhara M. This section is intentionally short — it only states what’s verified, rather than filling in team bios or company history that haven’t been confirmed. If you’d like a fuller About page here, share the exact copy you want and it’ll be added.',
  },
];

function DocsPage({ onBack, theme, toggleTheme, logoSrc }) {
  const [active, setActive] = useState('overview');

  return (
    <div className="docs-page">
      <div className="docs-topbar">
        <div className="brand" onClick={onBack}>
          <img src={logoSrc} alt="Meetora" className="brand-mark" />
          <span className="brand-name">Meetora</span>
        </div>
        <div className="docs-topbar-right">
          <span onClick={onBack} className="docs-back">Back to app</span>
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

      <div className="docs-body">
        <div className="docs-sidebar">
          {SECTIONS.map((s) => (
            <div
              key={s.id}
              className={`docs-nav-item ${active === s.id ? 'active' : ''}`}
              onClick={() => setActive(s.id)}
            >
              {s.title}
            </div>
          ))}
        </div>
        <div className="docs-content">
          <AnimatePresence mode="wait">
            {SECTIONS.filter((s) => s.id === active).map((s) => (
              <motion.div
                key={s.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
              >
                <h2>{s.title}</h2>
                <p>{s.body}</p>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

export default DocsPage;