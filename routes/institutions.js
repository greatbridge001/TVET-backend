// ============================================================
// INSTITUTIONS ROUTE
// Maps eligible courses to institutions that offer them
// ============================================================
const express = require("express");
const router = express.Router();
const { institutions } = require("../data/institutions");

// GET /api/institutions — return all institutions
router.get("/", (req, res) => {
  res.json({ count: institutions.length, institutions });
});

// POST /api/institutions/for-courses
// Body: { courses: ["Diploma in Nursing", ...] }
// Returns: institutions that offer at least one of the given courses
router.post("/for-courses", (req, res) => {
  const { courses = [] } = req.body;

  if (!Array.isArray(courses) || courses.length === 0) {
    return res.status(400).json({ error: "courses array is required." });
  }

  const courseSet = new Set(courses);
  const matched = [];

  for (const inst of institutions) {
    const offering = inst.courses.filter((c) => courseSet.has(c));
    if (offering.length > 0) {
      matched.push({
        ...inst,
        offeringCourses: offering,
        matchCount: offering.length,
      });
    }
  }

  // Sort by most courses offered
  matched.sort((a, b) => b.matchCount - a.matchCount);

  res.json({ count: matched.length, institutions: matched });
});

// GET /api/institutions/:id — get single institution
router.get("/:id", (req, res) => {
  const inst = institutions.find((i) => i.id === req.params.id);
  if (!inst) return res.status(404).json({ error: "Institution not found." });
  res.json(inst);
});

module.exports = router;
