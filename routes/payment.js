// =============================================================
// PAYMENT ROUTE — PayHero STK Push (bulletproof implementation)
// =============================================================
const express = require("express");
const router  = express.Router();
const axios   = require("axios");

// ── In-memory store (replace with DB in production) ──────────
// Structure: { [sessionId]: { status, phone, ref, createdAt, demo } }
const store = {};

// ── Config ────────────────────────────────────────────────────
const PAYHERO_URL    = "https://backend.payhero.co.ke/api/v2/payments";
const PAYMENT_AMOUNT = 100; // KES 100

function basicAuth() {
  const u = process.env.PAYHERO_USERNAME;
  const p = process.env.PAYHERO_PASSWORD;
  return "Basic " + Buffer.from(`${u}:${p}`).toString("base64");
}

function credsMissing() {
  const u = process.env.PAYHERO_USERNAME;
  const p = process.env.PAYHERO_PASSWORD;
  const c = process.env.PAYHERO_CHANNEL_ID;
  return !u || !p || !c || u === "your_payhero_username_here";
}

function formatPhone(raw) {
  let p = String(raw).replace(/\s|-/g, "");
  if (p.startsWith("+"))  p = p.slice(1);
  if (p.startsWith("0"))  p = "254" + p.slice(1);
  if (/^[71]/.test(p))    p = "254" + p;
  return p;
}

function makeRef(sessionId) {
  return `KUCCPS-${sessionId}-${Date.now()}`;
}

// Expire pending payments after 5 minutes
function checkExpiry(sessionId) {
  const rec = store[sessionId];
  if (rec && rec.status === "pending") {
    if (Date.now() - rec.createdAt > 300_000) {
      store[sessionId].status = "expired";
    }
  }
}

// =============================================================
// POST /api/payment/initiate
// Body: { phone: "0712345678", sessionId: "ABCDEF123" }
// =============================================================
router.post("/initiate", async (req, res) => {
  const { phone, sessionId } = req.body;

  if (!phone || !sessionId) {
    return res.status(400).json({ success: false, message: "phone and sessionId are required." });
  }

  const formatted = formatPhone(phone);
  if (!/^2547\d{8}$|^2541\d{8}$/.test(formatted)) {
    return res.status(400).json({ success: false, message: "Invalid Safaricom number. Use format 0712345678." });
  }

  const ref = makeRef(sessionId);

  // ── DEMO MODE (no real credentials) ──────────────────────
  if (credsMissing()) {
    console.log("[DEMO] Simulating payment for:", formatted);
    store[sessionId] = { status: "pending", phone: formatted, ref, demo: true, createdAt: Date.now() };
    return res.json({
      success: true, demo: true,
      message: "Demo mode: Use the confirm button to simulate payment.",
      reference: ref, sessionId,
    });
  }

  // ── REAL PAYHERO STK PUSH ─────────────────────────────────
  try {
    const payload = {
      amount:             PAYMENT_AMOUNT,
      phone_number:       formatted,
      channel_id:         parseInt(process.env.PAYHERO_CHANNEL_ID),
      provider:           "m-pesa",
      external_reference: ref,
      customer_name:      "KUCCPS Student",
      callback_url:       process.env.CALLBACK_URL,
    };

    console.log("[PayHero] STK Push →", { phone: formatted, ref });

    const response = await axios.post(PAYHERO_URL, payload, {
      headers: { Authorization: basicAuth(), "Content-Type": "application/json" },
      timeout: 20_000,
    });

    console.log("[PayHero] Response →", response.data);

    store[sessionId] = {
      status:    "pending",
      phone:     formatted,
      ref,
      demo:      false,
      payheroId: response.data?.reference || null,
      createdAt: Date.now(),
    };

    return res.json({
      success: true, demo: false,
      message: "STK Push sent! Enter your M-Pesa PIN on your phone.",
      reference: ref, sessionId,
    });

  } catch (err) {
    const errMsg = err.response?.data?.message || err.message || "STK Push failed.";
    console.error("[PayHero] Error →", errMsg);
    return res.status(502).json({ success: false, message: errMsg });
  }
});

// =============================================================
// GET /api/payment/status/:sessionId
// Frontend polls this every 5 seconds after STK push
// =============================================================
router.get("/status/:sessionId", (req, res) => {
  const { sessionId } = req.params;
  const rec = store[sessionId];
  if (!rec) return res.json({ status: "not_found" });

  checkExpiry(sessionId);
  res.json({ status: store[sessionId].status, demo: rec.demo || false });
});

// =============================================================
// POST /api/payment/callback
// PayHero calls this URL after the user pays (or fails)
// Set this URL in your PayHero dashboard under Callbacks
// =============================================================
router.post("/callback", (req, res) => {
  const data = req.body;
  console.log("[PayHero Callback] →", JSON.stringify(data, null, 2));

  // PayHero wraps the real payload inside data.response
  // Top-level data.status is a boolean (true/false), NOT the payment status
  const payload = data.response || data;

  const extRef = payload.ExternalReference
               || payload.external_reference
               || payload.MerchantRequestID
               || data.ExternalReference
               || data.external_reference;

  const resultCode = payload.ResultCode;
  const statusStr  = (payload.Status || payload.status || "").toString().toLowerCase();

  // Success when ResultCode === 0  OR  Status === "Success"
  const isSuccess = resultCode === 0 || resultCode === "0"
                 || statusStr === "success";

  console.log(`[PayHero] extRef=${extRef} resultCode=${resultCode} status=${statusStr} isSuccess=${isSuccess}`);

  if (extRef) {
    for (const [sid, rec] of Object.entries(store)) {
      if (rec.ref === extRef) {
        if (isSuccess) {
          store[sid].status = "success";
          console.log(`[PayHero] ✅ Payment SUCCESS for session: ${sid}`);
        } else {
          store[sid].status = "failed";
          console.log(`[PayHero] ❌ Payment FAILED for session: ${sid}`);
        }
        break;
      }
    }
  }

  // Always respond 200 so PayHero knows we received the callback
  res.status(200).json({ received: true });
});

// =============================================================
// POST /api/payment/demo-confirm/:sessionId
// ONLY for testing when PayHero is not configured
// =============================================================
router.post("/demo-confirm/:sessionId", (req, res) => {
  const { sessionId } = req.params;
  if (!store[sessionId]) {
    return res.status(404).json({ success: false, message: "Session not found." });
  }
  store[sessionId].status = "success";
  console.log(`[DEMO] ✅ Confirmed payment for session: ${sessionId}`);
  res.json({ success: true });
});

// =============================================================
// POST /api/payment/verify
// Extra safety: frontend calls this before showing results
// =============================================================
router.post("/verify", (req, res) => {
  const { sessionId } = req.body;
  if (!sessionId) return res.status(400).json({ verified: false });
  const rec = store[sessionId];
  res.json({ verified: rec?.status === "success", demo: rec?.demo || false });
});

module.exports = router;