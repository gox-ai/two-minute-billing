import { z } from "zod";
import type { ReasonQuestion, CancelAnswer } from "@db/schema";

/** Follow-up questions on a cancellation reason: at most 3, each with a unique key. */
export const MAX_REASON_QUESTIONS = 3;
export const MAX_ANSWER_LENGTH = 1000;

export const reasonQuestionSchema = z.object({
  key: z
    .string()
    .regex(
      /^[a-z0-9][a-z0-9_-]{0,39}$/,
      "Use lowercase letters, numbers, - and _ (1–40 characters)",
    ),
  label: z.string().trim().min(1).max(200),
  kind: z.enum(["text", "yes_no"]),
  required: z.boolean(),
});

export const reasonQuestionsSchema = z
  .array(reasonQuestionSchema)
  .max(MAX_REASON_QUESTIONS)
  .refine((qs) => new Set(qs.map((q) => q.key)).size === qs.length, {
    message: "Each question needs its own key",
  });

export class AnswerError extends Error {}

/** Reads a stored column defensively: anything malformed counts as no questions. */
export function readQuestions(raw: unknown): ReasonQuestion[] {
  const r = reasonQuestionsSchema.safeParse(raw);
  return r.success ? r.data : [];
}

/**
 * Checks the customer's answers against the reason's CURRENT questions. Unknown keys are
 * dropped, text is trimmed and capped, yes/no is `yes` or `no`. A missing required answer
 * throws. Returns the snapshot kept on the cancel event (label and kind as asked).
 */
export function resolveAnswers(
  questions: ReasonQuestion[],
  raw: Record<string, string> | undefined,
): CancelAnswer[] {
  const out: CancelAnswer[] = [];
  for (const q of questions) {
    const v = raw?.[q.key];
    let answer = typeof v === "string" ? v.trim() : "";
    if (q.kind === "yes_no") {
      answer = answer.toLowerCase();
      if (answer && answer !== "yes" && answer !== "no")
        throw new AnswerError(`Answer "${q.label}" with yes or no.`);
    } else {
      answer = answer.slice(0, MAX_ANSWER_LENGTH);
    }
    if (!answer) {
      if (q.required) throw new AnswerError(`Answer this question: ${q.label}`);
      continue;
    }
    out.push({ key: q.key, label: q.label, kind: q.kind, answer });
  }
  return out;
}
