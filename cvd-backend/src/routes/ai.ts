import express, { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  optionalAuth,
  type AuthenticatedRequest,
} from "../middleware/auth.js";
import {
  CURRENT_MODEL_NAME,
  streamAIHealthResponse,
  type HealthContext,
  validateHealthContext,
} from "../services/aiHealthAgent.js";
import { CVDReport } from "../models/CVDReport.js";

const router: Router = express.Router();

// /chat is open to everyone and every question costs money at OpenAI.
// So it gets a much tighter limit than the rest of the API, and short questions only.
const chatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // questions per IP in that time
  message: { error: "Too many questions. Please try again in a few minutes." },
});
const MAX_QUESTION_LENGTH = 500;

// POST /api/ai/chat - Streaming answer to one general heart-health question.
// No account needed.
// Body: { message, context?: { riskPercentage, framinghamPercentage } }
// The context is the result the user is looking at in the calculator. Without
// it, a signed-in user's latest saved result is used.
router.post(
  "/chat",
  chatLimiter,
  optionalAuth,
  async (req: AuthenticatedRequest, res): Promise<void> => {
    try {
      const { message, context: sentContext } = req.body;

      if (!message || typeof message !== "string") {
        res.status(400).json({
          error: "Message is required and must be a string",
        });
        return;
      }
      if (message.length > MAX_QUESTION_LENGTH) {
        res.status(400).json({
          error: `Questions can be at most ${MAX_QUESTION_LENGTH} characters long`,
        });
        return;
      }

      // Only numbers between 0 and 100 get through validateHealthContext.
      const context: HealthContext = sentContext
        ? validateHealthContext(sentContext)
        : {};

      if (context.riskPercentage === undefined && req.user) {
        try {
          // Signed-in users: their latest saved risk from the current model
          const latestReport = await CVDReport.findOne({
            user: req.user._id,
            "predictionResult.modelUsed": CURRENT_MODEL_NAME,
          })
            .sort({ reportDate: -1 })
            .select("predictionResult.riskScore")
            .lean();

          if (
            latestReport &&
            latestReport.predictionResult.riskScore !== undefined
          ) {
            context.riskPercentage = latestReport.predictionResult.riskScore;
          }
        } catch (contextError) {
          console.warn("Error gathering context for AI response:", contextError);
          // Continue without context if there's an error gathering it
        }
      }

      const streamResult = await streamAIHealthResponse(message, context);

      // The headers are sent with the first piece of text, not before.
      // If OpenAI fails first (for example a wrong API key), the client gets a
      // real error instead of an empty answer.
      let started = false;
      for await (const part of streamResult.fullStream) {
        if (part.type === "error") {
          throw part.error;
        }
        if (part.type === "text-delta") {
          if (!started) {
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            res.setHeader("Cache-Control", "no-cache");
            started = true;
          }
          res.write(part.text);
        }
      }
      if (!started) {
        throw new Error("The language model returned no text");
      }
      res.end();
    } catch (error) {
      console.error(
        "AI error:",
        error instanceof Error ? error.message : error
      );
      if (!res.headersSent) {
        res.status(502).json({
          error: "The assistant could not answer. Please try again later.",
        });
      } else {
        res.end();
      }
    }
  }
);

export default router;
