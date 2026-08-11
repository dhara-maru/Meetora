const mongoose = require('mongoose');

const generatedFileSchema = new mongoose.Schema({
  name: String,
  content: String,
}, { _id: false });

const chatSchema = new mongoose.Schema({
  prompt: String,
  // `html` is kept as the primary/index page's content for backward
  // compatibility with code paths that only know about a single string.
  // `files` holds the full multi-page set; always populated together.
  html: String,
  files: [generatedFileSchema],
}, { timestamps: true });

const fileSchema = new mongoose.Schema({
  name: String,
  type: String,
  data: String, // base64
}, { _id: false });

const projectSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },
  instructions: { type: String, default: '' },
  files: [fileSchema],
  chats: [chatSchema],
}, { timestamps: true });

module.exports = mongoose.model('Project', projectSchema);