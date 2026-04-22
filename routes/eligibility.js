// ============================================================
// KUCCPS ELIGIBILITY ENGINE
// Filters ALL courses against student's mean grade + subjects
// ============================================================
const { courses, GRADE_MAP } = require("../data/courses");

// Minimum mean grade required per course level
const LEVEL_MINIMUM = {
  Diploma:     "C-",  // value: 5
  Certificate: "D",   // value: 3
  Artisan:     "E",   // value: 1
};

// Convert grade string to numeric value
function gradeValue(grade) {
  return GRADE_MAP[grade] || 0;
}

// Check if student's grade meets the minimum required grade
function meetsGrade(studentGrade, requiredGrade) {
  if (!studentGrade || !requiredGrade) return false;
  return gradeValue(studentGrade) >= gradeValue(requiredGrade);
}

// Check if student meets ALL subject requirements of a course
function meetsSubjectRequirements(studentGrades, subjectRequirements) {
  for (const [subject, minGrade] of Object.entries(subjectRequirements)) {
    const studentGrade = studentGrades[subject];

    // Subject not taken → fail requirement
    if (!studentGrade) return false;

    // Grade below minimum → fail requirement
    if (!meetsGrade(studentGrade, minGrade)) return false;
  }
  return true;
}

// Check if mean grade qualifies for the course level
function qualifiesForLevel(meanValue, level) {
  const minGrade = LEVEL_MINIMUM[level];
  if (!minGrade) return false;
  return meanValue >= gradeValue(minGrade);
}

// ── MAIN EXPORT ───────────────────────────────────────────────
function getEligibleCourses({ meanGrade, subjectGrades }) {
  const meanValue = gradeValue(meanGrade);

  if (!meanValue) {
    return { error: "Invalid mean grade provided.", courses: [] };
  }

  const eligible = [];

  for (const course of courses) {
    // ── STEP 1: Mean grade must qualify for course level ──
    if (!qualifiesForLevel(meanValue, course.level)) continue;

    // ── STEP 2: Mean grade must meet course-specific minimum ──
    if (meanValue < gradeValue(course.minMean)) continue;

    // ── STEP 3: Check all subject requirements ──
    const hasRequirements =
      Object.keys(course.subjectRequirements).length > 0;

    if (hasRequirements) {
      if (!meetsSubjectRequirements(subjectGrades, course.subjectRequirements)) {
        continue;
      }
    }

    eligible.push(course);
  }

  // Sort: Diploma → Certificate → Artisan
  // Within same level: KMTC first, then alphabetical
  eligible.sort((a, b) => {
    const levelOrder = { Diploma: 0, Certificate: 1, Artisan: 2 };
    const levelDiff = levelOrder[a.level] - levelOrder[b.level];
    if (levelDiff !== 0) return levelDiff;
    if (a.source === "KMTC" && b.source !== "KMTC") return -1;
    if (b.source === "KMTC" && a.source !== "KMTC") return 1;
    return a.name.localeCompare(b.name);
  });

  return {
    count: eligible.length,
    meanGrade,
    summary: {
      diplomas: eligible.filter((c) => c.level === "Diploma").length,
      certificates: eligible.filter((c) => c.level === "Certificate").length,
      artisan: eligible.filter((c) => c.level === "Artisan").length,
      kmtc: eligible.filter((c) => c.source === "KMTC").length,
    },
    courses: eligible,
  };
}

module.exports = { getEligibleCourses };
