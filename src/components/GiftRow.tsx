import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Gift as GiftIcon, X } from 'lucide-react';
import { imageUrl, money, pickLang, type Gift } from '@/lib/shop';

/**
 * The quiet "free gift with this order" row under the price on a product page.
 * Tapping it opens a small sheet with the gift's photo and description (and a link to its own page if it is sold).
 */
export default function GiftRow({ gift }: { gift: Gift }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'mr';
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="self-start flex items-center gap-3 rounded-2xl border-2 border-line bg-white px-3 py-2 text-left hover:border-ink">
        {gift.image ? (
          <img src={imageUrl(gift.image)} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover bg-cream" />
        ) : (
          <span className="grid place-items-center h-11 w-11 shrink-0 rounded-xl bg-orange-soft"><GiftIcon size={22} strokeWidth={2.4} aria-hidden="true" /></span>
        )}
        <span className="text-lg leading-snug">
          {t('shop.gift.pageLine', { name: pickLang(gift, 'name', lang) })}
          {gift.sold_separately && <span className="block text-base text-ink/60">{t('shop.gift.ownPrice', { amt: money(gift.price_paise, lang) })}</span>}
        </span>
      </button>
      {open && <GiftSheet gift={gift} onClose={() => setOpen(false)} />}
    </>
  );
}

function GiftSheet({ gift, onClose }: { gift: Gift; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'mr';
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  const about = pickLang(gift, 'description', lang) || pickLang(gift, 'short', lang);
  return (
    <div className="fixed inset-0 z-50 bg-ink/40" onClick={onClose}>
      <section role="dialog" aria-modal="true" aria-label={pickLang(gift, 'name', lang)} onClick={(e) => e.stopPropagation()}
        className="absolute left-3 right-3 bottom-3 mx-auto max-w-md max-h-[calc(100%-1.5rem)] overflow-y-auto rounded-3xl border-[3px] border-ink bg-paper p-4 shadow-sticker grid gap-3">
        <div className="flex items-start gap-3">
          <h2 className="text-heading-sm mr-auto">🎁 {pickLang(gift, 'name', lang)}</h2>
          <button type="button" onClick={onClose} aria-label={t('playbar.close')} className="grid place-items-center h-10 w-10 shrink-0 rounded-xl border-2 border-ink bg-paper">
            <X size={22} strokeWidth={2.6} aria-hidden="true" />
          </button>
        </div>
        {gift.image && <img src={imageUrl(gift.image)} alt="" className="w-full max-h-64 object-contain rounded-2xl bg-white border-2 border-line" />}
        <p className="text-lg font-semibold">{t('shop.gift.sheetFree')}</p>
        {about && <p className="text-lg leading-relaxed whitespace-pre-line">{about}</p>}
        {gift.sold_separately && (
          <Link to={`/dukan/${gift.slug}`} onClick={onClose} className="btn btn-quiet w-full">
            {t('shop.gift.seeItem', { amt: money(gift.price_paise, lang) })}
          </Link>
        )}
      </section>
    </div>
  );
}
