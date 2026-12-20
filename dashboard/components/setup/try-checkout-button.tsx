"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { startTestCheckoutAction } from "./setup-actions";

/** Opens a hosted test checkout for the sample plan (sample data is loaded first if missing). */
export function TryCheckoutButton({ biz, again }: { biz: string; again?: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant={again ? "outline" : "default"}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await startTestCheckoutAction(biz);
          if (!res.ok) return void toast.error(res.error);
          window.location.assign(res.url);
        })
      }
    >
      {pending ? "Opening checkout" : again ? "Try another checkout" : "Try a test checkout"}
    </Button>
  );
}
