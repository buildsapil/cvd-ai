/**
 * Assistant service
 *
 * Answers general heart-health questions with a language model (OpenAI gpt-4o-mini).
 * It is general education only: the prompt forbids diagnosis and treatment advice.
 *
 * If the user has a saved result from the calculator, the prompt includes that
 * one number (the 10-year coronary heart disease risk from the logistic
 * regression) and says how limited it is. No other personal data is sent.
 */

import { openai } from "@ai-sdk/openai";
import { streamText } from "ai";
import "dotenv/config";

export interface HealthContext {
  riskPercentage?: number; // 10-year coronary heart disease risk from the calculator (0-100)
  framinghamPercentage?: number; // Framingham Risk Score for the same inputs (0-100)
}

// Name stored with results from the current calculator model. Results saved by
// the earlier models (SMOTE-trained, risks about three times too high) have
// another name and must not be passed to the assistant.
// Keep in step with MODEL_USED in cvd-frontend/src/lib/report.ts.
export const CURRENT_MODEL_NAME = "Logistic regression, no class balancing";

// Streams an answer to one general heart-health question
export async function streamAIHealthResponse(
  userMessage: string,
  context?: HealthContext
) {
  try {
    // Check if API key is configured
    if (!process.env.OPENAI_API_KEY) {
      throw new Error("OpenAI API key not configured");
    }

    const model = openai("gpt-4o-mini");

    let systemPrompt = `You answer general education questions about heart and blood vessel health for a student research project. You are a language model, not a doctor.

RULES:
- Give general, well-established health education only: what terms mean, what risk factors are, how blood pressure, cholesterol, smoking, diet, exercise and sleep relate to heart health.
- Never diagnose. Never say or suggest that the user has, or does not have, any condition.
- Never recommend, start, stop or change any medicine, dose, test or treatment. If asked, say that this is a decision for a doctor.
- If the user describes symptoms that could be an emergency (for example chest pain, trouble breathing, signs of a stroke), tell them to call their local emergency number now and stop there.
- If asked about something unrelated to heart health, say you can only answer general heart-health questions.
- Say plainly when something is uncertain. Do not invent numbers or studies.
- Keep answers short (under 200 words) and in plain words.
- End every answer with: "This is general information, not medical advice."`;

    if (context && context.riskPercentage !== undefined) {
      systemPrompt += `\n\nCONTEXT: This site's calculator gave the user an estimated 10-year risk of coronary heart disease of ${context.riskPercentage.toFixed(1)}%. The average in the calculator's data is 15.2%.${
        context.framinghamPercentage !== undefined
          ? ` For the same inputs the Framingham Risk Score, a published formula for all cardiovascular disease (a wider outcome), gives ${context.framinghamPercentage.toFixed(1)}%.`
          : ""
      } The estimate comes from a logistic regression trained on a public teaching dataset. It is a modest model (ROC-AUC 0.725) and has not been tested outside that dataset. You may explain what such a number means in general. Do not call it a diagnosis, do not label the user as low, medium or high risk, and do not base any personal advice on it.`;
    } else {
      systemPrompt += `\n\nCONTEXT: The user has no saved result from this site's calculator. Answer general questions anyway. Do not ask for personal health data.`;
    }

    const result = streamText({
      model,
      system: systemPrompt,
      messages: [{ role: "user", content: userMessage }],
      temperature: 0.3,
      // Errors are handled by the caller, which reads them from the stream.
      onError: () => {},
    });

    return result;
  } catch (error) {
    console.error("AI streaming error:", error);
    throw new Error("Failed to generate an answer. Please try again.");
  }
}

// Utility function to validate and sanitize health context
export function validateHealthContext(context: any): HealthContext {
  const validatedContext: HealthContext = {};

  if (
    typeof context.riskPercentage === "number" &&
    context.riskPercentage >= 0 &&
    context.riskPercentage <= 100
  ) {
    validatedContext.riskPercentage = context.riskPercentage;
  }

  if (
    typeof context.framinghamPercentage === "number" &&
    context.framinghamPercentage >= 0 &&
    context.framinghamPercentage <= 100
  ) {
    validatedContext.framinghamPercentage = context.framinghamPercentage;
  }

  return validatedContext;
}
