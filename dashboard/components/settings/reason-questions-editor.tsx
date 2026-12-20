"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { ActionForm } from "@/components/form/action-form";
import { SubmitButton } from "@/components/form/submit-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CheckboxField } from "@/components/ui/checkbox";
import { SelectField } from "@/components/ui/select-field";
import type { ReasonQuestion } from "@/lib/api/reason-codes";
import { updateReasonCodeAction } from "@/app/(dashboard)/businesses/[biz]/settings/reason-codes/actions";

const MAX_QUESTIONS = 3;
const KIND_OPTIONS = [
  { value: "text", label: "Text" },
  { value: "yes_no", label: "Yes or no" },
];

type Draft = ReasonQuestion & { uid: number };

/** The count shown on the row: "2 questions". */
function questionCountLabel(n: number) {
  return `${n} ${n === 1 ? "question" : "questions"}`;
}

/**
 * Follow-up questions a cancellation reason asks. The customer sees them after they select
 * the reason; the answers are kept with the cancel and read over the API. Questions keep the
 * order you enter them.
 */
export function ReasonQuestionsEditor({
  biz,
  id,
  code,
  questions,
}: {
  biz: string;
  id: string;
  code: string;
  questions: ReasonQuestion[];
}) {
  const next = React.useRef(0);
  const fresh = (q: ReasonQuestion): Draft => ({ ...q, uid: next.current++ });
  const [open, setOpen] = React.useState(false);
  const [drafts, setDrafts] = React.useState<Draft[]>([]);
  const patch = (uid: number, p: Partial<ReasonQuestion>) =>
    setDrafts((d) => d.map((q) => (q.uid === uid ? { ...q, ...p } : q)));

  return (
    <div className="flex flex-col gap-3 px-5 pb-3">
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">
          {questions.length === 0
            ? "No follow-up questions"
            : `Asks ${questionCountLabel(questions.length)}`}
        </span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-expanded={open}
          onClick={() => {
            // Each open starts from the saved questions.
            if (!open) setDrafts(questions.map(fresh));
            setOpen(!open);
          }}
        >
          {open ? "Hide questions" : "Edit questions"}
        </Button>
      </div>

      {open ? (
        <ActionForm action={updateReasonCodeAction} className="flex flex-col gap-3">
          <input type="hidden" name="biz" value={biz} />
          <input type="hidden" name="id" value={id} />
          <input
            type="hidden"
            name="questions"
            value={JSON.stringify(
              drafts.map(({ key, label, kind, required }) => ({ key, label, kind, required })),
            )}
          />
          {drafts.map((q, i) => (
            <div
              key={q.uid}
              className="flex flex-col gap-2 rounded-md border p-3 @min-[56.875rem]/main:flex-row @min-[56.875rem]/main:items-center"
            >
              <Input
                value={q.label}
                onChange={(e) => patch(q.uid, { label: e.target.value })}
                aria-label={`Question ${i + 1} for ${code}`}
                placeholder="e.g. Which product did you switch to?"
                maxLength={200}
                className="h-8 w-full @min-[56.875rem]/main:flex-1"
              />
              <span className="shrink-0 @min-[56.875rem]/main:w-32">
                <SelectField
                  value={q.kind}
                  onValueChange={(v) => patch(q.uid, { kind: v as ReasonQuestion["kind"] })}
                  options={KIND_OPTIONS}
                  size="sm"
                  ariaLabel={`Answer type for question ${i + 1} of ${code}`}
                />
              </span>
              <Input
                value={q.key}
                onChange={(e) => patch(q.uid, { key: e.target.value })}
                aria-label={`Key for question ${i + 1} of ${code}`}
                placeholder="Key (optional)"
                maxLength={40}
                className="h-8 w-full shrink-0 font-mono text-xs @min-[56.875rem]/main:w-40"
              />
              <CheckboxField
                label="Required"
                checked={q.required}
                onCheckedChange={(v) => patch(q.uid, { required: v })}
                ariaLabel={`Question ${i + 1} of ${code} is required`}
              />
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() => setDrafts((d) => d.filter((x) => x.uid !== q.uid))}
              >
                Remove
              </Button>
            </div>
          ))}
          <div className="flex items-center gap-2">
            {drafts.length < MAX_QUESTIONS ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setDrafts((d) => [
                    ...d,
                    fresh({ key: "", label: "", kind: "text", required: false }),
                  ])
                }
              >
                <Plus className="mr-1 size-3.5" aria-hidden />
                Add question
              </Button>
            ) : null}
            <SubmitButton size="sm" variant="outline">
              Save questions
            </SubmitButton>
          </div>
          <p className="m-0 text-xs text-muted-foreground">
            You can add up to {MAX_QUESTIONS} questions. A customer sees them after they select this
            reason. When you leave the key empty, we make it from the question.
          </p>
        </ActionForm>
      ) : null}
    </div>
  );
}
