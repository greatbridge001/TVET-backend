// ============================================================
// REPORT GENERATOR
// Builds a complete career guidance report for a student
// ============================================================
const express = require("express");
const router = express.Router();
const { getEligibleCourses } = require("./eligibility");
const { addClusterPoints } = require("./cluster");
const { institutions } = require("../data/institutions");

// POST /api/report/generate
// Body: { meanGrade, subjectGrades, phone?, indexNumber? }
router.post("/generate", (req, res) => {
  const { meanGrade, subjectGrades, phone, indexNumber } = req.body;

  if (!meanGrade || !subjectGrades) {
    return res.status(400).json({ error: "meanGrade and subjectGrades required." });
  }

  // 1. Get eligible courses
  const eligibilityResult = getEligibleCourses({ meanGrade, subjectGrades });
  const courses = eligibilityResult.courses;

  // 2. Add cluster points
  const coursesWithPoints = addClusterPoints(courses, subjectGrades);

  // 3. Group by category
  const byCategory = {};
  for (const course of coursesWithPoints) {
    if (!byCategory[course.category]) byCategory[course.category] = [];
    byCategory[course.category].push(course);
  }

  // 4. Get top 10 by cluster points
  const topCourses = coursesWithPoints.slice(0, 10);

  // 5. Find institutions for all eligible courses
  const courseNames = new Set(courses.map((c) => c.name));
  const matchedInstitutions = institutions
    .map((inst) => ({
      ...inst,
      offeringCourses: inst.courses.filter((c) => courseNames.has(c)),
    }))
    .filter((inst) => inst.offeringCourses.length > 0)
    .sort((a, b) => b.offeringCourses.length - a.offeringCourses.length);

  // 6. Build student grade summary
  const gradeMap = { A:12,"A-":11,"B+":10,B:9,"B-":8,"C+":7,C:6,"C-":5,"D+":4,D:3,"D-":2,E:1 };
  const subjectCount = Object.keys(subjectGrades).length;
  const totalPoints = Object.values(subjectGrades).reduce((s, g) => s + (gradeMap[g] || 0), 0);
  const avgPoints = subjectCount > 0 ? (totalPoints / subjectCount).toFixed(1) : 0;

  // 7. Career pathways summary
  const pathways = [];
  const cats = Object.keys(byCategory);
  if (cats.includes("Health Sciences")) pathways.push({ icon: "🏥", name: "Healthcare & Medicine", count: byCategory["Health Sciences"].length });
  if (cats.includes("Engineering")) pathways.push({ icon: "⚙️", name: "Engineering & Technology", count: byCategory["Engineering"].length });
  if (cats.includes("ICT")) pathways.push({ icon: "💻", name: "Information Technology", count: byCategory["ICT"].length });
  if (cats.includes("Business")) pathways.push({ icon: "💼", name: "Business & Commerce", count: byCategory["Business"].length });
  if (cats.includes("Agriculture")) pathways.push({ icon: "🌾", name: "Agriculture & Environment", count: byCategory["Agriculture"].length });
  if (cats.includes("Hospitality & Tourism")) pathways.push({ icon: "🍽️", name: "Hospitality & Tourism", count: byCategory["Hospitality & Tourism"].length });
  if (cats.includes("Arts & Media")) pathways.push({ icon: "🎨", name: "Arts, Design & Media", count: byCategory["Arts & Media"].length });
  if (cats.includes("Education")) pathways.push({ icon: "📚", name: "Education", count: byCategory["Education"].length });
  if (cats.includes("Social Sciences")) pathways.push({ icon: "🤝", name: "Social Sciences", count: byCategory["Social Sciences"].length });

  // Sort pathways by count
  pathways.sort((a, b) => b.count - a.count);

  const report = {
    generatedAt: new Date().toISOString(),
    student: {
      indexNumber: indexNumber || "Not provided",
      phone: phone || "Not provided",
      meanGrade,
      subjectsEntered: subjectCount,
      totalPoints,
      avgPoints,
      subjectGrades,
    },
    summary: {
      ...eligibilityResult.summary,
      totalEligible: eligibilityResult.count,
      institutionsOffering: matchedInstitutions.length,
    },
    pathways,
    topCoursesByClusterPoints: topCourses,
    allCourses: coursesWithPoints,
    byCategory,
    institutions: matchedInstitutions.slice(0, 20), // top 20
  };

  res.json(report);
});

module.exports = router;
