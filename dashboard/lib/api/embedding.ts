import { apiGet, apiWrite } from "@/lib/api";

/** The websites that may show this business's checkout, portal and usage widget in a frame. */
export interface EmbeddingSettings {
  object: "embedding_settings";
  origins: string[];
  /** Largest pop-over size in px. Null = the default (checkout 480 by 760, portal 720 by 860). */
  checkout_max_width: number | null;
  checkout_max_height: number | null;
  portal_max_width: number | null;
  portal_max_height: number | null;
  /** Where a page loads `embed.js` from. Null when the API's public URL is not set. */
  script_url: string | null;
  script_integrity: string;
}

const b = (biz: string) => `/v1/businesses/${encodeURIComponent(biz)}/settings/embedding`;

export const getEmbeddingSettings = (biz: string) => apiGet<EmbeddingSettings>(b(biz));
export type EmbeddingSizes = Pick<
  EmbeddingSettings,
  "checkout_max_width" | "checkout_max_height" | "portal_max_width" | "portal_max_height"
>;

/** A partial update: send only what changed. */
export const saveEmbeddingSettings = (
  biz: string,
  patch: { origins?: string[] } & Partial<EmbeddingSizes>,
) => apiWrite(b(biz), patch, "PUT");

export const EMBED_SIZE_KEYS = [
  "checkout_max_width",
  "checkout_max_height",
  "portal_max_width",
  "portal_max_height",
] as const;
