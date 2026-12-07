import express, { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  authenticateToken,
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
// No account needed. A signed-in user's latest saved risk is added as context.
router.post(
  "/chat",
  chatLimiter,
  optionalAuth,
  async (req: AuthenticatedRequest, res): Promise<void> => {
    try {
      const { message } = req.body;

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

      // Gather dynamic context for personalized responses (only risk percentage)
      let context: HealthContext = {};

      try {
        // Signed-in users only: their latest saved risk from the current model
        const latestReport = req.user
          ? await CVDReport.findOne({
              user: req.user._id,
              "predictionResult.modelUsed": CURRENT_MODEL_NAME,
            })
              .sort({ reportDate: -1 })
              .select("predictionResult.riskScore")
              .lean()
          : null;

        if (
          latestReport &&
          latestReport.predictionResult.riskScore !== undefined
        ) {
          context.riskPercentage = latestReport.predictionResult.riskScore;
        }
        // If there is no result from the current model, the assistant answers without one.
      } catch (contextError) {
        console.warn("Error gathering context for AI response:", contextError);
        // Continue without context if there's an error gathering it
      }

      // Set headers for streaming
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Transfer-Encoding", "chunked");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      const streamResult = await streamAIHealthResponse(message, context);

      // Handle streaming response
      for await (const chunk of streamResult.textStream) {
        res.write(chunk);
      }

      res.end();
    } catch (error) {
      console.error("AI Streaming error:", error);
      if (!res.headersSent) {
        res.status(500).json({
          error: "Failed to process your health question. Please try again.",
        });
      }
    }
  }
);

// POST /api/ai/chat-with-context - Streaming chat with explicit risk percentage context
// This endpoint allows overriding the automatic context gathering
// Example body: { "message": "What should I do about my heart health?", "context": { "riskPercentage": 35 } }
// To skip requiring risk assessment: { "message": "test", "context": { "skipAutoContext": true } }
router.post(
  "/chat-with-context",
  authenticateToken,
  async (req: AuthenticatedRequest, res): Promise<void> => {
    try {
      const { message, context: explicitContext } = req.body;

      if (!message || typeof message !== "string") {
        res.status(400).json({
          error: "Message is required and must be a string",
        });
        return;
      }

      // Merge explicit context with auto-gathered context
      let context: HealthContext = explicitContext
        ? validateHealthContext(explicitContext)
        : {};

      // Always gather basic risk percentage unless explicitly disabled
      if (!explicitContext?.skipAutoContext) {
        try {
          // Get only the latest CVD risk score if not provided in explicit context
          if (context.riskPercentage === undefined) {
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
          }
        } catch (contextError) {
          console.warn(
            "Error gathering auto context for AI response:",
            contextError
          );
        }
      }

      // Set headers for streaming
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Transfer-Encoding", "chunked");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      const streamResult = await streamAIHealthResponse(message, context);

      // Handle streaming response
      for await (const chunk of streamResult.textStream) {
        res.write(chunk);
      }

      res.end();
    } catch (error) {
      console.error("AI Streaming error:", error);
      if (!res.headersSent) {
        res.status(500).json({
          error: "Failed to process your health question. Please try again.",
        });
      }
    }
  }
);

export default router;
