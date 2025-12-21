const { Schema, model } = require('mongoose');

const questionSchema = new Schema({
  exam_id: { type: Schema.Types.ObjectId, ref: 'Exam', required: true },
  case_study_id: { type: Schema.Types.ObjectId, ref: 'CaseStudy', default: null },
  text: { type: String, required: true },
  explanation: { type: String, default: '' },
  question_type: { type: String, required: true },
  order_index: { type: Number, default: 0 },
  // Polymorphic fields for advanced question types (stored as subdocuments or raw JSON)
  drag_drop_ordering_data: { type: Schema.Types.Mixed, default: null },
  build_list_data: { type: Schema.Types.Mixed, default: null },
  matching_data: { type: Schema.Types.Mixed, default: null },
  fill_in_blank_data: { type: Schema.Types.Mixed, default: null },
  hotspot_data: { type: Schema.Types.Mixed, default: null },
  sequence_ordering_data: { type: Schema.Types.Mixed, default: null },
  simulation_data: { type: Schema.Types.Mixed, default: null }
}, { collection: 'questions' });

module.exports = model('Question', questionSchema);
