"use client";

import * as React from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/**
 * The confirm step. Opening the link changes nothing (mail scanners open links); this press
 * does. The answer replaces the button.
 */
export function UnsubscribeButton({
  business,
  unsubscribe,
}: {
  business: string;
  unsubscribe: () => Promise<{ ok: boolean }>;
}) {
  const [pending, start] = React.useTransition();
  const [result, setResult] = React.useState<{ ok: boolean } | null>(null);
  if (result?.ok)
    return (
      <Alert tone="success" className="mt-4 text-left">
        You are unsubscribed. {business} sends you no more offers. You still get your invoices and
        receipts.
      </Alert>
    );
  return (
    <div className="mt-4 flex flex-col gap-3">
      <Button
        type="button"
        className="w-full"
        disabled={pending}
        onClick={() => start(async () => setResult(await unsubscribe()))}
      >
        {pending ? "Unsubscribing…" : "Unsubscribe from offers"}
      </Button>
      {result && !result.ok ? (
        <Alert tone="error" className="text-left">
          We could not unsubscribe you. Try again in a few minutes.
        </Alert>
      ) : null}
    </div>
  );
}
