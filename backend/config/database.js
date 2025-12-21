const mongoose = require('mongoose');
require('dotenv').config();

// Use provided connection string if present, otherwise fall back to env vars
// Expected to include credentials and host. We'll set the DB name via options or the URI.
const MONGO_URI = process.env.MONGO_URI || process.env.MONGODB_URI || '';
const DB_NAME = process.env.DB_NAME || process.env.MONGO_DB_NAME || 'practice_site';

if (!MONGO_URI) {
  console.error('❌ No MongoDB connection string provided. Set MONGO_URI or MONGODB_URI.');
} else {
  const uriWithDb = MONGO_URI.includes('?') || MONGO_URI.match(/\/[\w-]+$/)
    ? MONGO_URI
    : `${MONGO_URI}/${DB_NAME}`;

  mongoose.connect(uriWithDb, {
    dbName: DB_NAME,
    useNewUrlParser: true,
    useUnifiedTopology: true
  }).then(() => {
    console.log('✅ MongoDB connected successfully');
  }).catch(err => {
    console.error('❌ MongoDB connection error:', err.message);
  });
}

// Export mongoose to be used for models in controllers
module.exports = mongoose;
