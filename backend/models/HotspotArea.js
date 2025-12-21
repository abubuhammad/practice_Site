const { Schema, model } = require('mongoose');

const hotspotAreaSchema = new Schema({
  question_id: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
  label: { type: String },
  area_type: { type: String, default: 'polygon' },
  coordinates: { type: Schema.Types.Mixed, required: true }
}, { collection: 'hotspot_areas' });

module.exports = model('HotspotArea', hotspotAreaSchema);
