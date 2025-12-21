const { Schema, model } = require('mongoose');

const caseStudySchema = new Schema({
  exam_id: { type: Schema.Types.ObjectId, ref: 'Exam', required: true },
  title: { type: String, required: true },
  scenario_text: { type: String },
  order_index: { type: Number, default: 0 }
}, { collection: 'case_studies' });

module.exports = model('CaseStudy', caseStudySchema);
