import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bell, Check, MessageCircle, X } from 'lucide-react';
import { noteAsked, noteJoined, timeLabel, turnOn } from '@/lib/push';

/**
 * A slim strip at the bottom after a finish — one line, one button, a close cross. Never covers the result
 * for long: it waits a moment before sliding in, and closing it is one tap.
 * kind "remind": the daily notification ("हो" asks the phone's own Allow / Block question).
 * kind "community": the WhatsApp community, for phones that cannot take notifications.
 */
export default function ReminderSheet({ kind = 'remind', time, href, onClose }: { kind?: 'remind' | 'community'; time: unknown; href?: string; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'mr';
  const [state, setState] = useState<'ask' | 'working' | 'on' | 'blocked' | 'error'>('ask');
  const when = timeLabel(time, lang);

  const close = () => {
    noteAsked();
    onClose();
  };
  const yes = async () => {
    noteAsked();
    setState('working');
    const r = await turnOn();
    setState(r === 'on' ? 'on' : r === 'blocked' ? 'blocked' : r === 'off' ? 'ask' : 'error');
    if (r === 'off') return onClose(); // closed the phone's question without choosing
    setTimeout(onClose, r === 'on' ? 2500 : 4500);
  };
  const join = () => {
    noteAsked();
    noteJoined();
    setTimeout(onClose, 300);
  };

  const box = 'fixed left-3 right-3 bottom-3 z-40 mx-auto max-w-md rounded-2xl border-[3px] border-ink bg-paper shadow-sticker px-3 py-2.5 slide-up';
  if (state === 'on' || state === 'blocked' || state === 'error') {
    return (
      <section role="status" className={box}>
        <p className={`flex items-center gap-2.5 font-heading font-bold text-lg leading-tight ${state === 'on' ? 'text-[#1F5E2A]' : ''}`}>
          {state === 'on' && (
            <span className="grid place-items-center h-9 w-9 shrink-0 rounded-full bg-green text-white">
              <Check size={20} strokeWidth={3} aria-hidden="true" />
            </span>
          )}
          {state === 'on' ? t('remind.done', { when }) : state === 'blocked' ? t('remind.blocked') : t('remind.error')}
        </p>
      </section>
    );
  }
  const Icon = kind === 'remind' ? Bell : MessageCircle;
  return (
    <section role="dialog" aria-label={kind === 'remind' ? t('remind.short', { when }) : t('community.short')} className={box}>
      <div className="flex items-center gap-2.5">
        <span className={`grid place-items-center h-10 w-10 shrink-0 rounded-xl border-2 border-ink ${kind === 'remind' ? 'bg-orange-soft' : 'bg-green-soft'}`}>
          <Icon size={22} strokeWidth={2.4} aria-hidden="true" />
        </span>
        <p className="flex-1 min-w-0 font-heading font-bold text-[1.05rem] leading-snug">
          {kind === 'remind' ? t('remind.short', { when }) : t('community.short')}
        </p>
        {kind === 'remind' ? (
          <button type="button" className="btn btn-primary !min-h-[2.75rem] !px-4 !text-lg shrink-0" onClick={yes} disabled={state === 'working'}>
            {state === 'working' ? '…' : t('remind.yesShort')}
          </button>
        ) : (
          <a href={href} target="_blank" rel="noopener noreferrer" onClick={join} className="btn btn-whatsapp !min-h-[2.75rem] !px-4 !text-lg shrink-0">
            {t('community.join')}
          </a>
        )}
        <button type="button" onClick={close} aria-label={t('playbar.close')} className="grid place-items-center h-10 w-8 shrink-0 text-ink/60">
          <X size={22} strokeWidth={2.6} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
