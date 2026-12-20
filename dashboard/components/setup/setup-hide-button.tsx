"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { refreshNavCounts } from "@/lib/nav-counts-event";
import { setSetupHiddenAction } from "./setup-actions";

/** Hide "Get started" from the menu and Home, or show it again. Per member. */
export function SetupHideButton({ biz, hidden }: { biz: string; hidden: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await setSetupHiddenAction(biz, !hidden);
          if (!res.ok) return void toast.error(res.error ?? "We could not save this. Try again.");
          toast.success(hidden ? "Get started shown." : "Get started hidden.");
          router.refresh();
          refreshNavCounts();
        })
      }
    >
      {hidden ? "Show in menu" : "Hide from menu"}
    </Button>
  );
}
