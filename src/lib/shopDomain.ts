/**
 * Razorpay only accepts payments from the registered website, chalakheluya.com.
 * Puzzles may be played on kheluya.in (the short links), but every shop page is moved to chalakheluya.com.
 * The cart lives in the browser per website, so it is carried across in the address (product ids and
 * quantities only, nothing personal) and put back on arrival.
 */
export const SHOP_HOST = 'chalakheluya.com';
const MOVE_FROM = ['kheluya.in', 'www.kheluya.in', 'www.chalakheluya.com'];
const SHOP_PATHS = /^\/(dukan|pishvi|checkout|order|majhi-order)(\/|$)/;
const CART_KEY = 'ck-cart';

/** If this shop page is on the wrong website, go to the same page on chalakheluya.com. Returns true when leaving. */
export function moveShopToMainSite(pathname = window.location.pathname): boolean {
  if (!MOVE_FROM.includes(window.location.hostname) || !SHOP_PATHS.test(pathname)) return false;
  const url = new URL(`https://${SHOP_HOST}${pathname}${window.location.search}${window.location.hash}`);
  try {
    const cart = localStorage.getItem(CART_KEY);
    if (cart && cart !== '[]') url.searchParams.set('ck_cart', cart);
  } catch {
    /* private mode: nothing to carry */
  }
  window.location.replace(url.toString());
  return true;
}

/** On chalakheluya.com: put back a cart carried over from kheluya.in, then tidy the address. */
export function receiveCarriedCart(): void {
  try {
    const u = new URL(window.location.href);
    const raw = u.searchParams.get('ck_cart');
    if (!raw) return;
    u.searchParams.delete('ck_cart');
    window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
    const incoming = JSON.parse(raw) as { id: string; qty: number }[];
    if (!Array.isArray(incoming)) return;
    const have = JSON.parse(localStorage.getItem(CART_KEY) || '[]') as { id: string; qty: number }[];
    const merged = [...have];
    for (const l of incoming) {
      if (typeof l?.id !== 'string' || !(Number(l.qty) > 0)) continue;
      const cur = merged.find((x) => x.id === l.id);
      if (cur) cur.qty = Math.max(cur.qty, Math.min(100, Math.floor(Number(l.qty))));
      else merged.push({ id: l.id, qty: Math.min(100, Math.floor(Number(l.qty))) });
    }
    localStorage.setItem(CART_KEY, JSON.stringify(merged));
  } catch {
    /* a bad link: ignore */
  }
}
