// =============================================================
// KUCCPS CAREER GUIDE — EXPRESS SERVER v2
// =============================================================
require("dotenv").config();
const express = require("express");
const cors    = require("cors");

const app = express();

// ── CORS ──────────────────────────────────────────────────────
const ALLOWED_ORIGINS = [
  process.env.FRONTEND_URL || "http://127.0.0.1:5500",
  "http://127.0.0.1:5500",
  "http://localhost:5500",
  "http://127.0.0.1:3000",
  "http://localhost:3000",
  "null",                    // file:// opened directly in browser
];

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin) || /\.vercel\.app$/.test(origin)) {
      return cb(null, true);
    }
    cb(new Error("Not allowed by CORS"));
  },
  credentials: true,
}));

// ── BODY PARSERS ──────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── ROUTES ────────────────────────────────────────────────────
const paymentRouter      = require("./routes/payment");
const institutionsRouter = require("./routes/institutions");
const reportRouter       = require("./routes/report");
const { getEligibleCourses } = require("./routes/eligibility");
const { addClusterPoints }   = require("./routes/cluster");

app.use("/api/payment",      paymentRouter);
app.use("/api/institutions", institutionsRouter);
app.use("/api/report",       reportRouter);

// POST /api/courses/eligible
app.post("/api/courses/eligible", (req, res) => {
  const { meanGrade, subjectGrades, includeCluster = true } = req.body;
  if (!meanGrade)      return res.status(400).json({ error: "meanGrade is required." });
  if (!subjectGrades)  return res.status(400).json({ error: "subjectGrades is required." });

  const result = getEligibleCourses({ meanGrade, subjectGrades });
  if (includeCluster && result.courses.length > 0) {
    result.courses = addClusterPoints(result.courses, subjectGrades);
  }
  res.json(result);
});

// GET /api/health
app.get("/api/health", (_req, res) => {
  res.json({
    status: "OK",
    service: "KUCCPS Career Guide API v2",
    timestamp: new Date().toISOString(),
  });
});

// 404
app.use((req, res) => res.status(404).json({ error: `Not found: ${req.method} ${req.path}` }));

// ── START ─────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log("\n╔══════════════════════════════════════════╗");
  console.log(`║  KUCCPS API  ·  http://localhost:${PORT}   ║`);
  console.log("╚══════════════════════════════════════════╝\n");
});
