const { Schema, model } = require('mongoose');

const examSchema = new Schema({
  code: { type: String, required: true },
  title: { type: String, required: true },
  description: { type: String },
  path: { type: String },
  time_limit_minutes: { type: Number, default: 0 },
  passing_score: { type: Number, default: 0 },
  total_questions: { type: Number, default: 0 },
  created_at: { type: Date, default: Date.now }
}, { collection: 'exams' });

module.exports = model('Exam', examSchema);
