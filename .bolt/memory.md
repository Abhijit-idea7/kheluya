# Project memory

## Product intent & audience

- Mobile-first daily-puzzle web app shell with bilingual Marathi support
- Target audience: senior citizens
- Includes a "shop" feature area (interest stats, UPI payments, free-gift system, gentle promo system)
- Puzzle scheduling uses IST-based day logic (via `ist_today()` DB function)

## Brand personality & voice

- Bilingual: Marathi-primary with i18n support
- Senior-accessible: large touch targets, simple navigation, clear affordances
- Promotion style is gentle and respectful: quiet, low-frequency nudges; respects a "no thanks" permanently

## Visual design & UX direction

- React + TypeScript + Tailwind CSS; lucide-react for icons; `@/` path alias for imports
- Senior-accessible UI: large text, high contrast, minimal clutter expected
- Gift pop-up in shop is swipeable and displays multiple images per gift
- Placeholder routes present (shell stage; content/routes not yet fully wired)

## Decisions, constraints & rationale

- Supabase migrations live under project's `supabase/migrations` folder
- Applied migrations to date: `shop-interest-stats` (22 Nov), UPI shop-payments, `shop_free_gift` and `shop_gift_images` (12 Dec 2026), `shop_promo` (13 Dec 2026), `feed_keys` + `upcoming_puzzles` function
- Free-gift system: products can be flagged as gift items in admin; other products link to one gift each; ordering a product auto-adds one ₹0 gift line per copy; gift stock tracked like paid stock; out-of-stock gift doesn't block the order (note left on order)
- Gift images: catalogue detail queries return all pictures of a gift, powering the multi-image swipeable pop-up
- Shop promo system: products can have a one-line Marathi promo text and be tied to puzzle types; shown after a puzzle finishes, capped at once per 3 days per phone; suppressed permanently after "no thanks"
- Source attribution: shop visits and orders track where they came from; new Stats → Shop view shows visits/orders per place
- Feed/API layer: `feed_keys` table holds named API keys (RLS on, all access revoked from anon/authenticated); `upcoming_puzzles(p_key)` security-definer function validates the key (min 32 chars, must match a stored key) and returns next 21 days of live puzzles with type details; execute granted to anon/authenticated only
- Sensitive key values (e.g. `post_manager` feed key) live only in the database, never in code or memory
- User expects migrations applied exactly as written — never modify provided SQL
- No external UI/theme/icon packages beyond lucide-react unless explicitly requested
- Build & Publish flow expected after migrations are applied; build passes with a harmless size warning

## Open questions & assumptions

- Migration files requested by user may not always be synced into the workspace before the apply request (observed with shop and UPI payments migrations) — check availability before applying
- Feed key consumer (post_manager) suggests an external posting/automation integration is planned; details unknown
- Assumption: app will eventually wire real puzzle content and shop/payment flows beyond the current shell
- User often requests strict constraints like "do not edit any files" during migration applies — honor these
- Assumption: promo frequency cap (3 days/phone) and puzzle-type ties may need tuning based on user feedback