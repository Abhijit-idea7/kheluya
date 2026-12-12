import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronRight, X } from 'lucide-react';
import { imageUrl, money, pickLang, type Gift } from '@/lib/shop';
import SwipeGallery from '@/components/SwipeGallery';

/** Round "free gift" sticker for a product picture (gently wiggles now and then). */
export function GiftSticker({ size = 'md', onClick }: { size?: 'sm' | 'md'; onClick?: () => void }) {
  const { t } = useTranslation();
  const big = size === 'md';
  const body = (
    <>
      <span className={big ? 'text-3xl leading-none' : 'text-xl leading-none'} aria-hidden="true">🎁</span>
      <span className={`font-heading font-extrabold leading-none ${big ? 'text-base' : 'text-[0.8rem]'}`}>{t('shop.gift.sticker')}</span>
    </>
  );
  const cls = `gift-sticker absolute z-10 ${big ? 'top-3 right-3 h-24 w-24' : 'top-1.5 right-1.5 h-16 w-16'} rounded-full border-[3px] border-ink bg-green text-white shadow-[3px_3px_0_#10233F] grid place-content-center justify-items-center gap-0.5 text-center rotate-[-10deg]`;
  return onClick ? (
    <button type="button" onClick={onClick} className={cls} aria-label={t('shop.gift.sticker')}>{body}</button>
  ) : (
    <span className={cls}>{body}</span>
  );
}

/**
 * The "free gift with this order" card under the price on a product page.
 * Tapping it (or the sticker on the picture) opens the big gift pop-up.
 */
export default function GiftRow({ gift, open, onOpen, onClose, onBuy }: {
  gift: Gift; open: boolean; onOpen: () => void; onClose: () => void; onBuy?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'mr';
  const pic = gift.images?.[0] ?? gift.image;
  return (
    <>
      <button type="button" onClick={onOpen}
        className="gift-row relative w-full flex items-center gap-3 rounded-2xl border-[3px] border-dashed border-green bg-green-soft px-3 pt-5 pb-3 text-left shadow-[3px_3px_0_#2E8A3E] active:translate-y-0.5">
        <span className="absolute -top-3 left-3 rounded-full bg-orange text-ink border-2 border-ink px-2.5 py-0.5 text-sm font-extrabold">{t('shop.gift.ribbon')}</span>
        {pic ? (
          <img src={imageUrl(pic, 'sm')} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover bg-white border-2 border-ink" />
        ) : (
          <span className="grid place-items-center h-16 w-16 shrink-0 rounded-xl bg-white border-2 border-ink text-3xl" aria-hidden="true">🎁</span>
        )}
        <span className="flex-1 min-w-0 leading-snug">
          <span className="block font-heading font-extrabold text-xl">{pickLang(gift, 'name', lang)}</span>
          <span className="block text-base">{t('shop.gift.everyCopy')}</span>
          {gift.sold_separately && <span className="block text-sm text-ink/60">{t('shop.gift.ownPrice', { amt: money(gift.price_paise, lang) })}</span>}
        </span>
        <span className="shrink-0 flex items-center gap-0.5 font-bold text-[#1F5E2A]">{t('shop.gift.see')}<ChevronRight size={20} strokeWidth={2.8} aria-hidden="true" /></span>
      </button>
      {open && <GiftSheet gift={gift} onClose={onClose} onBuy={onBuy} />}
    </>
  );
}

const CONFETTI = ['🎉', '✨', '🎁', '⭐', '🎊', '✨', '🎉', '⭐'];

/** The big gift pop-up: swipeable pictures, all the text, and a "buy with the gift" button. */
function GiftSheet({ gift, onClose, onBuy }: { gift: Gift; onClose: () => void; onBuy?: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'mr';
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  const pics = gift.images?.length ? gift.images : gift.image ? [gift.image] : [];
  const short = pickLang(gift, 'short', lang);
  const about = pickLang(gift, 'description', lang);
  return (
    <div className="fixed inset-0 z-50 bg-ink/50 grid sm:place-items-center" onClick={onClose}>
      {/* a little burst of confetti when it opens */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-0 z-[60]" aria-hidden="true">
        {CONFETTI.map((c, k) => (
          <span key={k} className="confetti absolute text-2xl" style={{ left: `${8 + k * 11.5}%`, animationDelay: `${(k % 4) * 0.12}s` }}>{c}</span>
        ))}
      </div>
      <section role="dialog" aria-modal="true" aria-label={pickLang(gift, 'name', lang)} onClick={(e) => e.stopPropagation()}
        className="gift-pop self-end sm:self-auto w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-[1.75rem] sm:rounded-3xl border-[3px] border-ink bg-paper shadow-sticker">
        <div className="sticky top-0 z-10 flex items-center gap-3 bg-orange border-b-[3px] border-ink px-4 py-3">
          <span className="text-3xl" aria-hidden="true">🎁</span>
          <div className="mr-auto leading-tight">
            <p className="font-heading font-extrabold text-2xl">{t('shop.gift.popTitle')}</p>
            <p className="text-base font-semibold">{t('shop.gift.everyCopy')}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t('playbar.close')} className="grid place-items-center h-11 w-11 shrink-0 rounded-xl border-2 border-ink bg-paper">
            <X size={24} strokeWidth={2.8} aria-hidden="true" />
          </button>
        </div>
        <div className="p-4 grid gap-4">
          {pics.length > 0 && (
            <div className="rounded-2xl border-2 border-line bg-white p-2">
              <SwipeGallery images={pics} alt={pickLang(gift, 'name', lang)} frameClass="aspect-square" />
            </div>
          )}
          <div>
            <h2 className="text-heading-md leading-tight">{pickLang(gift, 'name', lang)}</h2>
            {gift.sold_separately && (
              <p className="mt-1 text-lg">
                <s className="text-ink/55">{money(gift.price_paise, lang)}</s>{' '}
                <b className="text-[#1F5E2A]">{t('shop.gift.freeWord')}</b>
              </p>
            )}
          </div>
          {short && <p className="text-xl leading-snug">{short}</p>}
          {about && <p className="text-lg leading-relaxed whitespace-pre-line">{about}</p>}
          <p className="rounded-2xl bg-green-soft border-2 border-green px-3 py-2 text-lg">{t('shop.gift.sheetFree')}</p>
          {onBuy && <button type="button" onClick={onBuy} className="btn btn-primary w-full !text-xl">{t('shop.gift.buyWith')}</button>}
          {gift.sold_separately && (
            <Link to={`/dukan/${gift.slug}`} onClick={onClose} className="text-center underline underline-offset-4 text-lg">
              {t('shop.gift.seeItem', { amt: money(gift.price_paise, lang) })}
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
