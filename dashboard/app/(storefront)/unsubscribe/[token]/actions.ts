"use server";

import { postUnsubscribe } from "@/lib/unsubscribe-api";

export async function unsubscribeAction(token: string): Promise<{ ok: boolean }> {
  return { ok: await postUnsubscribe(token) };
}
