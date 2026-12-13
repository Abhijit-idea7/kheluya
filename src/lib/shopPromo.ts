import type { Product } from '@/lib/shop';
import { savedOrders } from '@/lib/shop';

/**
 * Gentle shop suggestions for puzzle players — one shared rule for every place they appear:
 * - at most once every 3 days on a phone (the finish card);
 * - "नको" (no thanks) hides suggestions for 30 days, on the finish card and the puzzle list alike;
 * - nothing for 30 days after an order from this phone;
 * - never while playing (only on the finish card after a fresh finish, and on the puzzle list).
 * Where a shop visit came from is remembered for the visit (?s=fin / ?s=lib) so Stats can show what sells.
 */
const KEY = 'ck-shop-nudge';
const GAP = 3 * 86400000;
const NO_FOR = 30 * 86400000;
const AFTER_ORDER = 30 * 86400000;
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
  if (s.shownAt && Date.now() - s.shownAt < GAP) return false;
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
/** The product to suggest after a puzzle of this type: one made for this type, else one made for any type. */
export function pickPromo(products: Product[], typeId?: string | null): Product | null {
  const ok = promotable(products);
  const forType = typeId ? ok.filter((p) => (p.promo_type_ids ?? []).includes(typeId)) : [];
  const any = ok.filter((p) => !(p.promo_type_ids ?? []).length);
  const pool = forType.length ? forType : any;
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}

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
