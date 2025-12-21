const { Schema, model } = require('mongoose');

const answerSchema = new Schema({
  attempt_id: { type: Schema.Types.ObjectId, ref: 'Attempt', required: true },
  question_id: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
  selected_option_ids: { type: [Schema.Types.ObjectId], default: [] },
  answer_data: { type: Schema.Types.Mixed, default: null },
  marked_for_review: { type: Boolean, default: false },
  is_correct: { type: Boolean, default: false }
}, { collection: 'answers' });

module.exports = model('Answer', answerSchema);
