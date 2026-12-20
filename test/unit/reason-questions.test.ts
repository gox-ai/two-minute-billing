import { describe, expect, it } from "vitest";
import {
  AnswerError,
  readQuestions,
  reasonQuestionsSchema,
  resolveAnswers,
} from "@/modules/reason-codes/questions";

const q = (o: Partial<Parameters<typeof resolveAnswers>[0][number]> = {}) => ({
  key: "why",
  label: "Why?",
  kind: "text" as const,
  required: false,
  ...o,
});

describe("reasonQuestionsSchema", () => {
  it("accepts up to 3 questions", () => {
    const three = [q({ key: "a" }), q({ key: "b" }), q({ key: "c" })];
    expect(reasonQuestionsSchema.safeParse(three).success).toBe(true);
    expect(reasonQuestionsSchema.safeParse([...three, q({ key: "d" })]).success).toBe(false);
  });
  it("rejects a bad or repeated key", () => {
    expect(reasonQuestionsSchema.safeParse([q({ key: "Bad Key" })]).success).toBe(false);
    expect(reasonQuestionsSchema.safeParse([q({ key: "-x" })]).success).toBe(false);
    expect(reasonQuestionsSchema.safeParse([q({ key: "a" }), q({ key: "a" })]).success).toBe(false);
  });
  it("rejects an empty or long label and an unknown kind", () => {
    expect(reasonQuestionsSchema.safeParse([q({ label: " " })]).success).toBe(false);
    expect(reasonQuestionsSchema.safeParse([q({ label: "x".repeat(201) })]).success).toBe(false);
    expect(reasonQuestionsSchema.safeParse([{ ...q(), kind: "number" }]).success).toBe(false);
  });
  it("reads a malformed column as no questions", () => {
    expect(readQuestions("nope")).toEqual([]);
    expect(readQuestions([q()])).toHaveLength(1);
  });
});

describe("resolveAnswers", () => {
  it("drops unknown keys and trims text", () => {
    expect(resolveAnswers([q()], { why: "  too dear ", other: "x" })).toEqual([
      { key: "why", label: "Why?", kind: "text", answer: "too dear" },
    ]);
  });
  it("caps text at 1000 characters", () => {
    expect(resolveAnswers([q()], { why: "x".repeat(1500) })[0]!.answer).toHaveLength(1000);
  });
  it("accepts yes or no in any case and refuses the rest", () => {
    const yn = q({ kind: "yes_no" });
    expect(resolveAnswers([yn], { why: "YES" })[0]!.answer).toBe("yes");
    expect(() => resolveAnswers([yn], { why: "maybe" })).toThrow(AnswerError);
  });
  it("refuses a missing required answer, skips a missing optional one", () => {
    expect(() => resolveAnswers([q({ required: true })], {})).toThrow(AnswerError);
    expect(() => resolveAnswers([q({ required: true })], { why: "  " })).toThrow(AnswerError);
    expect(resolveAnswers([q()], undefined)).toEqual([]);
  });
});
