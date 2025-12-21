const mongoose = require('../config/database');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Exam = require('../models/Exam');
const CaseStudy = require('../models/CaseStudy');
const Question = require('../models/Question');
const Option = require('../models/Option');

async function seed() {
  try {
    // Wait for mongoose connection
    if (mongoose.connection.readyState !== 1) {
      console.log('Waiting for MongoDB connection...');
      await new Promise(resolve => mongoose.connection.once('open', resolve));
    }

    console.log('Seeding MongoDB with initial data...');

    // Clear collections (safe for an empty DB)
    await Promise.all([
      User.deleteMany({}),
      Exam.deleteMany({}),
      CaseStudy.deleteMany({}),
      Question.deleteMany({}),
      Option.deleteMany({})
    ]);

    // Create admin user
    const adminPasswordHash = await bcrypt.hash('ChangeMe123!', 10);
    const admin = await User.create({ email: 'admin@example.com', password_hash: adminPasswordHash, role: 'admin' });

    // Create sample exam
    const exam = await Exam.create({ code: 'SAMPLE-1', title: 'Sample Exam', description: 'A seeded sample exam', time_limit_minutes: 30, passing_score: 600, total_questions: 1 });

    // Case study (optional)
    const cs = await CaseStudy.create({ exam_id: exam._id, title: 'Sample Case Study', scenario_text: 'A sample scenario', order_index: 1 });

    // Question and options
    const q = await Question.create({
      exam_id: exam._id,
      case_study_id: cs._id,
      text: 'What is 1 + 1?',
      explanation: 'Basic math',
      question_type: 'single_choice',
      order_index: 1
    });

    const opt1 = await Option.create({ question_id: q._id, text: '1', is_correct: false, order_index: 1 });
    const opt2 = await Option.create({ question_id: q._id, text: '2', is_correct: true, order_index: 2 });

    console.log('Seed complete:');
    console.log('- admin:', admin.email);
    console.log('- exam:', exam.code, exam.title);

    process.exit(0);
  } catch (err) {
    console.error('Seeding error:', err);
    process.exit(1);
  }
}

seed();
