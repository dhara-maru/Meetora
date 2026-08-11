const express = require('express');
const cors = require('cors');
require('dotenv').config();
const mongoose = require('mongoose');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { OAuth2Client } = require('google-auth-library');
const User = require('./models/User');
const Project = require('./models/Project');
const History = require('./models/History');

// One bad request should never take the whole server down for every user.
// Log with full detail so a recurrence is actually diagnosable (nodemon's
// own console output isn't captured anywhere durable today).
process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err);
});

const app = express();

// CLIENT_URL can be a comma-separated list (e.g. a custom domain plus the
// Render URL). Falls back to allowing any origin when unset, so local dev
// and any deploy missing this var still works.
const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
app.use(cors(allowedOrigins.length ? { origin: allowedOrigins } : undefined));

// Most routes only ever receive small JSON bodies (ids, short strings).
// Routes that accept base64 file data or full generated HTML need a much
// higher ceiling — express.json()'s default limit is 100kb, which the
// file-attachment and project features would blow past immediately.
const smallBody = express.json();
const largeBody = express.json({ limit: '15mb' });

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB connected'))
  .catch((err) => console.error('MongoDB connection failed', err));

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Fallback chain: if the primary model is rate-limited (or briefly down),
// automatically try the next one instead of failing the request outright.
// GEMINI_MODELS (comma-separated) overrides this entirely; otherwise the
// configured GEMINI_MODEL is tried first, then these free-tier flash models.
const DEFAULT_FALLBACK_MODELS = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-3.5-flash', 'gemini-pro-latest'];
const MODEL_IDS = process.env.GEMINI_MODELS
  ? process.env.GEMINI_MODELS.split(',').map((s) => s.trim()).filter(Boolean)
  : [...new Set([process.env.GEMINI_MODEL, ...DEFAULT_FALLBACK_MODELS].filter(Boolean))];
const modelInstances = new Map(MODEL_IDS.map((id) => [id, genAI.getGenerativeModel({ model: id })]));

console.log('[generate] model fallback chain:', MODEL_IDS.join(' -> '));

function isRetryableModelError(err) {
  const status = err.status || err.httpStatus;
  if (status === 429 || (status >= 500 && status < 600)) return true;
  return /quota|rate limit|resource_exhausted|overloaded|unavailable/i.test(err.message || '');
}
const authClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const mailer = process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD
  ? nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
    })
  : null;

async function sendPasswordResetEmail(to, resetUrl) {
  // Always logged, so the reset flow is testable before real Gmail
  // credentials are configured (and useful as a dev aid afterward too).
  console.log(`[auth] password reset link for ${to}: ${resetUrl}`);
  if (!mailer) {
    console.warn('[auth] GMAIL_USER/GMAIL_APP_PASSWORD not set — email not actually sent, see link above.');
    return;
  }
  try {
    await mailer.sendMail({
      from: `Meetora <${process.env.GMAIL_USER}>`,
      to,
      subject: 'Reset your Meetora password',
      html: `<p>Click the link below to reset your password. This link expires in 1 hour.</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>If you didn't request this, you can ignore this email.</p>`,
    });
  } catch (err) {
    console.error('[auth] failed to send password reset email:', err.message);
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// A self-imposed display cap, not derived from Gemini's actual per-model
// quotas — scaled up proportionally now that MODEL_IDS.length models are
// tried in a fallback chain instead of just one.
const DAILY_LIMIT = 20 * MODEL_IDS.length;

function stripFences(text) {
  return text.replace(/```html/g, '').replace(/```/g, '').trim();
}

const ALLOWED_FILE_EXTENSIONS = ['.html', '.css', '.js', '.json', '.txt'];

// These names become Mongo field values, blob-URL map keys client-side, and
// eventually zip entry paths — unsanitized, a name like "../../evil.html"
// is a classic Zip Slip vector. Flatten to a bare filename and allowlist the
// extension rather than trying to blacklist every dangerous pattern.
function sanitizeFileName(rawName) {
  let name = (rawName || '').replace(/\0/g, '').replace(/\\/g, '/');
  name = name.split('/').pop() || '';
  name = name.replace(/^\.+/, '');
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : '';
  if (!name || !ALLOWED_FILE_EXTENSIONS.includes(ext)) return null;
  return name;
}

// Parses the nonce-delimited multi-file stream format into [{name, content}].
// The nonce (generated fresh per request) makes the boundary marker
// cryptographically unlikely to collide with anything the model legitimately
// emits as content (e.g. a page that discusses this very format). Dedupes by
// name (last occurrence wins) in case the model repeats a marker.
function parseFiles(text, nonce) {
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

function getPrimaryFile(files) {
  return files.find((f) => f.name === 'index.html') || files.find((f) => f.name.endsWith('.html')) || files[0] || null;
}

// A follow-up edit is instructed to only re-emit changed files. This merges
// that partial response into the previous full set by name, so an unedited
// page is never silently dropped from what gets persisted.
function mergeFiles(previousFiles, newFiles) {
  if (!previousFiles || previousFiles.length === 0) return newFiles;
  const merged = previousFiles.map((f) => ({ ...f }));
  for (const nf of newFiles) {
    const idx = merged.findIndex((f) => f.name === nf.name);
    if (idx >= 0) merged[idx] = nf;
    else merged.push(nf);
  }
  return merged;
}

const PROJECT_FILES_MAX_BYTES = 4 * 1024 * 1024; // combined raw bytes across all of a project's files

function isSupportedFileType(type) {
  return !!type && (type.startsWith('image/') || type.startsWith('text/') || type === 'application/json');
}

function validateProjectFiles(files) {
  if (!files || files.length === 0) return null;
  let totalBytes = 0;
  for (const f of files) {
    if (!isSupportedFileType(f.type)) {
      return `Unsupported file type for "${f.name || 'file'}": ${f.type}`;
    }
    totalBytes += Math.floor((f.data || '').length * 0.75); // base64 -> raw byte estimate
  }
  if (totalBytes > PROJECT_FILES_MAX_BYTES) {
    return `Project files total ~${(totalBytes / (1024 * 1024)).toFixed(1)}MB, which exceeds the 4MB combined limit`;
  }
  return null;
}

app.get('/', (req, res) => {
  res.send('Server is running');
});

app.get('/usage/:userId', async (req, res) => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const count = await History.countDocuments({
      userId: req.params.userId,
      createdAt: { $gte: startOfToday },
    });
    res.json({ count, limit: DAILY_LIMIT });
  } catch (err) {
    res.status(500).json({ error: 'Could not load usage' });
  }
});

app.post('/auth/google', smallBody, async (req, res) => {
  const { credential } = req.body;
  let payload;
  try {
    const ticket = await authClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    payload = ticket.getPayload();
  } catch (err) {
    console.error('[auth/google] token verification failed:', err.message);
    return res.status(401).json({ error: 'Invalid Google token' });
  }

  try {
    let user = await User.findOne({ googleId: payload.sub });
    if (!user) {
      // Google verified ownership of this email via its own OAuth flow, so
      // it's safe to link it to an existing email/password account rather
      // than fail on the now-unique email index (or worse, create a
      // duplicate account for the same person).
      user = await User.findOne({ email: payload.email });
      if (user) {
        user.googleId = payload.sub;
        user.picture = user.picture || payload.picture;
        user.name = user.name || payload.name;
        await user.save();
      } else {
        user = await User.create({
          googleId: payload.sub,
          email: payload.email,
          name: payload.name,
          picture: payload.picture,
        });
      }
    }
    res.json({ user });
  } catch (err) {
    console.error('[auth/google] database error:', err.message);
    res.status(500).json({ error: 'Could not reach the database' });
  }
});

app.post('/auth/signup', smallBody, async (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !EMAIL_RE.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address' });
  }
  if (!password || password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }

  try {
    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      const message = existing.passwordHash
        ? 'An account with this email already exists'
        : 'This email is linked to a Google account — sign in with Google instead';
      return res.status(409).json({ error: message });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      email,
      passwordHash,
      name: name || email.split('@')[0],
    });
    res.json({ user });
  } catch (err) {
    console.error('[auth/signup] failed:', err.message);
    res.status(500).json({ error: 'Could not create account' });
  }
});

app.post('/auth/login', smallBody, async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || !user.passwordHash) {
      const message = user && !user.passwordHash
        ? 'This email is linked to a Google account — sign in with Google instead'
        : 'Invalid email or password';
      return res.status(401).json({ error: message });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    res.json({ user });
  } catch (err) {
    console.error('[auth/login] failed:', err.message);
    res.status(500).json({ error: 'Could not sign in' });
  }
});

app.post('/auth/forgot-password', smallBody, async (req, res) => {
  const { email } = req.body;
  const genericMessage = 'If an account exists for that email, we\'ve sent a reset link.';

  if (!email) return res.json({ message: genericMessage });

  try {
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (user) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      user.resetPasswordTokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      user.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();

      const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
      const resetUrl = `${clientUrl}/?token=${rawToken}`;
      await sendPasswordResetEmail(user.email, resetUrl);
    }
  } catch (err) {
    console.error('[auth/forgot-password] failed:', err.message);
  }

  // Always the same response, whether the email existed, the token save
  // succeeded, or the send succeeded — this endpoint needs no guessed
  // secret to probe, so it's held to a stricter no-enumeration standard.
  res.json({ message: genericMessage });
});

app.post('/auth/reset-password', smallBody, async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password) {
    return res.status(400).json({ error: 'Token and new password are required' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }

  try {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpires: { $gt: new Date() },
    });
    if (!user) {
      return res.status(400).json({ error: 'This reset link is invalid or has expired' });
    }

    user.passwordHash = await bcrypt.hash(password, 10);
    user.resetPasswordTokenHash = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    res.json({ user });
  } catch (err) {
    console.error('[auth/reset-password] failed:', err.message);
    res.status(500).json({ error: 'Could not reset password' });
  }
});

app.patch('/users/:id/onboarding', smallBody, async (req, res) => {
  const { heardFrom, role } = req.body;
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { heardFrom: heardFrom || '', role: role || '', onboarded: true },
      { new: true }
    );
    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: 'Could not save onboarding answers' });
  }
});

app.patch('/users/:id/settings', largeBody, async (req, res) => {
  const { displayName, role, globalInstructions, picture } = req.body;

  if (picture !== undefined && picture && !/^data:image\/(png|jpe?g|gif|webp);base64,/.test(picture)) {
    return res.status(400).json({ error: 'Avatar must be an uploaded image' });
  }
  if (picture && picture.length > 2 * 1024 * 1024) {
    return res.status(400).json({ error: 'Avatar image is too large (max ~1.5MB)' });
  }

  const update = {};
  if (displayName !== undefined) update.displayName = displayName;
  if (role !== undefined) update.role = role;
  if (globalInstructions !== undefined) update.globalInstructions = globalInstructions;
  if (picture !== undefined) update.picture = picture;

  try {
    const user = await User.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: 'Could not save settings' });
  }
});

app.post('/projects', largeBody, async (req, res) => {
  const { userId, name, instructions, files } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Project name is required' });
  }
  const fileError = validateProjectFiles(files);
  if (fileError) return res.status(400).json({ error: fileError });
  try {
    const project = await Project.create({
      userId,
      name: name.trim(),
      instructions: instructions || '',
      files: files || [],
      chats: [],
    });
    res.json(project);
  } catch (err) {
    res.status(500).json({ error: 'Could not create project' });
  }
});

app.patch('/projects/:id', largeBody, async (req, res) => {
  const { name, instructions, files } = req.body;
  if (name !== undefined && !name.trim()) {
    return res.status(400).json({ error: 'Project name cannot be empty' });
  }
  if (files !== undefined) {
    const fileError = validateProjectFiles(files);
    if (fileError) return res.status(400).json({ error: fileError });
  }
  const update = {};
  if (name !== undefined) update.name = name.trim();
  if (instructions !== undefined) update.instructions = instructions;
  if (files !== undefined) update.files = files;
  try {
    const project = await Project.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!project) return res.status(404).json({ error: 'Project not found' });
    res.json(project);
  } catch (err) {
    res.status(500).json({ error: 'Could not update project' });
  }
});

app.delete('/projects/:id', async (req, res) => {
  try {
    const project = await Project.findByIdAndDelete(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Could not delete project' });
  }
});

app.get('/projects/:userId', async (req, res) => {
  try {
    const projects = await Project.find({ userId: req.params.userId })
      .select('-chats.html -chats.files -files.data')
      .sort({ updatedAt: -1 });
    res.json(projects);
  } catch (err) {
    res.status(500).json({ error: 'Could not load projects' });
  }
});

app.get('/projects/single/:id', async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ error: 'Project not found' });
    res.json(project);
  } catch (err) {
    res.status(500).json({ error: 'Could not load project' });
  }
});

app.post('/projects/:id/chats', largeBody, async (req, res) => {
  const { prompt, html, files } = req.body;
  // Accept the new multi-file shape, but fall back to wrapping a legacy
  // single `html` string so this endpoint keeps working for any stale
  // client build. `html` is always (re)derived server-side from the actual
  // file set, never trusted as-sent, so the two fields can't drift apart.
  const finalFiles = Array.isArray(files) && files.length ? files : (html ? [{ name: 'index.html', content: html }] : []);
  const primaryContent = getPrimaryFile(finalFiles)?.content || html || '';
  try {
    const project = await Project.findByIdAndUpdate(
      req.params.id,
      { $push: { chats: { prompt, html: primaryContent, files: finalFiles } } },
      { new: true }
    );
    if (!project) return res.status(404).json({ error: 'Project not found' });
    res.json(project);
  } catch (err) {
    res.status(500).json({ error: 'Could not save to project' });
  }
});

app.get('/history/:userId', async (req, res) => {
  try {
    const entries = await History.find({ userId: req.params.userId }).sort({ createdAt: -1 });
    res.json(entries);
  } catch (err) {
    res.status(500).json({ error: 'Could not load history' });
  }
});

app.delete('/history/:id', async (req, res) => {
  try {
    await History.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Could not delete entry' });
  }
});

app.delete('/history/clear/:userId', async (req, res) => {
  try {
    await History.deleteMany({ userId: req.params.userId });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Could not clear history' });
  }
});

app.post('/generate', largeBody, async (req, res) => {
  const { prompt, fileData, fileType, fileName, userId, projectId, previousFiles } = req.body;
  if (!prompt) return res.status(400).json({ error: 'Prompt is required' });

  // The client generates this and sends it along so both sides agree on the
  // exact boundary marker without an extra round trip; fall back to
  // generating our own only if an old/stale client omitted it.
  const nonce = req.body.nonce || crypto.randomBytes(4).toString('hex');

  let accumulated = '';
  let aborted = false;
  const controller = new AbortController();
  // Must listen on `res`, not `req` — express.json() has already fully
  // consumed the request body by the time this handler runs, so `req`'s
  // own 'close' fires almost immediately regardless of client connection state.
  res.on('close', () => {
    aborted = true;
    controller.abort();
  });

  try {
    const [project, user] = await Promise.all([
      projectId ? Project.findById(projectId) : null,
      userId ? User.findById(userId) : null,
    ]);

    const isImage = fileType && fileType.startsWith('image/');
    const isText = fileType && (fileType.startsWith('text/') || fileType === 'application/json');

    // Ordered text segments (joined at the end) rather than one glued
    // template string, so global/project instructions, previous-version
    // context, and project files can all slot in BEFORE the actual request
    // line, with the output-format rules kept last (recency helps
    // instruction-following). General-to-specific: user's global
    // instructions apply everywhere, project instructions narrow that down.
    const segments = [];
    const imageParts = [];

    segments.push(
      'You are a code generator that builds websites, which may be a single page or multiple pages depending on the request.'
    );

    if (user?.globalInstructions) {
      segments.push(`User's general instructions (apply to everything they build): ${user.globalInstructions}`);
    }

    if (project?.instructions) {
      segments.push(`Project instructions (apply to every build in this project): ${project.instructions}`);
    }

    let isFollowUp = false;
    if (previousFiles && previousFiles.length) {
      isFollowUp = true;
      const serialized = previousFiles.map((f) => `===FILE:${nonce}:${f.name}===\n${f.content}`).join('\n\n');
      segments.push(
        `Here is the current site's complete file set. This is a follow-up edit — apply the requested change below and output ONLY the file(s) that actually need to change (never re-emit unchanged files):\n\n${serialized}`
      );
    }

    if (project?.files?.length) {
      for (const f of project.files) {
        if (f.type?.startsWith('image/')) {
          imageParts.push({ inlineData: { mimeType: f.type, data: f.data } });
          segments.push(`Use the attached project reference image "${f.name}" as visual reference where relevant.`);
        } else if (f.type?.startsWith('text/') || f.type === 'application/json') {
          const decoded = Buffer.from(f.data, 'base64').toString('utf-8');
          segments.push(`Project reference file "${f.name}":\n${decoded.slice(0, 8000)}`);
        }
      }
    }

    segments.push(`The user's request: "${prompt}"`);

    if (isImage && fileData) {
      imageParts.push({ inlineData: { mimeType: fileType, data: fileData } });
      segments.push('Use the attached image as visual reference for layout, colors, or content where relevant.');
    }

    if (isText && fileData) {
      const decoded = Buffer.from(fileData, 'base64').toString('utf-8');
      segments.push(`Here is the content of the attached file "${fileName}" to use as reference:\n${decoded.slice(0, 8000)}`);
    }

    segments.push(`Rules:
- Output one or more files. Precede EACH file with its own marker line in exactly this format: ===FILE:${nonce}:<filename>===
- Use plain filenames only (e.g. "index.html", "about.html", "styles.css", "script.js") — no folders or paths.
- Decide based on the request whether a single page is enough, or multiple pages are warranted (e.g. a site with distinct Home/About/Contact sections should be separate .html files). If pages share styling or behavior, put it in one shared styles.css and/or script.js referenced via <link rel="stylesheet" href="styles.css"> / <script src="script.js"> instead of repeating it inline in every page.${isFollowUp ? '\n- This is a follow-up edit — output ONLY the file(s) that actually changed, nothing unchanged.' : ''}
- Never use the exact "===FILE:${nonce}:" marker syntax anywhere except as a real file boundary — not in comments, examples, or discussion of this format.
- No markdown code fences, no explanation outside the file markers, no backticks.`);

    const contentParts = [...imageParts, { text: segments.join('\n\n') }];

    // Try each model in the fallback chain in order. Only a quota/rate-limit
    // or transient server error advances to the next one — a genuine request
    // error (bad prompt, safety block) fails fast instead of repeating the
    // same failure across every model. Nothing has been written to `res` yet
    // at this point, so switching models mid-loop is safe.
    let stream = null;
    let usedModel = null;
    let lastErr = null;

    for (const modelId of MODEL_IDS) {
      try {
        // Aborting only stops the server from reading/forwarding further
        // chunks — it does not cancel the request on Gemini's side or
        // reduce usage cost.
        const result = await modelInstances.get(modelId).generateContentStream(contentParts, { signal: controller.signal });
        stream = result.stream;
        usedModel = modelId;
        break;
      } catch (err) {
        lastErr = err;
        if (!isRetryableModelError(err)) throw err;
        console.warn(`[generate] model "${modelId}" unavailable, trying next in chain:`, err.message);
      }
    }

    if (!stream) throw lastErr || new Error('All models are currently unavailable');
    console.log(`[generate] using model: ${usedModel}`);

    res.status(200).set('Content-Type', 'text/plain; charset=utf-8');
    res.flushHeaders();

    for await (const chunk of stream) {
      if (aborted) break;
      const text = chunk.text();
      accumulated += text;
      res.write(text);
    }

    if (!aborted) {
      const parsedFiles = parseFiles(accumulated, nonce);
      const finalFiles = mergeFiles(previousFiles, parsedFiles);
      const primary = getPrimaryFile(finalFiles);
      // Parsing should always yield at least one file when the model followed
      // the marker format; this is a safety net for a malformed response
      // rather than the expected path.
      const cleanedHtml = primary ? primary.content : stripFences(accumulated);

      const writes = [];
      if (userId) {
        writes.push(
          History.create({ userId, prompt, html: cleanedHtml, files: finalFiles }).catch((e) =>
            console.error('[generate] History save failed:', e.message)
          )
        );
      }
      if (projectId) {
        writes.push(
          Project.findByIdAndUpdate(projectId, { $push: { chats: { prompt, html: cleanedHtml, files: finalFiles } } }).catch((e) =>
            console.error('[generate] Project chat save failed:', e.message)
          )
        );
      }
      await Promise.all(writes);
    }
  } catch (err) {
    console.error('[generate] failed:', err.message);
    if (!res.headersSent) res.status(500).json({ error: 'Generation failed' });
  } finally {
    if (!res.writableEnded) res.end();
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
