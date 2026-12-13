import { Fragment, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { addDays, istToday } from '@/lib/dates';
import { btnQuiet, Card, input, downloadCsv } from '@/admin/ui';
import { Bars, LineChart, Sparkline } from '@/admin/charts';

type Row = {
  puzzle_id: string; number: number; name_mr: string; type_name: string; live_date: string | null;
  opens: number; players: number; started: number; completed: number;
  median_solve_ms: number | null; avg_solve_ms: number | null; total_play_ms: number;
  shares: number; share_whatsapp: number; share_facebook: number; share_instagram: number; share_copy: number; share_native: number;
  arrivals: number; suggested: number;
};
const NUMERIC: (keyof Row)[] = [
  'opens', 'players', 'started', 'completed', 'median_solve_ms', 'avg_solve_ms', 'total_play_ms', 'shares',
  'share_whatsapp', 'share_facebook', 'share_instagram', 'share_copy', 'share_native', 'arrivals', 'suggested',
];

type Day = {
  day: string; opens: number; players: number; started: number; completed: number; median_solve_ms: number | null;
  play_ms: number; shares: number; share_whatsapp: number; share_facebook: number; share_instagram: number;
  share_copy: number; share_native: number; arrivals: number; suggested: number;
};
const DAY_NUM: (keyof Day)[] = [
  'opens', 'players', 'started', 'completed', 'median_solve_ms', 'play_ms', 'shares', 'share_whatsapp', 'share_facebook',
  'share_instagram', 'share_copy', 'share_native', 'arrivals', 'suggested',
];

// ---------- formatting ----------
const n = (v: number) => Math.round(v).toLocaleString('en-IN');
const minutes = (ms: number) => {
  const m = ms / 60000;
  return m > 0 && m < 10 ? m.toFixed(1) : n(m);
};
const playLabel = (ms: number) => (ms >= 600 * 60000 ? `${(ms / 3600000).toFixed(ms >= 100 * 3600000 ? 0 : 1)} hrs` : `${minutes(ms)} min`);
const mmss = (ms: number | null) => {
  if (ms == null) return '–';
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
};
const rate = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);
const pct = (a: number, b: number) => (b ? `${rate(a, b)}%` : '–');
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

const toNum = <T,>(r: T, keys: (keyof T)[]) => {
  const out = { ...r } as Record<string, unknown>;
  for (const k of keys) out[k as string] = r[k] == null ? null : Number(r[k]);
  return out as T;
};

// ---------- daily data ----------
type Daily = { total: Day; days: Day[] };
const emptyDay = (day: string): Day => ({
  day, opens: 0, players: 0, started: 0, completed: 0, median_solve_ms: null, play_ms: 0, shares: 0, share_whatsapp: 0,
  share_facebook: 0, share_instagram: 0, share_copy: 0, share_native: 0, arrivals: 0, suggested: 0,
});

function useDaily(from: string, to: string, puzzleId: string | null) {
  const [data, setData] = useState<Daily | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    supabase!.rpc('admin_daily_stats', { p_from: from, p_to: to, p_puzzle: puzzleId }).then(({ data, error }) => {
      if (!alive) return;
      if (error) return setError(error.message);
      const rows = ((data ?? []) as Day[]).map((r) => toNum(r, DAY_NUM));
      const byDay = new Map(rows.filter((r) => r.day).map((r) => [r.day, r]));
      const days: Day[] = [];
      for (let d = from; d <= to && days.length < 400; d = addDays(d, 1)) days.push(byDay.get(d) ?? emptyDay(d));
      setData({ total: rows.find((r) => !r.day) ?? emptyDay(''), days });
    });
    return () => {
      alive = false;
    };
  }, [from, to, puzzleId]);
  return { data, error };
}

// ---------- metrics shown on the trend chart ----------
type Metric = { key: string; label: string; get: (d: Day) => number | null; fmt: (v: number) => string; whole: boolean };
const METRICS: Metric[] = [
  { key: 'players', label: 'Players', get: (d) => d.players, fmt: n, whole: true },
  { key: 'opens', label: 'Opens', get: (d) => d.opens, fmt: n, whole: true },
  { key: 'completed', label: 'Completed', get: (d) => d.completed, fmt: n, whole: true },
  { key: 'rate', label: 'Done %', get: (d) => rate(d.completed, d.started), fmt: (v) => `${Math.round(v)}%`, whole: true },
  { key: 'median', label: 'Typical time', get: (d) => (d.median_solve_ms == null ? null : d.median_solve_ms / 60000), fmt: (v) => `${+v.toFixed(1)}m`, whole: false },
  { key: 'play', label: 'Play time', get: (d) => d.play_ms / 60000, fmt: (v) => `${n(v)}m`, whole: true },
  { key: 'shares', label: 'Shares', get: (d) => d.shares, fmt: n, whole: true },
  { key: 'arrivals', label: 'Came via shares', get: (d) => d.arrivals, fmt: n, whole: true },
];

function DayTip({ d }: { d: Day }) {
  const line = (k: string, v: string) => (
    <div className="flex justify-between gap-3"><span className="text-ink/65">{k}</span><span className="font-bold tabular-nums">{v}</span></div>
  );
  return (
    <div className="space-y-0.5">
      <div className="font-bold mb-1">{longDate(d.day)}</div>
      {line('Players', n(d.players))}
      {line('Opens', n(d.opens))}
      {line('Completed', `${n(d.completed)} (${pct(d.completed, d.started)})`)}
      {line('Typical time', mmss(d.median_solve_ms))}
      {line('Play time', `${minutes(d.play_ms)} min`)}
      {line('Shares', n(d.shares))}
      {line('Came via shares', n(d.arrivals))}
    </div>
  );
}

function Tabs<T extends string>({ value, onChange, items, small }: { value: T; onChange: (v: T) => void; items: [T, string][]; small?: boolean }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#EFE8D8] p-1">
      {items.map(([k, label]) => (
        <button
          key={k}
          onClick={() => onChange(k)}
          className={`rounded-lg px-3 ${small ? 'py-1 text-sm' : 'py-1.5'} font-bold transition-colors ${
            value === k ? 'bg-white text-ink shadow-[0_2px_0_0_#10233F]' : 'text-ink/65 hover:text-ink'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Trend({ daily, title, csvName, compact }: { daily: Daily; title: string; csvName: string; compact?: boolean }) {
  const [metric, setMetric] = useState('players');
  const [asTable, setAsTable] = useState(false);
  const m = METRICS.find((x) => x.key === metric)!;
  const points = daily.days.map((d) => ({ x: d.day, y: m.get(d) }));
  const csv = () =>
    downloadCsv(csvName, daily.days.map((d) => ({
      date: d.day, players: d.players, opens: d.opens, started: d.started, completed: d.completed, completion_rate: pct(d.completed, d.started),
      median_solve_minutes: d.median_solve_ms == null ? '' : (d.median_solve_ms / 60000).toFixed(1), play_minutes: Math.round(d.play_ms / 60000),
      shares: d.shares, whatsapp: d.share_whatsapp, facebook: d.share_facebook, instagram: d.share_instagram, copy_link: d.share_copy,
      phone_share: d.share_native, came_via_shares: d.arrivals, from_suggestions: d.suggested,
    })));

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h3 className={`${compact ? 'text-lg' : 'text-xl'} font-bold mr-auto`}>{title}</h3>
        <button className="text-sm font-bold text-orange-deep hover:underline" onClick={() => setAsTable(!asTable)}>
          {asTable ? 'Show chart' : 'Show as table'}
        </button>
        <button className="text-sm font-bold text-orange-deep hover:underline" onClick={csv}>Download days CSV</button>
      </div>
      {!asTable && (
        <>
          <Tabs small value={metric} onChange={setMetric} items={METRICS.map((x) => [x.key, x.label])} />
          <div className="mt-3">
            <LineChart
              label={`${m.label} per day`}
              points={points}
              fmt={m.fmt}
              whole={m.whole}
              height={compact ? 200 : 260}
              tooltip={(i) => <DayTip d={daily.days[i]} />}
            />
          </div>
        </>
      )}
      {asTable && (
        <div className="max-h-none overflow-x-auto">
          <table className="w-full text-left text-sm bg-white rounded-xl border border-line border-separate border-spacing-0 overflow-hidden">
            <thead className="bg-cream">
              <tr>
                {['Date', 'Players', 'Opens', 'Completed', 'Typical time', 'Play time', 'Shares', 'Came via shares'].map((h) => (
                  <th key={h} className="px-3 py-2 font-bold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...daily.days].reverse().map((d) => (
                <tr key={d.day} className={d.opens ? '' : 'text-ink/40'}>
                  <td className="px-3 py-1.5 border-t border-line whitespace-nowrap font-bold">{longDate(d.day)}</td>
                  <td className="px-3 py-1.5 border-t border-line tabular-nums">{n(d.players)}</td>
                  <td className="px-3 py-1.5 border-t border-line tabular-nums">{n(d.opens)}</td>
                  <td className="px-3 py-1.5 border-t border-line tabular-nums whitespace-nowrap">{n(d.completed)} <span className="text-ink/55">({pct(d.completed, d.started)})</span></td>
                  <td className="px-3 py-1.5 border-t border-line tabular-nums whitespace-nowrap">{mmss(d.median_solve_ms)}</td>
                  <td className="px-3 py-1.5 border-t border-line tabular-nums whitespace-nowrap">{minutes(d.play_ms)} min</td>
                  <td className="px-3 py-1.5 border-t border-line tabular-nums">{n(d.shares)}</td>
                  <td className="px-3 py-1.5 border-t border-line tabular-nums">{n(d.arrivals)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------- KPI tiles ----------
function Kpi({ label, value, sub, spark }: { label: string; value: string; sub?: string; spark?: (number | null)[] }) {
  return (
    <div className="rounded-2xl border-2 border-ink bg-paper px-4 pt-3 pb-2 flex flex-col">
      <div className="text-sm font-bold text-ink/65">{label}</div>
      <div className="text-3xl font-heading font-extrabold leading-tight tabular-nums">{value}</div>
      <div className="text-sm text-ink/60 min-h-[1.25rem]">{sub}</div>
      {spark && <div className="mt-auto pt-1"><Sparkline values={spark} /></div>}
    </div>
  );
}

function Overview({ daily }: { daily: Daily }) {
  const t = daily.total;
  const s = (f: (d: Day) => number | null) => daily.days.map(f);
  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
      <Kpi label="Players" value={n(t.players)} sub="different people" spark={s((d) => d.players)} />
      <Kpi label="Opens" value={n(t.opens)} sub={t.players ? `${(t.opens / t.players).toFixed(1)} visits per player` : 'visits'} spark={s((d) => d.opens)} />
      <Kpi label="Completed" value={n(t.completed)} sub={`${pct(t.completed, t.started)} of puzzles started`} spark={s((d) => d.completed)} />
      <Kpi label="Typical time" value={mmss(t.median_solve_ms)} sub="to finish a puzzle" spark={s((d) => d.median_solve_ms)} />
      <Kpi label="Play time" value={playLabel(t.play_ms)} sub={t.players ? `${minutes(t.play_ms / t.players)} min per player` : ''} spark={s((d) => d.play_ms)} />
      <Kpi label="Shares" value={n(t.shares)} sub={t.shares ? `WhatsApp ${pct(t.share_whatsapp, t.shares)}` : ''} spark={s((d) => d.shares)} />
      <Kpi label="Came via shares" value={n(t.arrivals)} sub="people from shared links" spark={s((d) => d.arrivals)} />
      <Kpi label="From suggestions" value={n(t.suggested)} sub="opened from a ‘next’ card" spark={s((d) => d.suggested)} />
    </div>
  );
}

// ---------- returning players ----------
type RDay = { day: string; active: number; new_players: number; returning_players: number; back_next_day: number; back_within_7: number };
type RSum = { players: number; new_players: number; came_back: number; regulars: number; avg_days: number };
const R_NUM = ['active', 'new_players', 'returning_players', 'back_next_day', 'back_within_7'] as const;

function Returning({ from, to }: { from: string; to: string }) {
  const [days, setDays] = useState<RDay[] | null>(null);
  const [sum, setSum] = useState<RSum | null>(null);
  const [err, setErr] = useState('');
  const [metric, setMetric] = useState('returning');
  const [asTable, setAsTable] = useState(false);
  const today = istToday();
  useEffect(() => {
    let alive = true;
    setDays(null); setSum(null); setErr('');
    Promise.all([
      supabase!.rpc('admin_retention', { p_from: from, p_to: to }),
      supabase!.rpc('admin_retention_summary', { p_from: from, p_to: to }),
    ]).then(([a, b]) => {
      if (!alive) return;
      const e = a.error || b.error;
      if (e) return setErr(e.message.includes('admin_retention') ? 'Returning players: the new database step has not been applied yet.' : e.message);
      const by = new Map(((a.data ?? []) as RDay[]).map((r) => {
        const o: any = { day: r.day };
        R_NUM.forEach((k) => (o[k] = Number(r[k]) || 0));
        return [r.day, o as RDay];
      }));
      const out: RDay[] = [];
      for (let d = from; d <= to && out.length < 400; d = addDays(d, 1))
        out.push(by.get(d) ?? { day: d, active: 0, new_players: 0, returning_players: 0, back_next_day: 0, back_within_7: 0 });
      setDays(out);
      const s = ((b.data ?? []) as any[])[0] ?? {};
      setSum({ players: Number(s.players) || 0, new_players: Number(s.new_players) || 0, came_back: Number(s.came_back) || 0, regulars: Number(s.regulars) || 0, avg_days: Number(s.avg_days) || 0 });
    });
    return () => { alive = false; };
  }, [from, to]);

  if (err) return <p className="font-bold text-[#8A1C14]">{err}</p>;
  if (!days || !sum) return <p className="animate-pulse">Loading…</p>;

  // A day's "back next day" is only known once the next day is over; "within 7 days" once 7 more days have passed.
  const nextKnown = (d: string) => addDays(d, 1) < today;
  const weekKnown = (d: string) => addDays(d, 7) < today;
  const share = (a: number, b: number) => (b ? (a / b) * 100 : null);
  const R_METRICS: { key: string; label: string; get: (d: RDay) => number | null; fmt: (v: number) => string }[] = [
    { key: 'returning', label: 'Returning players', get: (d) => d.returning_players, fmt: n },
    { key: 'new', label: 'New players', get: (d) => d.new_players, fmt: n },
    { key: 'share', label: 'Returning %', get: (d) => share(d.returning_players, d.active), fmt: (v) => `${Math.round(v)}%` },
    { key: 'next', label: 'Back next day %', get: (d) => (nextKnown(d.day) ? share(d.back_next_day, d.active) : null), fmt: (v) => `${Math.round(v)}%` },
    { key: 'week', label: 'Back within 7 days %', get: (d) => (weekKnown(d.day) ? share(d.back_within_7, d.active) : null), fmt: (v) => `${Math.round(v)}%` },
  ];
  const m = R_METRICS.find((x) => x.key === metric)!;

  // Compare the first and last 7 days of the range for the "growth" line.
  const avg = (xs: RDay[]) => (xs.length ? xs.reduce((t, d) => t + d.returning_players, 0) / xs.length : 0);
  const first = avg(days.slice(0, 7)), last = avg(days.slice(-7));
  const growth = days.length >= 14 && first > 0 ? Math.round(((last - first) / first) * 100) : null;
  const tot = days.reduce((t, d) => ({ a: t.a + d.active, r: t.r + d.returning_players }), { a: 0, r: 0 });
  const nk = days.filter((d) => nextKnown(d.day)).reduce((t, d) => ({ a: t.a + d.active, b: t.b + d.back_next_day }), { a: 0, b: 0 });
  const wk = days.filter((d) => weekKnown(d.day)).reduce((t, d) => ({ a: t.a + d.active, b: t.b + d.back_within_7 }), { a: 0, b: 0 });

  return (
    <div>
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4 mb-4">
        <Kpi label="Returning players / day" value={days.length ? (tot.r / days.length).toFixed(1) : '–'}
          sub={growth == null ? 'average' : `${growth >= 0 ? '▲' : '▼'} ${Math.abs(growth)}% last 7 days vs first 7`}
          spark={days.map((d) => d.returning_players)} />
        <Kpi label="Came back" value={n(sum.came_back)} sub={`of ${n(sum.players)} players played on 2+ days`} />
        <Kpi label="Back next day" value={pct(nk.b, nk.a)} sub="of a day's players return tomorrow" />
        <Kpi label="Back within 7 days" value={pct(wk.b, wk.a)} sub={`regulars (4+ days): ${n(sum.regulars)}`} />
      </div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h3 className="text-xl font-bold mr-auto">Returning players · day by day</h3>
        <button className="text-sm font-bold text-orange-deep hover:underline" onClick={() => setAsTable(!asTable)}>{asTable ? 'Show chart' : 'Show as table'}</button>
        <button className="text-sm font-bold text-orange-deep hover:underline" onClick={() => downloadCsv(`chala-kheluya-returning-${from}-to-${to}.csv`, days.map((d) => ({
          date: d.day, players: d.active, new_players: d.new_players, returning_players: d.returning_players,
          back_next_day: nextKnown(d.day) ? d.back_next_day : '', back_within_7_days: weekKnown(d.day) ? d.back_within_7 : '',
        })))}>Download CSV</button>
      </div>
      {!asTable ? (
        <>
          <Tabs small value={metric} onChange={setMetric} items={R_METRICS.map((x) => [x.key, x.label])} />
          <div className="mt-3">
            <LineChart label={`${m.label} per day`} points={days.map((d) => ({ x: d.day, y: m.get(d) }))} fmt={m.fmt} whole height={240}
              tooltip={(i) => { const d = days[i]; return (
                <div className="text-sm">
                  <div className="font-bold">{longDate(d.day)}</div>
                  <div>Players: {n(d.active)} · new {n(d.new_players)} · returning {n(d.returning_players)}</div>
                  <div>Back next day: {nextKnown(d.day) ? `${n(d.back_next_day)} (${pct(d.back_next_day, d.active)})` : 'not known yet'}</div>
                  <div>Back within 7 days: {weekKnown(d.day) ? `${n(d.back_within_7)} (${pct(d.back_within_7, d.active)})` : 'not known yet'}</div>
                </div>); }} />
          </div>
        </>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm bg-white rounded-xl border border-line border-separate border-spacing-0 overflow-hidden">
            <thead className="bg-cream"><tr>{['Date', 'Players', 'New', 'Returning', 'Back next day', 'Back within 7 days'].map((h) => <th key={h} className="px-3 py-2 font-bold whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.day} className={d.active ? '' : 'text-ink/40'}>
                  <td className="px-3 py-1.5 border-t border-line whitespace-nowrap font-bold">{longDate(d.day)}</td>
                  <td className="px-3 py-1.5 border-t border-line tabular-nums">{n(d.active)}</td>
                  <td className="px-3 py-1.5 border-t border-line tabular-nums">{n(d.new_players)}</td>
                  <td className="px-3 py-1.5 border-t border-line tabular-nums">{n(d.returning_players)} <span className="text-ink/55">({pct(d.returning_players, d.active)})</span></td>
                  <td className="px-3 py-1.5 border-t border-line tabular-nums">{nextKnown(d.day) ? `${n(d.back_next_day)} (${pct(d.back_next_day, d.active)})` : '…'}</td>
                  <td className="px-3 py-1.5 border-t border-line tabular-nums">{weekKnown(d.day) ? `${n(d.back_within_7)} (${pct(d.back_within_7, d.active)})` : '…'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-sm text-ink/55">“Returning” = played on an earlier day too. One phone = one player. Back-next-day and 7-day figures appear once those days have passed.</p>
    </div>
  );
}

// ---------- WhatsApp community links (?s=cm) ----------
type CDay = { day: string; players: number; new_players: number; back_next_day: number };
function Community({ from, to }: { from: string; to: string }) {
  const [days, setDays] = useState<CDay[] | null>(null);
  const [err, setErr] = useState('');
  const today = istToday();
  useEffect(() => {
    let alive = true;
    setDays(null); setErr('');
    supabase!.rpc('admin_community', { p_from: from, p_to: to }).then(({ data, error }) => {
      if (!alive) return;
      if (error) return setErr(error.message.includes('admin_community') ? 'Community figures: the new database step has not been applied yet.' : error.message);
      const by = new Map(((data ?? []) as any[]).map((r) => [r.day, { day: r.day, players: Number(r.players) || 0, new_players: Number(r.new_players) || 0, back_next_day: Number(r.back_next_day) || 0 }]));
      const out: CDay[] = [];
      for (let d = from; d <= to && out.length < 400; d = addDays(d, 1)) out.push(by.get(d) ?? { day: d, players: 0, new_players: 0, back_next_day: 0 });
      setDays(out);
    });
    return () => { alive = false; };
  }, [from, to]);
  if (err) return <p className="font-bold text-[#8A1C14]">{err}</p>;
  if (!days) return <p className="animate-pulse">Loading…</p>;
  const t = days.reduce((a, d) => ({ p: a.p + d.players, nw: a.nw + d.new_players }), { p: 0, nw: 0 });
  const known = days.filter((d) => addDays(d.day, 1) < today).reduce((a, d) => ({ p: a.p + d.players, b: a.b + d.back_next_day }), { p: 0, b: 0 });
  return (
    <div>
      <h3 className="text-xl font-bold">From the WhatsApp community</h3>
      <p className="text-sm text-ink/55 mb-3">People who tapped a community link (ending ?s=cm). Get today’s post under Admin → Puzzles.</p>
      {t.p === 0 ? (
        <p className="text-ink/70">No taps from community links in these dates yet. Post today’s link from Admin → Puzzles to start counting.</p>
      ) : (
        <div className="grid gap-3 grid-cols-2 md:grid-cols-3">
          <Kpi label="Taps from community" value={n(t.p)} sub="people per day, added up" spark={days.map((d) => d.players)} />
          <Kpi label="New to the site" value={n(t.nw)} sub={`${pct(t.nw, t.p)} were first visits`} />
          <Kpi label="Back next day" value={pct(known.b, known.p)} sub="of community players" />
        </div>
      )}
    </div>
  );
}

// ---------- shop: visits and book interest ----------
type SDay = { day: string; visitors: number; views: number; started: number; interested: number; copies: number };
function Shop({ from, to }: { from: string; to: string }) {
  const [days, setDays] = useState<SDay[] | null>(null);
  const [err, setErr] = useState('');
  const [metric, setMetric] = useState<'visitors' | 'interested'>('visitors');
  useEffect(() => {
    let alive = true;
    setDays(null); setErr('');
    supabase!.rpc('admin_shop_stats', { p_from: from, p_to: to }).then(({ data, error }) => {
      if (!alive) return;
      if (error) return setErr(error.message.includes('admin_shop_stats') ? 'Shop figures: the new database step has not been applied yet.' : error.message);
      setDays(((data ?? []) as any[]).map((r) => ({ day: r.day, visitors: Number(r.visitors) || 0, views: Number(r.views) || 0, started: Number(r.started) || 0, interested: Number(r.interested) || 0, copies: Number(r.copies) || 0 })));
    });
    return () => { alive = false; };
  }, [from, to]);
  if (err) return <p className="font-bold text-[#8A1C14]">{err}</p>;
  if (!days) return <p className="animate-pulse">Loading…</p>;
  const t = days.reduce((a, d) => ({ v: a.v + d.visitors, s: a.s + d.started, i: a.i + d.interested, c: a.c + d.copies }), { v: 0, s: 0, i: 0, c: 0 });
  return (
    <div>
      <h3 className="text-xl font-bold">Shop · large-print puzzle book</h3>
      <p className="text-sm text-ink/55 mb-3">Visits to the shop page and the “tell me when it’s ready” form. The names and numbers are under Admin → People.</p>
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        <Kpi label="Shop visitors" value={n(t.v)} sub="people per day, added up" spark={days.map((d) => d.visitors)} />
        <Kpi label="Started the form" value={n(t.s)} sub={`${pct(t.s, t.v)} of visitors`} />
        <Kpi label="Left their number" value={n(t.i)} sub={`${pct(t.i, t.v)} of visitors`} spark={days.map((d) => d.interested)} />
        <Kpi label="Copies asked for" value={n(t.c)} sub="where people said" />
      </div>
      {t.v > 0 && (
        <div className="mt-4">
          <Tabs small value={metric} onChange={setMetric} items={[['visitors', 'Shop visitors'], ['interested', 'Left their number']]} />
          <div className="mt-3">
            <LineChart label={metric === 'visitors' ? 'Shop visitors per day' : 'Numbers left per day'} points={days.map((d) => ({ x: d.day, y: d[metric] }))} fmt={n} whole height={200}
              tooltip={(i) => { const d = days[i]; return (
                <div className="text-sm">
                  <div className="font-bold">{longDate(d.day)}</div>
                  <div>Visitors: {n(d.visitors)} ({n(d.views)} visits)</div>
                  <div>Started the form: {n(d.started)}</div>
                  <div>Left their number: {n(d.interested)}{d.copies ? ` · ${n(d.copies)} copies` : ''}</div>
                </div>); }} />
          </div>
        </div>
      )}
      <PromoSources from={from} to={to} />
    </div>
  );
}

/** Where shop visits and orders came from: the finish card, the puzzle list, or elsewhere. */
function PromoSources({ from, to }: { from: string; to: string }) {
  const [rows, setRows] = useState<{ source: string; visitors: number; orders: number; paid: number }[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    let alive = true;
    setRows(null); setErr('');
    supabase!.rpc('admin_shop_promo_stats', { p_from: from, p_to: to }).then(({ data, error }) => {
      if (!alive) return;
      if (error) return setErr(error.message.includes('admin_shop_promo_stats') ? 'Where shoppers came from: the new database step has not been applied yet.' : error.message);
      setRows(((data ?? []) as any[]).map((r) => ({ source: r.source, visitors: Number(r.visitors) || 0, orders: Number(r.orders) || 0, paid: Number(r.paid_paise) || 0 })));
    });
    return () => { alive = false; };
  }, [from, to]);
  const label: Record<string, string> = { fin: 'Finish card (after a puzzle)', lib: 'Puzzle list card', other: 'Everything else (shop menu, links, WhatsApp)' };
  const order = ['fin', 'lib', 'other'];
  return (
    <div className="mt-6">
      <h3 className="text-lg font-bold">Where shoppers came from</h3>
      <p className="text-sm text-ink/55 mb-2">Visitors to shop pages and orders placed, by where they tapped. Counting starts from this update.</p>
      {err && <p className="font-bold text-[#8A1C14]">{err}</p>}
      {!err && !rows && <p className="animate-pulse">Loading…</p>}
      {rows && (
        <div className="grid gap-2">
          {order.map((k) => {
            const r = rows.find((x) => x.source === k) ?? { source: k, visitors: 0, orders: 0, paid: 0 };
            return (
              <div key={k} className="rounded-xl border-2 border-ink/10 bg-white p-3">
                <div className="font-bold">{label[k]}</div>
                <div className="text-base">
                  {n(r.visitors)} visitors · {n(r.orders)} orders ({pct(r.orders, r.visitors)}) · ₹{n(Math.round(r.paid / 100))} paid
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------- repeat visits ----------
function VisitPattern({ puzzleId, from, to }: { puzzleId: string; from: string; to: string }) {
  const [v, setV] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    let alive = true;
    supabase!.rpc('admin_visit_pattern', { p_puzzle: puzzleId, p_from: from, p_to: to }).then(({ data }) => {
      if (alive) setV(Object.fromEntries(((data ?? []) as { bucket: string; n: number }[]).map((r) => [r.bucket, Number(r.n)])));
    });
    return () => { alive = false; };
  }, [puzzleId, from, to]);
  if (!v) return <p className="animate-pulse text-ink/60">Loading…</p>;
  const g = (k: string) => v[k] ?? 0;
  return (
    <>
      <p className="text-sm font-bold text-ink/60 mb-2">Players who opened it</p>
      <Bars fmt={n} items={[
        { label: 'Once', value: g('visits_1') },
        { label: 'Twice', value: g('visits_2') },
        { label: '3+ times', value: g('visits_3plus') },
      ]} />
      <p className="text-sm font-bold text-ink/60 mt-4 mb-2">Repeat opens, time since last</p>
      <Bars fmt={n} items={[
        { label: 'Under 2 min', value: g('gap_short') },
        { label: '2–60 min', value: g('gap_hour') },
        { label: 'Over 1 hour', value: g('gap_later') },
      ]} />
      <p className="mt-3 text-sm text-ink/55">Under 2 min ≈ page reloaded or back-and-forth. Over 1 hour ≈ came back later.</p>
    </>
  );
}

// ---------- puzzle detail card ----------
function shareItems(r: { wa: number; fb: number; ig: number; copy: number; phone: number }) {
  return [
    { label: 'WhatsApp', value: r.wa },
    { label: 'Facebook', value: r.fb },
    { label: 'Instagram', value: r.ig },
    { label: 'Copy link', value: r.copy },
    { label: 'Phone share', value: r.phone },
  ];
}

function PuzzleDetail({ r, from, to }: { r: Row; from: string; to: string }) {
  // Chart starts on the release day (no flat line of zeros before the puzzle existed).
  const start = r.live_date && r.live_date > from && r.live_date <= to ? r.live_date : from;
  const { data, error } = useDaily(start, to, r.puzzle_id);
  const fact = (k: string, v: string) => (
    <div className="flex justify-between gap-3 py-1 border-b border-line/70 last:border-0">
      <span className="text-ink/65">{k}</span><span className="font-bold tabular-nums text-right">{v}</span>
    </div>
  );
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <div className="rounded-xl bg-white border border-line p-4">
        <h4 className="font-bold mb-2">Details</h4>
        <div className="text-[0.95rem]">
          {fact('Type', r.type_name)}
          {fact('Released', r.live_date ? longDate(r.live_date) : '–')}
          {fact('Visits', r.players ? `${n(r.opens)} (${(r.opens / r.players).toFixed(1)} per player)` : n(r.opens))}
          {fact('Typical time', mmss(r.median_solve_ms))}
          {fact('Average time', mmss(r.avg_solve_ms))}
          {fact('Play time', playLabel(r.total_play_ms))}
          {fact('Came via shares', `${n(r.arrivals)} people`)}
          {fact('From suggestions', n(r.suggested))}
        </div>
      </div>
      <div className="rounded-xl bg-white border border-line p-4">
        <h4 className="font-bold mb-3">How far people got <span className="font-normal text-ink/55">(people)</span></h4>
        <Bars
          fmt={n}
          items={[
            { label: 'Opened', value: r.players },
            { label: 'Started', value: r.started, note: r.players ? `${pct(r.started, r.players)}` : undefined },
            { label: 'Completed', value: r.completed, note: r.started ? `${pct(r.completed, r.started)}` : undefined },
          ]}
        />
        <p className="mt-3 text-sm text-ink/55">Each person counts once, however many times they opened it. Completed % is out of people who started.</p>
      </div>
      <div className="rounded-xl bg-white border border-line p-4">
        <h4 className="font-bold mb-3">Repeat visits</h4>
        <VisitPattern puzzleId={r.puzzle_id} from={from} to={to} />
      </div>
      <div className="rounded-xl bg-white border border-line p-4">
        <h4 className="font-bold mb-3">Shares by button <span className="font-normal text-ink/55">({n(r.shares)})</span></h4>
        {r.shares ? (
          <Bars fmt={n} items={shareItems({ wa: r.share_whatsapp, fb: r.share_facebook, ig: r.share_instagram, copy: r.share_copy, phone: r.share_native })} />
        ) : (
          <p className="text-ink/60">No shares yet.</p>
        )}
      </div>
      <div className="md:col-span-2 xl:col-span-4 rounded-xl bg-white border border-line p-4">
        {error && <p className="font-bold text-[#8A1C14]">{error}</p>}
        {!data && !error && <p className="animate-pulse">Loading days…</p>}
        {data && <Trend compact daily={data} title="Day by day" csvName={`chala-kheluya-${r.number}-daily.csv`} />}
      </div>
    </div>
  );
}

// ---------- main screen ----------
type SortKey = 'number' | 'players' | 'opens' | 'rate' | 'median' | 'play' | 'shares';

function DetailedStats() {
  const today = istToday();
  const [from, setFrom] = useState(addDays(today, -29));
  const [to, setTo] = useState(today);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState<'puzzle' | 'type'>('puzzle');
  const [typeFilter, setTypeFilter] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'number', desc: true });
  const daily = useDaily(from, to, null);

  useEffect(() => {
    setRows(null);
    supabase!.rpc('admin_puzzle_stats', { p_from: from || null, p_to: to || null }).then(({ data, error }) => {
      if (error) return setError(error.message);
      setRows(((data ?? []) as Row[]).map((r) => toNum(r, NUMERIC)));
    });
  }, [from, to]);

  const preset = (days: number) => { setFrom(addDays(today, -(days - 1))); setTo(today); };
  const presetOn = (days: number) => to === today && from === addDays(today, -(days - 1));

  const sortVal = (r: Row): number => {
    switch (sort.key) {
      case 'players': return r.players;
      case 'opens': return r.opens;
      case 'rate': return rate(r.completed, r.started) ?? -1;
      case 'median': return r.median_solve_ms ?? -1;
      case 'play': return r.total_play_ms;
      case 'shares': return r.shares;
      default: return r.number;
    }
  };
  const shown = useMemo(() => {
    const list = (rows ?? []).filter((r) => !typeFilter || r.type_name === typeFilter);
    return [...list].sort((a, b) => (sort.desc ? sortVal(b) - sortVal(a) : sortVal(a) - sortVal(b)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, typeFilter, sort]);
  const sum = (list: Row[], k: keyof Row) => list.reduce((s, r) => s + Number(r[k] ?? 0), 0);

  const byType = useMemo(() => {
    const m = new Map<string, Row[]>();
    for (const r of rows ?? []) m.set(r.type_name, [...(m.get(r.type_name) ?? []), r]);
    return [...m.entries()].map(([type, list]) => ({ type, list })).sort((a, b) => sum(b.list, 'opens') - sum(a.list, 'opens'));
  }, [rows]);

  const exportCsv = () =>
    downloadCsv(`chala-kheluya-stats-${from}-to-${to}.csv`, shown.map((r) => ({
      number: r.number, puzzle: r.name_mr, type: r.type_name, released: r.live_date ?? '', opens: r.opens, players: r.players,
      started: r.started, completed: r.completed, completion_rate: pct(r.completed, r.started),
      median_solve_minutes: r.median_solve_ms == null ? '' : (r.median_solve_ms / 60000).toFixed(1),
      play_minutes: Math.round(r.total_play_ms / 60000), shares: r.shares, whatsapp: r.share_whatsapp, facebook: r.share_facebook,
      instagram: r.share_instagram, copy_link: r.share_copy, phone_share: r.share_native, came_via_shares: r.arrivals, from_suggestions: r.suggested,
    })));

  const Th = ({ k, children, right }: { k?: SortKey; children: string; right?: boolean }) => (
    <th className={`px-3 py-2.5 text-sm font-bold whitespace-nowrap ${right ? 'text-right' : ''}`}>
      {k ? (
        <button
          className={`inline-flex items-center gap-1 hover:text-orange-deep ${sort.key === k ? 'text-orange-deep' : ''}`}
          onClick={() => setSort({ key: k, desc: sort.key === k ? !sort.desc : true })}
        >
          {children}
          <span className="text-xs w-2">{sort.key === k ? (sort.desc ? '▼' : '▲') : ''}</span>
        </button>
      ) : children}
    </th>
  );
  const td = 'px-3 py-2 border-t border-line';
  const num = `${td} text-right tabular-nums whitespace-nowrap`;

  const DoneCell = ({ done, started }: { done: number; started: number }) => {
    const r = rate(done, started);
    return (
      <td className={num}>
        <span className="inline-flex items-center gap-2 justify-end">
          <span className="hidden md:block w-14 h-2 rounded-full bg-[#EFE8D8] overflow-hidden">
            <span className="block h-full rounded-full bg-green" style={{ width: `${r ?? 0}%` }} />
          </span>
          <span className="w-10">{r == null ? '–' : `${r}%`}</span>
        </span>
      </td>
    );
  };

  return (
    <div>
      {/* Header + date range */}
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl mr-auto">Detailed stats</h2>
        <Tabs<string>
          value={presetOn(7) ? '7' : presetOn(30) ? '30' : presetOn(90) ? '90' : 'custom'}
          onChange={(v) => v !== 'custom' && preset(Number(v))}
          items={[['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['custom', 'Custom']]}
        />
        <div className="flex items-center gap-2">
          <input type="date" aria-label="From" className={`${input} !w-auto !py-1.5`} value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
          <span className="text-ink/60">to</span>
          <input type="date" aria-label="To" className={`${input} !w-auto !py-1.5`} value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
        </div>
      </div>
      <p className="mt-1 text-sm text-ink/55">{longDate(from)} – {longDate(to)} · India time · admin previews are not counted</p>
      {error && <p className="mt-4 font-bold text-[#8A1C14]">{error}</p>}
      {daily.error && <p className="mt-4 font-bold text-[#8A1C14]">{daily.error}</p>}

      {/* KPIs + trend */}
      <div className="mt-5">
        {daily.data ? <Overview daily={daily.data} /> : !daily.error && <p className="animate-pulse">Loading…</p>}
      </div>
      {daily.data && (
        <Card className="mt-4">
          <Trend daily={daily.data} title="Daily engagement · all puzzles" csvName={`chala-kheluya-daily-${from}-to-${to}.csv`} />
        </Card>
      )}

      <h2 className="mt-8 text-2xl">Returning players</h2>
      <Card className="mt-3">
        <Returning from={from} to={to} />
      </Card>
      <Card className="mt-3">
        <Community from={from} to={to} />
      </Card>
      <Card className="mt-3">
        <Shop from={from} to={to} />
      </Card>

      {/* Puzzle table */}
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <h2 className="text-2xl mr-2">Puzzles</h2>
        <Tabs<'puzzle' | 'type'>
          value={view}
          onChange={(v) => { setView(v); setTypeFilter(''); setOpen(null); }}
          items={[['puzzle', 'By puzzle'], ['type', 'By type']]}
        />
        {typeFilter && view === 'puzzle' && (
          <span className="inline-flex items-center gap-2 rounded-full bg-navy text-white px-3 py-1 text-sm font-bold">
            {typeFilter}
            <button onClick={() => setTypeFilter('')} aria-label="Show all types" className="font-extrabold">✕</button>
          </span>
        )}
        <button className={`${btnQuiet} !py-1.5 ml-auto`} onClick={exportCsv} disabled={!shown.length}>Download CSV</button>
      </div>
      <p className="mt-1 text-sm text-ink/55">
        {view === 'puzzle' ? 'Tap a row for details, shares and the day-by-day chart. Tap a column name to sort.' : 'Tap a type to see its puzzles.'}
      </p>

      {!rows ? (
        <p className="mt-4 animate-pulse">Loading…</p>
      ) : view === 'type' ? (
        <div className="mt-3 overflow-x-auto rounded-2xl border-2 border-ink bg-paper">
          <table className="w-full text-left text-base border-separate border-spacing-0">
            <thead className="bg-cream">
              <tr>
                <Th>Puzzle type</Th><Th right>Puzzles</Th><Th right>Opens</Th><Th right>Players*</Th><Th right>Done</Th><Th right>Play time</Th><Th right>Shares</Th><Th right>Came via shares</Th>
              </tr>
            </thead>
            <tbody>
              {byType.map(({ type, list }) => (
                <tr key={type} className="cursor-pointer hover:bg-orange-soft/50" onClick={() => { setTypeFilter(type); setView('puzzle'); }}>
                  <td className={`${td} font-bold`}>{type} <span className="text-sm font-normal text-orange-deep">→</span></td>
                  <td className={num}>{list.length}</td>
                  <td className={num}>{n(sum(list, 'opens'))}</td>
                  <td className={num}>{n(sum(list, 'players'))}</td>
                  <DoneCell done={sum(list, 'completed')} started={sum(list, 'started')} />
                  <td className={num}>{playLabel(sum(list, 'total_play_ms'))}</td>
                  <td className={num}>{n(sum(list, 'shares'))}</td>
                  <td className={num}>{n(sum(list, 'arrivals'))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-3 py-2 border-t border-line text-xs text-ink/55">* Players added up across puzzles, so one person who played two puzzles counts twice.</p>
        </div>
      ) : shown.length === 0 ? (
        <Card className="mt-3">No puzzles in this view.</Card>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-2xl border-2 border-ink bg-paper">
          <table className="w-full text-left text-base border-separate border-spacing-0">
            <thead className="bg-cream">
              <tr>
                <Th k="number">No.</Th>
                <Th>Puzzle</Th>
                <Th>Released</Th>
                <Th k="players" right>Players</Th>
                <Th k="opens" right>Opens</Th>
                <Th k="rate" right>Done</Th>
                <Th k="median" right>Typical time</Th>
                <Th k="play" right>Play time</Th>
                <Th k="shares" right>Shares</Th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const isOpen = open === r.puzzle_id;
                return (
                  <Fragment key={r.puzzle_id}>
                    <tr
                      className={`cursor-pointer ${isOpen ? 'bg-orange-soft' : r.opens ? 'hover:bg-orange-soft/40' : 'text-ink/45 hover:bg-cream'}`}
                      onClick={() => setOpen(isOpen ? null : r.puzzle_id)}
                      aria-expanded={isOpen}
                    >
                      <td className={`${td} font-bold tabular-nums`}>{r.number}</td>
                      <td className={`${td} max-w-[18rem]`}>
                        <div className="truncate">
                          <span className="font-bold text-[1.05rem]">{r.name_mr}</span>
                          {r.type_name !== r.name_mr && <span className="ml-2 text-sm text-ink/55">{r.type_name}</span>}
                        </div>
                      </td>
                      <td className={`${td} whitespace-nowrap text-ink/75`}>{r.live_date ? shortDate(r.live_date) : '–'}</td>
                      <td className={`${num} font-bold`}>{n(r.players)}</td>
                      <td className={num}>{n(r.opens)}</td>
                      <DoneCell done={r.completed} started={r.started} />
                      <td className={num}>{mmss(r.median_solve_ms)}</td>
                      <td className={num}>{playLabel(r.total_play_ms)}</td>
                      <td className={num}>{n(r.shares)}</td>
                      <td className={`${td} text-center text-orange-deep font-bold`}>
                        <span className={`inline-block transition-transform ${isOpen ? 'rotate-180' : ''}`}>▾</span>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={10} className="border-t border-line bg-cream/70 p-3 sm:p-4">
                          <PuzzleDetail r={r} from={from} to={to} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}


// ---------- simple view: six numbers, day to day ----------
type SDay6 = { day: string; players: number; new_players: number; returning_players: number; solvers: number; shares: number; via_links: number };
const SIX: { key: keyof Omit<SDay6, 'day'>; label: string; hint: string }[] = [
  { key: 'players', label: 'Players', hint: 'people who opened a puzzle' },
  { key: 'new_players', label: 'New', hint: 'first visit ever' },
  { key: 'returning_players', label: 'Returning', hint: 'played on an earlier day too' },
  { key: 'solvers', label: 'Solved', hint: 'finished at least one puzzle' },
  { key: 'shares', label: 'Shares', hint: 'share-button taps' },
  { key: 'via_links', label: 'Came via links', hint: 'from shared or community links' },
];
const toDay6 = (r: any): SDay6 => ({
  day: r.day, players: Number(r.players) || 0, new_players: Number(r.new_players) || 0, returning_players: Number(r.returning_players) || 0,
  solvers: Number(r.solvers) || 0, shares: Number(r.shares) || 0, via_links: Number(r.via_links) || 0,
});

function SimpleStats() {
  const today = istToday();
  const from = addDays(today, -13);
  const [days, setDays] = useState<SDay6[] | null>(null);
  const [cmp, setCmp] = useState<SDay6 | null>(null);
  const [err, setErr] = useState('');
  // India clock time now, e.g. "13:20:05" — yesterday is counted only up to this time, for a fair comparison
  const nowIst = new Date(Date.now() + 330 * 60000).toISOString().slice(11, 19);
  const nowLabel = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setErr('');
    const fetchBoth = () =>
      Promise.all([
        supabase!.rpc('admin_simple_stats', { p_from: from, p_to: today }),
        supabase!.rpc('admin_simple_stats', { p_from: addDays(today, -1), p_to: addDays(today, -1), p_cutoff: nowIst }),
      ]);
    (async () => {
      let [a, b] = await fetchBoth();
      // A slow moment on the database: wait a little and try once more before showing anything
      if (a.error || b.error) {
        await new Promise((r) => setTimeout(r, 1500));
        if (!alive) return;
        [a, b] = await fetchBoth();
      }
      if (!alive) return;
      const e = a.error || b.error;
      if (e) {
        return setErr(
          e.message.includes('admin_simple_stats')
            ? 'Stats: the new database step has not been applied yet.'
            : /timeout|cancel/i.test(e.message)
              ? 'The stats took too long to load this time.'
              : e.message,
        );
      }
      setDays(((a.data ?? []) as any[]).map(toDay6));
      setCmp(((b.data ?? []) as any[]).map(toDay6)[0] ?? null);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  if (err)
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-bold text-[#8A1C14]">{err}</p>
        <button className={btnQuiet} onClick={() => { setDays(null); setAttempt((n) => n + 1); }}>Try again</button>
      </div>
    );
  if (!days) return <p className="animate-pulse">Loading…</p>;
  const t = days.find((d) => d.day === today);
  const yFull = days.find((d) => d.day === addDays(today, -1));
  const short = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <div>
      <p className="text-sm text-ink/60 mb-3">
        Today so far (till {nowLabel}), compared with <b>yesterday by the same time</b>. Every number counts people — one phone is one person,
        however many times it reloads.
      </p>
      <div className="grid gap-3 grid-cols-2 md:grid-cols-3">
        {SIX.map(({ key, label, hint }) => {
          const now = t?.[key] ?? 0;
          const was = cmp?.[key] ?? 0;
          const diff = now - was;
          return (
            <div key={key} className="rounded-2xl border-2 border-ink bg-paper px-4 pt-3 pb-2 flex flex-col">
              <div className="text-sm font-bold text-ink/65">{label}</div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-heading font-extrabold tabular-nums">{n(now)}</span>
                <span className={`text-sm font-bold ${diff > 0 ? 'text-green' : diff < 0 ? 'text-[#8A1C14]' : 'text-ink/50'}`}>
                  {diff > 0 ? '▲' : diff < 0 ? '▼' : '='} {n(Math.abs(diff))}
                </span>
              </div>
              <div className="text-sm text-ink/60">by now yesterday: {n(was)} · all day: {n(yFull?.[key] ?? 0)}</div>
              <div className="text-xs text-ink/45">{hint}</div>
              <div className="mt-auto pt-1"><Sparkline values={days.map((d) => d[key])} /></div>
            </div>
          );
        })}
      </div>

      <h3 className="text-xl font-bold mt-6 mb-2">Last 14 days</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm bg-white rounded-xl border border-line border-separate border-spacing-0 overflow-hidden">
          <thead className="bg-cream">
            <tr>
              <th className="px-3 py-2 font-bold">Day</th>
              {SIX.map((m) => <th key={m.key} className="px-3 py-2 font-bold whitespace-nowrap">{m.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map((d) => (
              <tr key={d.day} className={d.day === today ? 'bg-orange-soft/60' : ''}>
                <td className="px-3 py-1.5 border-t border-line whitespace-nowrap font-bold">
                  {short(d.day)}{d.day === today ? ` (till ${nowLabel})` : ''}
                </td>
                {SIX.map((m) => (
                  <td key={m.key} className="px-3 py-1.5 border-t border-line tabular-nums">{n(d[m.key])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        className="mt-2 text-sm font-bold text-orange-deep hover:underline"
        onClick={() => downloadCsv(`chala-kheluya-daily-${from}-to-${today}.csv`, days.map((d) => ({ date: d.day, players: d.players, new: d.new_players, returning: d.returning_players, solved: d.solvers, shares: d.shares, came_via_links: d.via_links })))}
      >
        Download CSV
      </button>
      <Sources />
    </div>
  );
}

// ---------- where players came from ----------
type Src = { day: string; players: number; community: number; shares: number; facebook: number; facebook_ads: number; instagram: number; instagram_ads: number; notifications: number; other_links: number; direct: number };
const SRC_NUM = ['players', 'community', 'shares', 'facebook', 'facebook_ads', 'instagram', 'instagram_ads', 'notifications', 'other_links', 'direct'] as const;

function Sources() {
  const today = istToday();
  const from = addDays(today, -13);
  const [rows, setRows] = useState<Src[] | null>(null);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState('');
  useEffect(() => {
    let alive = true;
    supabase!.rpc('admin_sources', { p_from: from, p_to: today }).then(({ data, error }) => {
      if (!alive) return;
      if (error) return setErr(error.message.includes('admin_sources') ? 'Sources: the new database step has not been applied yet.' : error.message);
      setRows(((data ?? []) as any[]).map((r) => {
        const o: any = { day: r.day };
        SRC_NUM.forEach((k) => (o[k] = Number(r[k]) || 0));
        return o as Src;
      }));
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); } catch { /* ignore */ }
    setCopied(text);
    setTimeout(() => setCopied(''), 2000);
  };
  const short = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
  const withAds = (all: number, ads: number) => (ads ? `${n(all)} (ads ${n(ads)})` : n(all));
  const cols: [string, (r: Src) => string][] = [
    ['Players', (r) => n(r.players)],
    ['WhatsApp community', (r) => n(r.community)],
    ['Player shares', (r) => n(r.shares)],
    ['Facebook', (r) => withAds(r.facebook, r.facebook_ads)],
    ['Instagram', (r) => withAds(r.instagram, r.instagram_ads)],
    ['Reminders', (r) => n(r.notifications)],
    ['Direct', (r) => n(r.direct)],
  ];
  const links = ['https://chalakheluya.com/?s=fbad', 'https://chalakheluya.com/?s=igad'];

  return (
    <div className="mt-8">
      <h3 className="text-xl font-bold">Where players came from</h3>
      <p className="text-sm text-ink/60 mb-2">
        People per day, by how they reached the site. Facebook and Instagram are recognised even without a tag; ads are counted separately when
        the ad uses these links:
      </p>
      <div className="flex flex-wrap gap-2 mb-3">
        {links.map((l) => (
          <button key={l} className={`${btnQuiet} !py-1 !text-sm`} onClick={() => copy(l)} title="Copy link">
            {copied === l ? 'Copied ✓' : l.replace('https://', '')} {l.includes('fbad') ? '— Facebook ads' : '— Instagram ads'}
          </button>
        ))}
      </div>
      {err ? (
        <p className="font-bold text-[#8A1C14]">{err}</p>
      ) : !rows ? (
        <p className="animate-pulse">Loading…</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm bg-white rounded-xl border border-line border-separate border-spacing-0 overflow-hidden">
            <thead className="bg-cream">
              <tr>
                <th className="px-3 py-2 font-bold">Day</th>
                {cols.map(([h]) => <th key={h} className="px-3 py-2 font-bold whitespace-nowrap">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr key={r.day} className={r.day === today ? 'bg-orange-soft/60' : ''}>
                  <td className="px-3 py-1.5 border-t border-line whitespace-nowrap font-bold">{short(r.day)}{r.day === today ? ' (so far)' : ''}</td>
                  {cols.map(([h, f]) => <td key={h} className="px-3 py-1.5 border-t border-line tabular-nums whitespace-nowrap">{f(r)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-xs text-ink/50">
            Direct = came without a link (typed the address, home-screen icon, bookmark). Someone who came two ways in a day counts once in each.
          </p>
        </div>
      )}
    </div>
  );
}

export default function AdminStats() {
  const [more, setMore] = useState(false);
  // Bring the summary tables up to the minute first (fast: only today and yesterday are recounted).
  // If the summaries are not set up yet, carry on with whatever the database has.
  const [ready, setReady] = useState(false);
  const [keep, setKeep] = useState<number | null>(null);
  useEffect(() => {
    supabase!.rpc('admin_stats_refresh').then(({ data }) => {
      const v = Array.isArray(data) ? (data[0] as Record<string, unknown>)?.admin_stats_refresh : data;
      if (v && typeof v === 'object' && 'keep_days' in v) setKeep(Number((v as { keep_days: number }).keep_days));
      setReady(true);
    }, () => setReady(true));
  }, []);
  if (!ready) {
    return (
      <div>
        <h1 className="text-3xl">Stats</h1>
        <p className="mt-4 animate-pulse">Updating today’s numbers…</p>
      </div>
    );
  }
  return (
    <div>
      <h1 className="text-3xl">Stats</h1>
      {keep !== null && (
        <p className="mt-1 text-sm text-ink/60">
          Daily totals, returning players and puzzle totals are kept for every day. Visit-by-visit detail (time of day, sources, community and shop visits) is kept for the last {keep} days — see Settings → Storage.
        </p>
      )}
      <div className="mt-4">
        <SimpleStats />
      </div>
      <div className="mt-8 border-t-2 border-line pt-4">
        <button className={btnQuiet} onClick={() => setMore((v) => !v)}>
          {more ? 'Hide detailed stats' : 'Show detailed stats (puzzles, retention, community, shop)'}
        </button>
        {more && (
          <div className="mt-6">
            <DetailedStats />
          </div>
        )}
      </div>
    </div>
  );
}
