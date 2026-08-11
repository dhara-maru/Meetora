const mongoose = require('mongoose');

const generatedFileSchema = new mongoose.Schema({
  name: String,
  content: String,
}, { _id: false });

const historySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  prompt: { type: String, required: true },
  // `html` is kept as the primary/index page's content for backward
  // compatibility with code paths that only know about a single string.
  // `files` holds the full multi-page set; always populated together.
  html: { type: String, required: true },
  files: [generatedFileSchema],
}, { timestamps: true });

module.exports = mongoose.model('History', historySchema);