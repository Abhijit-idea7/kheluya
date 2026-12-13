import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { getPublicSettings } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { getCatalog, imageUrl, money, pickLang, type Product } from '@/lib/shop';
import { listPromoAllowed, promotable, sayNoToPromo } from '@/lib/shopPromo';

/**
 * One small, quiet "from our shop" card on the puzzle list. One product at a time (changes each visit),
 * with a ✕ that hides shop suggestions for 30 days. Hidden for 30 days after an order from this phone.
 */
export default function ShopShelf() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'mr';
  const [hidden, setHidden] = useState(() => !listPromoAllowed());
  const { data } = useAsync(async (): Promise<Product | null> => {
    if (hidden) return null;
    const [s, c] = await Promise.all([getPublicSettings(), getCatalog()]);
    if (s.shop_selling !== true) return null;
    const ok = promotable(c.products);
    return ok.length ? ok[Math.floor(Math.random() * ok.length)] : null;
  }, []);

  if (hidden || !data) return null;
  const p = data;
  const name = pickLang(p, 'name', lang);
  return (
    <aside className="mt-7 relative rounded-2xl border-2 border-ink/15 bg-white p-3 pr-11" aria-label={t('promo.shelfLabel')}>
      <button
        type="button"
        onClick={() => {
          sayNoToPromo();
          setHidden(true);
        }}
        className="absolute top-1.5 right-1.5 w-10 h-10 grid place-items-center rounded-full text-ink/60 hover:bg-ink/5"
        aria-label={t('promo.shelfHide')}
        title={t('promo.shelfHide')}
      >
        <X size={20} aria-hidden="true" />
      </button>
      <Link to={`/dukan/${p.slug}?s=lib`} className="flex items-center gap-3 no-underline text-ink">
        {p.images[0] && (
          <img src={imageUrl(p.images[0], 'sm')} alt="" loading="lazy" className="w-16 h-[5.3rem] object-contain rounded-lg bg-paper flex-none" />
        )}
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-ink/60">{t('promo.shelfLabel')}</span>
          <span className="block text-lg font-bold leading-snug">{name}</span>
          <span className="block text-base">
            <b>{money(p.price_paise, lang)}</b>
            {p.gift && <span className="text-[#1F7A3A] font-semibold"> · {t('promo.withGift')}</span>}
          </span>
          <span className="inline-block mt-1 font-bold underline">{t('promo.see')}</span>
        </span>
      </Link>
    </aside>
  );
}
