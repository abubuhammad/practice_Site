const mongoose = require('mongoose');
const Exam = require('../models/Exam');
const Question = require('../models/Question');
const CaseStudy = require('../models/CaseStudy');
const Option = require('../models/Option');
const Attempt = require('../models/Attempt');
const HotspotArea = require('../models/HotspotArea');

// Helper: Fisher-Yates shuffle
function shuffleArray(array) {
  const a = Array.isArray(array) ? [...array] : [];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Select and store questions for an attempt (uses Attempt document)
async function selectQuestionsForAttempt(examId, attemptId) {
  // Retrieve available questions
  const allQuestions = await Question.find({ exam_id: examId }).select('_id question_type').lean();
  if (!allQuestions || allQuestions.length === 0) throw new Error('No questions found for this exam');

  const total = allQuestions.length;
  const lower = Math.min(40, total);
  const upper = Math.min(60, total);
  const targetCount = lower <= upper ? Math.floor(Math.random() * (upper - lower + 1)) + lower : total;

  const shuffled = shuffleArray(allQuestions);
  const selected = shuffled.slice(0, targetCount);

  // Build attempt questions array
  const attemptQuestions = [];
  for (let i = 0; i < selected.length; i++) {
    const q = selected[i];
    let optionsOrder = [];

    if (q.question_type !== 'hotspot') {
      const optionRows = await Option.find({ question_id: q._id }).sort({ order_index: 1 }).select('_id').lean();
      const optionIds = optionRows.map(o => o._id.toString());
      optionsOrder = shuffleArray(optionIds);
    }

    attemptQuestions.push({
      question_id: q._id,
      question_order: i + 1,
      options_order: optionsOrder
    });
  }

  // Save to Attempt (replace questions array)
  await Attempt.findByIdAndUpdate(attemptId, { $set: { questions: attemptQuestions } });

  return selected.length;
}

// Get all exams
exports.getAllExams = async (req, res) => {
  try {
    const { path } = req.query;
    const filter = {};
    if (path) filter.path = path;

    const exams = await Exam.find(filter).sort({ code: 1 }).lean();
    res.json({ exams });
  } catch (error) {
    console.error('Get exams error:', error);
    res.status(500).json({ error: 'Failed to fetch exams' });
  }
};

// Get exam details
exports.getExamDetails = async (req, res) => {
  try {
    const { examId } = req.params;
    const exam = await Exam.findById(examId).lean();
    if (!exam) return res.status(404).json({ error: 'Exam not found' });

    const caseStudies = await CaseStudy.find({ exam_id: examId }).sort({ order_index: 1 }).lean();

    res.json({ exam, case_studies: caseStudies });
  } catch (error) {
    console.error('Get exam details error:', error);
    res.status(500).json({ error: 'Failed to fetch exam details' });
  }
};

// Start new exam attempt
exports.startExam = async (req, res) => {
  try {
    const { examId } = req.params;
    const userId = req.user.id;

    const exam = await Exam.findById(examId).lean();
    if (!exam) return res.status(404).json({ error: 'Exam not found' });

    // Create attempt document
    const attempt = await Attempt.create({ user_id: userId, exam_id: examId, start_time: new Date(), completed: false, questions: [] });

    // Select and store questions
    await selectQuestionsForAttempt(examId, attempt._id);

    // Load populated attempt questions with details
    const updatedAttempt = await Attempt.findById(attempt._id).lean();
    const questionsOut = [];

    for (const aq of updatedAttempt.questions) {
      const q = await Question.findById(aq.question_id).lean();
      if (!q) continue;

      const out = {
        id: q._id,
        text: q.text,
        question_type: q.question_type,
        question_order: aq.question_order,
        options_order: aq.options_order,
        case_study_id: q.case_study_id || null
      };

      if (q.question_type === 'hotspot') {
        out.hotspot_data = q.hotspot_data || null;
        const areas = await HotspotArea.find({ question_id: q._id }).sort({ _id: 1 }).lean();
        out.hotspot_areas = areas.map(a => ({ ...a, coordinates: a.coordinates }));
      } else {
        const options = await Option.find({ question_id: q._id }).sort({ order_index: 1 }).select('_id text order_index').lean();
        if (aq.options_order && aq.options_order.length > 0) {
          const optionMap = new Map(options.map(o => [o._id.toString(), o]));
          out.options = aq.options_order.map(id => optionMap.get(id)).filter(Boolean);
        } else {
          out.options = shuffleArray(options);
        }
      }

      if (q.case_study_id) {
        const cs = await CaseStudy.findById(q.case_study_id).lean();
        out.case_study = cs ? { id: cs._id, title: cs.title, scenario_text: cs.scenario_text } : null;
      }

      questionsOut.push(out);
    }

    res.json({
      attempt: { id: attempt._id, time_limit_minutes: exam.time_limit_minutes, total_questions: questionsOut.length },
      questions: questionsOut
    });
  } catch (error) {
    console.error('Start exam error:', error);
    res.status(500).json({ error: 'Failed to start exam' });
  }
};

// Get exam questions for an existing attempt
exports.getExamQuestions = async (req, res) => {
  try {
    const { examId } = req.params;
    const { attempt_id } = req.query;
    const userId = req.user.id;

    const attempt = await Attempt.findOne({ _id: attempt_id, user_id: userId, exam_id: examId }).lean();
    if (!attempt) return res.status(404).json({ error: 'Attempt not found' });

    const questionsOut = [];
    for (const aq of attempt.questions.sort((a,b) => a.question_order - b.question_order)) {
      const q = await Question.findById(aq.question_id).lean();
      if (!q) continue;

      const out = {
        id: q._id,
        text: q.text,
        question_type: q.question_type,
        question_order: aq.question_order,
        options_order: aq.options_order,
        case_study_id: q.case_study_id || null
      };

      if (q.question_type === 'hotspot') {
        out.hotspot_data = q.hotspot_data || null;
        const areas = await HotspotArea.find({ question_id: q._id }).sort({ _id: 1 }).lean();
        out.hotspot_areas = areas.map(a => ({ ...a, coordinates: a.coordinates }));
      } else {
        const options = await Option.find({ question_id: q._id }).sort({ order_index: 1 }).select('_id text order_index').lean();
        if (aq.options_order && aq.options_order.length > 0) {
          const optionMap = new Map(options.map(o => [o._id.toString(), o]));
          out.options = aq.options_order.map(id => optionMap.get(id)).filter(Boolean);
        } else {
          out.options = shuffleArray(options);
        }
      }

      if (q.case_study_id) {
        const cs = await CaseStudy.findById(q.case_study_id).lean();
        out.case_study = cs ? { id: cs._id, title: cs.title, scenario_text: cs.scenario_text } : null;
      }

      questionsOut.push(out);
    }

    res.json({ questions: questionsOut });
  } catch (error) {
    console.error('Get exam questions error:', error);
    res.status(500).json({ error: 'Failed to fetch questions' });
  }
};
