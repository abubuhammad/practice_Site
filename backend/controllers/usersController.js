const Attempt = require('../models/Attempt');
const Exam = require('../models/Exam');

// Get user's attempts
exports.getUserAttempts = async (req, res) => {
  try {
    const userId = req.user.id;

    const attempts = await Attempt.find({ user_id: userId, completed: true })
      .sort({ start_time: -1 })
      .populate('exam_id', 'code title passing_score')
      .lean();

    const formattedAttempts = attempts.map(attempt => ({
      id: attempt._id,
      exam_id: attempt.exam_id ? attempt.exam_id._id : null,
      exam_code: attempt.exam_id ? attempt.exam_id.code : null,
      exam_title: attempt.exam_id ? attempt.exam_id.title : null,
      score: attempt.score || 0,
      passing_score: attempt.exam_id ? attempt.exam_id.passing_score : 0,
      passed: attempt.score >= (attempt.exam_id ? attempt.exam_id.passing_score : 0),
      completed_at: attempt.end_time ? attempt.end_time.toISOString() : null,
      time_taken: attempt.end_time && attempt.start_time ? Math.floor((new Date(attempt.end_time) - new Date(attempt.start_time)) / 1000) : 0
    }));

    res.json({ attempts: formattedAttempts });
  } catch (error) {
    console.error('Get user attempts error:', error);
    res.status(500).json({ error: 'Failed to fetch attempts' });
  }
};

// Get user statistics
exports.getUserStats = async (req, res) => {
  try {
    const userId = req.user.id;
    // Total attempts
    const totalAttempts = await Attempt.countDocuments({ user_id: userId, completed: true });

    // Passed attempts (join with exams via aggregation)
    const passedAgg = await Attempt.aggregate([
      { $match: { user_id: mongoose.Types.ObjectId(userId), completed: true } },
      { $lookup: { from: 'exams', localField: 'exam_id', foreignField: '_id', as: 'exam' } },
      { $unwind: '$exam' },
      { $match: { $expr: { $gte: ['$score', '$exam.passing_score'] } } },
      { $count: 'count' }
    ]);

    const passedAttempts = passedAgg.length > 0 ? passedAgg[0].count : 0;

    // Average score
    const avgAgg = await Attempt.aggregate([
      { $match: { user_id: mongoose.Types.ObjectId(userId), completed: true } },
      { $group: { _id: null, avgScore: { $avg: '$score' } } }
    ]);
    const averageScore = avgAgg.length > 0 ? Math.round(avgAgg[0].avgScore || 0) : 0;

    // Unique exams taken
    const uniqueExamsList = await Attempt.distinct('exam_id', { user_id: userId, completed: true });
    const uniqueExamsCount = uniqueExamsList.length;

    res.json({
      total_attempts: totalAttempts,
      passed_attempts: passedAttempts,
      average_score: averageScore,
      unique_exams: uniqueExamsCount
    });
  } catch (error) {
    console.error('Get user stats error:', error);
    res.status(500).json({ error: 'Failed to fetch statistics' });
  }
};