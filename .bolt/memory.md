# Project memory

## Product intent & audience

- Mobile-first daily-puzzle web app shell with bilingual Marathi support
- Target audience: senior citizens
- Includes a "shop" feature area (interest stats, UPI payments, free-gift system, gentle promo system)
- Puzzle scheduling uses IST-based day logic (via `ist_today()` DB function)
- WhatsApp community feature exists in admin area (community card with date-range stats)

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
- Applied migrations to date: `shop-interest-stats`, UPI shop-payments, `shop_free_gift` + `shop_gift_images`, `shop_promo`, `feed_keys` + `upcoming_puzzles` function, `stats_community_fast` (14 Dec 2026)
- `stats_community_fast`: replaced slow full-table scans with summary tables + date-range filtering in three admin functions (`admin_community`, `admin_daily_stats`, `admin_push_summary`); the WhatsApp community card was timing out scanning all visits. Functions granted to admin role.
- Free-gift system: products can be flagged as gift items in admin; other products link to one gift each; ordering a product auto-adds one ₹0 gift line per copy; gift stock tracked like paid stock; out-of-stock gift doesn't block the order (note left on order)
- Gift images: catalogue detail queries return all pictures of a gift, powering the multi-image swipeable pop-up
- Shop promo system: one-line Marathi promo tied to puzzle types; shown after a puzzle finishes, capped at once per 3 days per phone; suppressed permanently after "no thanks"
- Source attribution: shop visits/orders track origin; Stats → Shop view shows visits/orders per place
- Feed/API layer: `feed_keys` table holds named API keys (RLS on, all access revoked from anon/authenticated); `upcoming_puzzles(p_key)` security-definer function validates the key and returns next 21 days of live puzzles
- Sensitive key values live only in the database, never in code or memory
- User expects migrations applied exactly as written — never modify provided SQL
- No external UI/theme/icon packages beyond lucide-react unless explicitly requested
- Build & Publish flow expected after migrations when requested; migration-only requests leave the app untouched

## Open questions & assumptions

- Migration files may not always be synced into the workspace before the apply request — check availability first (usually present now)
- Feed key consumer (post_manager) suggests an external posting/automation integration is planned; details unknown
- Assumption: real puzzle content and shop/payment flows will eventually be wired beyond the shell
- User often requests strict constraints like "do not edit any files" during migration applies — honor these
- Assumption: promo frequency cap and puzzle-type ties may need tuning based on user feedback