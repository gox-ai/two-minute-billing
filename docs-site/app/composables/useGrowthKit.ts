import { track } from "~/utils/analytics";

/**
 * Shared state of the page kit (MkKit): which dialog is open, where it was opened from, and what
 * the visitor did on the page (the gateway they selected, where they spent their time), so the
 * exit offer can speak to it. One copy per page render.
 */
export type KitDialog = "" | "book" | "ask" | "exit";

/** What a page tool worked out for the reader, shown back on the exit offer. */
export interface KitResult {
  /** What the reader set, in words: "At $50,000 billed a month". */
  label: string;
  /** One line per figure; `us` marks our own. */
  rows: { name: string; value: string; us?: boolean }[];
  /** One sentence under the rows. */
  note?: string;
}

interface KitState {
  dialog: KitDialog;
  /** The data-cta value of the control that opened the dialog. */
  place: string;
  /** A page tool's selection, named for the reader (a gateway). */
  picked: string;
  /** The page tool's last result, once the reader used it (or opened a link that set it). */
  result: KitResult | null;
}

/** Session keys. Storage can throw (private window, blocked site data). */
export const KIT_KEYS = {
  booked: "mk-kit-booked",
  exitDone: "mk-kit-exit-done",
  stickyOff: "mk-kit-sticky-off",
} as const;

export const kitSession = {
  get(k: string): string | null {
    try {
      return sessionStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v = "1") {
    try {
      sessionStorage.setItem(k, v);
    } catch {}
  },
};

export function useGrowthKit() {
  const route = useRoute();
  const state = useState<KitState>("mk-kit", () => ({
    dialog: "",
    place: "",
    picked: "",
    result: null,
  }));

  /** One analytics event, with the page and the place on it. Consent mode applies (utils/analytics). */
  function event(name: string, place: string, extra: Record<string, string> = {}) {
    track(name, { page_path: route.path, place, ...extra });
  }

  function open(dialog: Exclude<KitDialog, "">, place: string) {
    state.value.dialog = dialog;
    state.value.place = place;
  }

  function close() {
    state.value.dialog = "";
  }

  return { state, open, close, event };
}

export interface LinkCardAt {
  path: string;
  /** The "+" that opened it: focus returns there, and a second click closes it. */
  from: HTMLElement;
  left: number;
  top: number;
}

/** The one open link preview on the page. Browser-only state: the server never opens one. */
const linkCard = shallowRef<LinkCardAt | null>(null);
export function useLinkCard() {
  return linkCard;
}
