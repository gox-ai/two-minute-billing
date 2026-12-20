/**
 * A gateway's sentence without the request id stripe-node 23.2+ puts in front of every error
 * message (`[req_…] Your card was declined.`). The id is for support, never for a reader;
 * it stays in the attempt's raw data. Rows stored before the adapter stripped it still carry
 * it, so the API strips it on the way out too.
 */
export function withoutRequestId(text: string): string;
export function withoutRequestId(text: string | null): string | null;
export function withoutRequestId(text: string | null | undefined): string | null | undefined;
export function withoutRequestId(text: string | null | undefined): string | null | undefined {
  return text == null ? text : text.replace(/^\[req_[A-Za-z0-9]+\]\s*/, "");
}
