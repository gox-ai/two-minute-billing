// Typed fetchers for Win-back offers (Settings → Win-back offers).
// Server-only. Shapes mirror src/api/winback-routes.ts.
import { apiGet, apiWrite } from "@/lib/api";
import type { WinbackConditions, WinbackOfferRule } from "@/lib/winback-offers";

export type { WinbackOfferRule };

export interface WinbackBody {
  name: string;
  conditions: WinbackConditions;
  coupon: string;
  valid_days: number;
  wait_months: number;
  show_in_portal: boolean;
  email_days: number[] | null;
  enabled: boolean;
}

export function listWinbackOffers(biz: string) {
  return apiGet<{ object: "list"; data: WinbackOfferRule[] }>(
    `/v1/businesses/${biz}/winback_offers`,
  );
}

export function createWinbackOffer(biz: string, body: WinbackBody) {
  return apiWrite(`/v1/businesses/${biz}/winback_offers`, body, "POST");
}

export function updateWinbackOffer(biz: string, id: string, body: Partial<WinbackBody>) {
  return apiWrite(`/v1/businesses/${biz}/winback_offers/${id}`, body, "PATCH");
}

export function deleteWinbackOffer(biz: string, id: string) {
  return apiWrite(`/v1/businesses/${biz}/winback_offers/${id}`, {}, "DELETE");
}

export function reorderWinbackOffers(biz: string, ids: string[]) {
  return apiWrite(`/v1/businesses/${biz}/winback_offers/reorder`, { ids }, "POST");
}

export interface WinbackReport {
  object: "winback_report";
  shown: number;
  emailed: number;
  claimed: number;
  claim_rate: number | null;
  mrr_won_back: { currency: string; amount_minor: number }[];
  by_offer: {
    offer: string | null;
    name: string;
    shown: number;
    emailed: number;
    claimed: number;
    still_paying: number;
  }[];
}

export function getWinbackReport(biz: string, start: string, end: string) {
  return apiGet<WinbackReport>(`/v1/businesses/${biz}/winback_report?start=${start}&end=${end}`);
}
