"use client";

import * as React from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useNavPending } from "@/components/navigation/nav-pending";
import { useDefaultState } from "@/lib/use-default-state";

/** Search the comments and competitor names. Writes `?q=` and keeps every other filter. */
export function CommentSearch({ value }: { value: string }) {
  const { navigate } = useNavPending();
  const pathname = usePathname();
  const params = useSearchParams();
  const [text, setText] = useDefaultState(value);

  const go = (q: string) => {
    const next = new URLSearchParams(params.toString());
    if (q.trim()) next.set("q", q.trim());
    else next.delete("q");
    const qs = next.toString();
    navigate(qs ? `${pathname}?${qs}` : pathname, { source: "comment-search" });
  };

  return (
    <form
      role="search"
      className="flex w-full items-center gap-2 sm:w-auto"
      onSubmit={(e) => {
        e.preventDefault();
        go(text);
      }}
    >
      <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          name="q"
          value={text}
          maxLength={100}
          onChange={(e) => setText(e.target.value)}
          aria-label="Search comments"
          placeholder="Search comments"
          className="h-8 pl-9 text-sm"
        />
      </div>
      <Button type="submit" variant="outline" size="sm">
        Search
      </Button>
      {value ? (
        <Button type="button" variant="ghost" size="sm" onClick={() => go("")}>
          Clear search
        </Button>
      ) : null}
    </form>
  );
}
