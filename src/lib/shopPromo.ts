import type { Product } from '@/lib/shop';
import { savedOrders } from '@/lib/shop';

/**
 * Gentle shop suggestions for puzzle players — one shared rule for every place they appear:
 * - the finish card can carry it after every puzzle finished;
 * - "नको" (no thanks) hides suggestions for 3 days, on the finish card and the puzzle list alike;
 * - nothing for 3 days after an order from this phone;
 * - never while playing (only on the finish card after a fresh finish, and on the puzzle list).
 * Where a shop visit came from is remembered for the visit (?s=fin / ?s=lib) so Stats can show what sells.
 */
const KEY = 'ck-shop-nudge';
const NO_FOR = 3 * 86400000;
const AFTER_ORDER = 3 * 86400000;
const SRC_KEY = 'ck-shop-src';
export const PROMO_SOURCES = ['fin', 'lib'] as const;

type State = { shownAt?: number; noUntil?: number };
const read = (): State => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') as State;
  } catch {
    return {};
  }
};
const write = (s: State) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode */
  }
};

const boughtRecently = () => savedOrders().some((o) => Date.now() - (o.at || 0) < AFTER_ORDER);

/** May the finish card carry a shop line now? */
export function finishPromoAllowed(): boolean {
  const s = read();
  if (s.noUntil && Date.now() < s.noUntil) return false;
  return !boughtRecently();
}
/** May the puzzle list show its small shop card? (Quiet, so it is not limited to every 3 days.) */
export function listPromoAllowed(): boolean {
  const s = read();
  return !(s.noUntil && Date.now() < s.noUntil) && !boughtRecently();
}
export function markPromoShown(): void {
  write({ ...read(), shownAt: Date.now() });
}
export function sayNoToPromo(): void {
  write({ ...read(), noUntil: Date.now() + NO_FOR });
}

/** Products that can be suggested right now. */
export function promotable(products: Product[]): Product[] {
  return products.filter((p) => !p.is_gift_item && !p.coming_soon && p.in_stock);
}
const ROT_KEY = 'ck-shop-rot';
/** The next product in turn: products take turns, one after another, on each phone. */
export function nextPromo(products: Product[]): Product | null {
  const ok = promotable(products);
  if (!ok.length) return null;
  let n = 0;
  try {
    n = Number(localStorage.getItem(ROT_KEY) || 0) || 0;
    localStorage.setItem(ROT_KEY, String(n + 1));
  } catch {
    n = Math.floor(Math.random() * ok.length);
  }
  return ok[n % ok.length];
}
/** Number of ready-made finish-card lines (promo.line1 … promo.lineN); one is picked at random each time. */
export const PROMO_LINES = 5;
export const randomLineKey = () => `promo.line${1 + Math.floor(Math.random() * PROMO_LINES)}`;

/** On a shop page: remember where this visit came from (finish card / puzzle list). Returns the tag, if any. */
export function noteShopSource(): string | null {
  try {
    const s = new URLSearchParams(window.location.search).get('s');
    if (s && (PROMO_SOURCES as readonly string[]).includes(s)) {
      sessionStorage.setItem(SRC_KEY, s);
      return s;
    }
    return sessionStorage.getItem(SRC_KEY);
  } catch {
    return null;
  }
}
export function shopSource(): string | null {
  try {
    return sessionStorage.getItem(SRC_KEY);
  } catch {
    return null;
  }
}
