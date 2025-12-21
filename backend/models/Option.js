const { Schema, model } = require('mongoose');

const optionSchema = new Schema({
  question_id: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
  text: { type: String, required: true },
  is_correct: { type: Boolean, default: false },
  order_index: { type: Number, default: 0 }
}, { collection: 'options' });

module.exports = model('Option', optionSchema);
