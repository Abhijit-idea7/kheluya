import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, Package, ShoppingCart, Truck } from 'lucide-react';
import { getPublicSettings } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { addToCart, getCatalog, imageUrl, money, pickLang, useCart, type Product } from '@/lib/shop';
import Illustration from '@/components/Illustration';
import InterestButton from '@/components/InterestButton';
import { GiftSticker } from '@/components/GiftRow';
import { noteShopSource } from '@/lib/shopPromo';
import { trackSite } from '@/lib/track';
import { useEffect } from 'react';

/** The shop: every active product. Until selling is switched on in Admin (or for a product marked coming soon), cards show "coming soon" instead of add-to-cart. */
export default function DukanPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'mr';
  const { data, loading } = useAsync(async () => {
    const [s, c] = await Promise.all([getPublicSettings(), getCatalog().catch(() => ({ categories: [], products: [] }))]);
    return { open: s.shop_selling === true, ...c };
  }, []);
  const [cat, setCat] = useState('');
  const cart = useCart();
  const count = cart.reduce((n, l) => n + l.qty, 0);
  useEffect(() => {
    if (data) trackSite('shop_view', noteShopSource());
  }, [data]);

  if (loading) return <div className="max-w-site mx-auto px-4 py-10"><div className="sticker h-72 animate-pulse" aria-hidden="true" /></div>;
  const open = data?.open === true;
  if (!data?.products.length) {
    return (
      <div className="max-w-xl mx-auto px-4 py-10 text-center">
        <Illustration name="book" alt="" eager className="w-44 mx-auto mb-4" />
        <h1 className="text-heading-lg">{t('shop.title')}</h1>
        <p className="mt-2 text-xl">{t('shop.empty')}</p>
        <Link to="/" className="btn btn-primary mt-5">{t('shop.playToday')}</Link>
      </div>
    );
  }

  const cats = data.categories.filter((c) => data.products.some((p) => p.category_id === c.id));
  const all = cat ? data.products.filter((p) => p.category_id === cat) : data.products;
  const shown = all.filter((p) => !p.is_gift_item);
  const giftItems = all.filter((p) => p.is_gift_item);

  return (
    <div className="max-w-site mx-auto px-4 sm:px-5 py-5 sm:py-8">
      <div className="flex items-start gap-3">
        <div className="mr-auto min-w-0">
          <h1 className="text-heading-lg leading-tight">{t('shop.title')}</h1>
          <p className="text-lg text-ink/75 leading-snug">{t('shop.sub')}</p>
        </div>
        <Link to="/majhi-order" className="shrink-0 flex flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-ink bg-paper px-2.5 py-1.5 text-sm font-bold leading-tight text-center">
          <Package size={22} strokeWidth={2.4} aria-hidden="true" />
          {t('shop.trackShort')}
        </Link>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-soft border-2 border-green text-base font-semibold">
          <Truck size={18} strokeWidth={2.4} aria-hidden="true" />
          {t('shop.freeDelivery')}
        </span>
        {shown.some((p) => p.gift) && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-soft border-2 border-orange text-base font-semibold">
            🎁 {t('shop.gift.everyItem')}
          </span>
        )}
      </div>
      {open && count > 0 && (
        <Link to="/pishvi" className="btn btn-primary w-full sm:w-auto mt-3">
          <ShoppingCart size={22} strokeWidth={2.6} aria-hidden="true" />
          {t('shop.viewCart', { n: lang === 'mr' ? count.toLocaleString('mr-IN') : count })}
        </Link>
      )}

      {cats.length > 1 && (
        <div className="mt-5 flex flex-wrap gap-2" role="tablist">
          {[{ id: '', name_mr: t('shop.all'), name_en: t('shop.all') }, ...cats].map((c) => (
            <button
              key={c.id || 'all'}
              role="tab"
              aria-selected={cat === c.id}
              onClick={() => setCat(c.id)}
              className={`min-h-touch px-4 rounded-2xl border-2 border-ink text-lg font-bold ${cat === c.id ? 'bg-orange-soft' : 'bg-paper'}`}
            >
              {lang === 'en' ? c.name_en || c.name_mr : c.name_mr}
            </button>
          ))}
        </div>
      )}

      <ul className="mt-5 grid gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((p) => (
          <ProductCard key={p.id} p={p} lang={lang} open={open} />
        ))}
      </ul>
      {giftItems.length > 0 && (
        <>
          <h2 className="mt-8 text-heading-sm">{t('shop.gift.section')}</h2>
          <p className="text-lg text-ink/70">{t('shop.gift.sectionSub')}</p>
          <ul className="mt-3 grid gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {giftItems.map((p) => (
              <ProductCard key={p.id} p={p} lang={lang} open={open} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function ProductCard({ p, lang, open }: { p: Product; lang: 'mr' | 'en'; open: boolean }) {
  const { t } = useTranslation();
  const [added, setAdded] = useState(false);
  const navigate = useNavigate();
  const soon = p.coming_soon || !open;
  const can = !soon && p.in_stock;
  const add = () => {
    addToCart(p.id, 1, p.max_per_order);
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };
  const gift = p.gift && !p.is_gift_item && !soon ? p.gift : null;
  return (
    <li className="sticker overflow-hidden flex flex-col">
      {/* Picture on top, full width: the cover is what sells. Portrait covers sit in the middle of a soft panel. */}
      <Link to={`/dukan/${p.slug}`} className="relative block bg-[#F3ECDD] px-3 pt-3 pb-2">
        {gift && <GiftSticker size="sm" />}
        {p.images[0] ? (
          <img src={imageUrl(p.images[0], 'sm')} alt={pickLang(p, 'name', lang)} loading="lazy" decoding="async" className="mx-auto h-56 sm:h-64 w-auto max-w-full object-contain drop-shadow-[2px_3px_0_rgba(16,35,63,0.25)]" />
        ) : (
          <div className="h-56 sm:h-64 flex justify-center overflow-hidden"><Illustration name="book" alt="" className="h-full w-auto max-w-full object-contain rounded-lg" /></div>
        )}
      </Link>
      <div className="p-3.5 sm:p-4 flex flex-col gap-2 flex-1 text-center">
        <Link to={`/dukan/${p.slug}`} className="font-heading font-extrabold text-[1.4rem] leading-tight hover:underline">{pickLang(p, 'name', lang)}</Link>
        {pickLang(p, 'short', lang) && <p className="-mt-1 text-base leading-snug text-ink/75 line-clamp-2">{pickLang(p, 'short', lang)}</p>}
        <div className="flex items-baseline justify-center gap-x-2 gap-y-1 flex-wrap">
          <span className="font-heading font-extrabold text-[1.75rem] leading-none">{money(p.price_paise, lang)}</span>
          {p.mrp_paise && p.mrp_paise > p.price_paise && <s className="text-lg text-ink/55">{money(p.mrp_paise, lang)}</s>}
          {soon ? (
            <span className="rounded-full bg-orange-soft border-2 border-ink px-3 text-base font-bold">{t('shop.soon')}</span>
          ) : !p.in_stock ? (
            <span className="rounded-full bg-cream border-2 border-line px-3 text-base font-bold text-ink/70">{t('shop.out')}</span>
          ) : p.few_left ? (
            <span className="text-base font-bold text-[#B42318]">{t('shop.few')}</span>
          ) : null}
        </div>
        {gift && <p className="text-base font-bold text-[#1F5E2A] leading-snug">🎁 {t('shop.gift.cardShort', { name: pickLang(gift, 'name', lang) })}</p>}
        <div className="mt-auto pt-1 flex gap-2">
          {can ? (
            <>
              <button type="button" onClick={() => navigate(`/checkout?buy=${p.id}&qty=1`)} className="btn btn-primary flex-1 !min-h-[3.25rem] !text-xl !px-2">
                {t('shop.buyNow')}
              </button>
              <button type="button" onClick={add} aria-label={t('shop.add')}
                className={`grid place-items-center shrink-0 h-[3.25rem] w-[3.25rem] rounded-2xl border-[3px] border-ink ${added ? 'bg-green text-white' : 'bg-paper'}`}>
                {added ? <Check size={24} strokeWidth={3} aria-hidden="true" /> : <ShoppingCart size={24} strokeWidth={2.6} aria-hidden="true" />}
              </button>
            </>
          ) : (
            <>
              <InterestButton productName={p.name_mr} slug={p.slug} label={t('shop.interest')} className="flex-1 !min-h-[3.25rem] !text-lg !px-2" />
              <Link to={`/dukan/${p.slug}`} className="btn btn-quiet shrink-0 !min-h-[3.25rem] !text-lg !px-3">{t('shop.details')}</Link>
            </>
          )}
        </div>
        {added && <p role="status" className="-mt-1 text-base font-bold text-[#1F5E2A]">{t('shop.added')} · <Link to="/pishvi" className="underline">{t('shop.cart')}</Link></p>}
      </div>
    </li>
  );
}
