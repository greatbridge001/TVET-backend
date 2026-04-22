// ============================================================
// KUCCPS CLUSTER POINTS CALCULATOR
// ============================================================
// KUCCPS uses cluster subjects to calculate placement points.
// Each course has a cluster of 4 subjects; the best 4 grades
// from the student's results that match those subjects are used.
// Points = sum of grade values of the best 4 cluster subjects.
// Max = 84 (4 × A = 4 × 12 = 48... scaled to /84 in old system)
// We use a simpler model: sum of grade values (max 48).
// ============================================================

const { GRADE_MAP } = require("../data/courses");

// Default cluster subjects per category when course doesn't define them
const CATEGORY_CLUSTERS = {
  "Health Sciences":    ["Biology", "Chemistry", "English", "Mathematics"],
  "Engineering":        ["Mathematics", "Physics", "Chemistry", "English"],
  "ICT":                ["Mathematics", "Physics", "Computer Studies", "English"],
  "Agriculture":        ["Biology", "Agriculture", "Chemistry", "Mathematics"],
  "Business":           ["Mathematics", "English", "Business Studies", "Kiswahili"],
  "Hospitality & Tourism": ["English", "Home Science", "Business Studies", "Kiswahili"],
  "Arts & Media":       ["Art & Design", "English", "History & Government", "Kiswahili"],
  "Education":          ["English", "Kiswahili", "Biology", "History & Government"],
  "Social Sciences":    ["History & Government", "English", "Geography", "CRE"],
  "Home Science":       ["Home Science", "Biology", "Chemistry", "English"],
  "Law":                ["English", "History & Government", "Kiswahili", "Mathematics"],
  "Aviation":           ["Mathematics", "Physics", "English", "Chemistry"],
  "Transport":          ["Mathematics", "English", "Geography", "Physics"],
  "Sciences":           ["Biology", "Chemistry", "Mathematics", "Physics"],
  "Public Administration": ["History & Government", "English", "Mathematics", "Kiswahili"],
  "Security":           ["History & Government", "English", "Geography", "Kiswahili"],
};

function gradeValue(grade) {
  return GRADE_MAP[grade] || 0;
}

/**
 * Calculate cluster points for a student vs a specific course.
 * Returns { points, maxPoints, percentage, clusterSubjectsUsed }
 */
function calculateClusterPoints(studentGrades, course) {
  // Get the cluster subjects for this course
  const clusterSubjects =
    course.clusterSubjects && course.clusterSubjects.length > 0
      ? course.clusterSubjects
      : CATEGORY_CLUSTERS[course.category] || [];

  if (clusterSubjects.length === 0) {
    // Fallback: use best 4 subjects from student's taken subjects
    const vals = Object.values(studentGrades)
      .map(gradeValue)
      .sort((a, b) => b - a)
      .slice(0, 4);
    const pts = vals.reduce((s, v) => s + v, 0);
    return {
      points: pts,
      maxPoints: 48,
      percentage: Math.round((pts / 48) * 100),
      clusterSubjectsUsed: [],
    };
  }

  // Find the best matching grades for cluster subjects
  let points = 0;
  const used = [];

  for (const subject of clusterSubjects) {
    const grade = studentGrades[subject];
    if (grade) {
      const val = gradeValue(grade);
      points += val;
      used.push({ subject, grade, value: val });
    }
  }

  const maxPoints = clusterSubjects.length * 12; // A grade = 12

  return {
    points,
    maxPoints,
    percentage: Math.round((points / maxPoints) * 100),
    clusterSubjectsUsed: used,
  };
}

/**
 * Add cluster points to a list of eligible courses.
 * Returns courses sorted by cluster points (highest first).
 */
function addClusterPoints(courses, studentGrades) {
  return courses
    .map((course) => {
      const cluster = calculateClusterPoints(studentGrades, course);
      return { ...course, cluster };
    })
    .sort((a, b) => b.cluster.points - a.cluster.points);
}

module.exports = { calculateClusterPoints, addClusterPoints, CATEGORY_CLUSTERS };
