const { Schema, model } = require('mongoose');

const userSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password_hash: { type: String, required: true },
  role: { type: String, default: 'user', enum: ['user', 'admin'] },
  created_at: { type: Date, default: Date.now }
}, { collection: 'users' });

module.exports = model('User', userSchema);
