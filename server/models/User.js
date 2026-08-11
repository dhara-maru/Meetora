const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  googleId: { type: String, unique: true, sparse: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: String,
  name: String,
  picture: String,
  heardFrom: { type: String, default: '' },
  role: { type: String, default: '' },
  onboarded: { type: Boolean, default: false },
  displayName: { type: String, default: '' },
  globalInstructions: { type: String, default: '' },
  resetPasswordTokenHash: String,
  resetPasswordExpires: Date,
}, { timestamps: true });

// Applies to every serialized User doc app-wide, not just new routes —
// Mongoose includes all fields by default, so without this any route doing
// res.json({ user }) would leak the password hash and reset token hash.
userSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.passwordHash;
    delete ret.resetPasswordTokenHash;
    delete ret.resetPasswordExpires;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);