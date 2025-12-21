const { Schema, model } = require('mongoose');

const attemptQuestionSchema = new Schema({
  question_id: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
  question_order: { type: Number, required: true },
  options_order: { type: [Schema.Types.ObjectId], default: [] }
}, { _id: false });

const attemptSchema = new Schema({
  user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  exam_id: { type: Schema.Types.ObjectId, ref: 'Exam', required: true },
  start_time: { type: Date, default: Date.now },
  end_time: { type: Date, default: null },
  score: { type: Number, default: 0 },
  completed: { type: Boolean, default: false },
  time_remaining_seconds: { type: Number, default: 0 },
  questions: { type: [attemptQuestionSchema], default: [] }
}, { collection: 'attempts' });

module.exports = model('Attempt', attemptSchema);
