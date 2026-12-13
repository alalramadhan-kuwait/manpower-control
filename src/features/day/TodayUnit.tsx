// The Today page's unit part (owner, 13 Dec 2026, from the interview): a verdict line, the latest log's key figures
// for both trains, open overrides, the products (flow + four results) and the log's important remarks. Every part
// opens its page in the Unit log.
import { Link } from 'react-router-dom';
import type { St } from '@/core/logbook/board';
import type { TodayUnit } from '@/data/todayUnit';
import type { ProductRow } from '@/core/unit/today';
import { cx } from '@/ui/components';
import { freshness } from '@/core/unit/fresh';
import { FreshNote } from '@/features/unit/FreshNote';

const LOG = '/shutdowns?section=log';
const VAL: Record<St, string> = { bad: 'text-red-700', off: 'text-amber-800', chk: 'text-slate-600', grey: 'text-slate-400', ok: 'text-slate-900' };
const MARK: Partial<Record<St, string>> = { bad: '● ', off: '▲ ', chk: '⚑ ' };
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });

/** One line: overrides, figures off, overdue tests, crews. Each part jumps to where it is. */
export function VerdictLine({ u, crews }: { u: TodayUnit | null; crews: 'safe' | 'short' | 'pending' | null }) {
  const sep = <span className="text-slate-300">·</span>;
  return (
    <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-white px-3 py-2 text-[14px] font-extrabold ring-1 ring-slate-200">
      {u && (u.verdict.overrides > 0 ? <Link to={LOG} className="text-red-700">● {u.verdict.overrides} override{u.verdict.overrides === 1 ? '' : 's'}</Link> : null)}
      {u && u.verdict.overrides > 0 && sep}
      {u && <Link to={`${LOG}&tab=overview&show=off`} className={u.verdict.off ? 'text-amber-800' : 'text-green-700'}>{u.verdict.off ? `▲ ${u.verdict.off} off` : '✓ unit in range'}</Link>}
      {u && u.verdict.late > 0 && <>{sep}<Link to={`${LOG}&tab=lab`} className="text-violet-700">⏱ {u.verdict.late}</Link></>}
      {u && crews && sep}
      {crews && <a href="#shifts" className={crews === 'safe' ? 'text-green-700' : crews === 'short' ? 'text-red-700' : 'text-amber-800'}>Crews {crews === 'safe' ? '✓ safe' : crews === 'short' ? '✕ short' : '· to confirm'}</a>}
    </div>
  );
}

export function UnitCard({ u }: { u: TodayUnit }) {
  const l = u.log;
  const f = freshness(l, Date.now());
  return (
    <section className={cx('mb-2 rounded-2xl bg-white px-3 py-2.5', f ? cx('border-2 border-dashed', f.late ? 'border-red-500' : 'border-amber-500') : 'ring-1 ring-slate-200')}>
      <Link to={LOG} className="flex items-baseline gap-2">
        <span className="text-[17px] font-bold text-brand-800">Unit</span>
        {f ? <span className={cx('min-w-0 flex-1 truncate text-[12.5px] font-bold', f.late ? 'text-red-700' : 'text-amber-800')}>{day(l.date)} {l.shift ?? ''} · not the latest shift</span>
          : <span className="min-w-0 flex-1 truncate text-[12.5px] text-slate-500">Latest log · {day(l.date)} {l.shift ?? ''} · {l.crew ?? '?'}{l.emailedAt ? ` · e-mailed ${l.emailedAt.slice(11, 16)}` : ''}</span>}
        <span className="text-lg font-bold text-brand-800">›</span>
      </Link>
      {f && <FreshNote f={f} className="mt-1.5" />}
      <div className={cx(f && 'opacity-55')}>
      <div className="mt-1 flex text-[11.5px] font-extrabold text-slate-500"><span className="flex-1" /><span className="w-[74px] text-right">TR-1</span><span className="w-[74px] text-right">TR-2</span><span className="w-10" /></div>
      {u.grid.map((r) => (
        <div key={r.key} className="flex min-h-[30px] items-center border-t border-slate-100 text-[14px]">
          <span className="flex-1 text-slate-600">{r.label}</span>
          {(['TR-1', 'TR-2'] as const).map((t) => { const c = r.cells[t]; return (
            <Link key={t} to={`${LOG}&train=${t}`} className={cx('w-[74px] whitespace-nowrap text-right font-bold tabular-nums', VAL[c.st])}>
              {c.value === null ? '—' : <>{MARK[c.st] ?? ''}{c.value}{c.note && <span className="ms-1 text-[11px] font-semibold text-slate-500">{c.note}</span>}</>}
            </Link>); })}
          <span className="w-10 ps-1.5 text-[11.5px] text-slate-500">{r.unit}</span>
        </div>
      ))}
      </div>
      {u.overrides.map((o) => (
        <Link key={o.id} to={LOG} className="mt-1.5 block rounded-lg bg-red-50 px-2.5 py-1.5 text-[13.5px] font-bold text-red-700">● Override · {o.train} {o.item}</Link>
      ))}
    </section>
  );
}

const TILE: Record<string, string> = { off: 'bg-amber-50 text-amber-800', breach: 'bg-red-50 text-red-700', critical: 'bg-red-50 text-red-800', normal: 'bg-green-50 text-green-700' };
export function ProductsCard({ rows }: { rows: ProductRow[] }) {
  if (!rows.length) return null;
  return (
    <section className="mb-2 rounded-2xl bg-white px-3 py-2.5 ring-1 ring-slate-200">
      <Link to={LOG} className="flex items-baseline gap-2"><span className="text-[17px] font-bold text-brand-800">Products</span><span className="flex-1 text-[12.5px] text-slate-500">flow · latest sample</span><span className="text-lg font-bold text-brand-800">›</span></Link>
      {rows.map((p) => { const worst = p.results.some((v) => v.state === 'breach' || v.state === 'critical') ? 'bg-red-600' : p.results.some((v) => v.state === 'off') ? 'bg-amber-400' : p.results.some((v) => v.state === 'normal') ? 'bg-green-500' : 'bg-slate-300';
        const [main, ...more] = p.flows; return (
        <div key={p.name} className="mt-2">
          <Link to={LOG} className="flex flex-wrap items-baseline gap-x-1.5">
            <span className={cx('h-2.5 w-2.5 self-center rounded-full', worst)} />
            <b className="text-[15px]">{p.name}</b>
            {main && <b className="text-[13px] text-brand-800">{main.value} {main.unit ?? ''}{main.route ? ` → ${main.route}` : ''}</b>}
            <span className="flex-1 text-[12px] text-slate-500">{p.when ? `· ${p.when}` : '· no sample yet'}</span>
            {p.lateTests.length > 0 && <span className="text-[12px] font-bold text-violet-700">⏱ {p.lateTests.join(', ')}</span>}
          </Link>
          {more.map((f) => <div key={f.product} className="ms-4 text-[12px] text-slate-500">{f.product} {f.value} {f.unit ?? ''}{f.route ? ` → ${f.route}` : ''}</div>)}
          {p.results.length > 0 && <div className="mt-1 grid grid-cols-4 gap-1">
            {p.results.map((v) => (
              <Link key={v.component} to={`${LOG}&tab=lab`} className={cx('min-w-0 rounded-lg px-1.5 py-1', v.state ? TILE[v.state] ?? 'bg-slate-50' : 'bg-slate-50 text-slate-900', v.late && 'ring-1 ring-dashed ring-violet-500')}>
                <span className="block truncate text-[11.5px] font-bold text-slate-500">{v.label === 'Conradson' ? 'CCR' : v.label}</span>
                <span className="block whitespace-nowrap text-[14.5px] font-bold leading-tight">{v.state === 'off' ? '▲ ' : v.state === 'breach' || v.state === 'critical' ? '● ' : ''}{v.value}{v.unit ? <span className="text-[10.5px] font-semibold"> {v.unit.replace('%mass', '%').replace('%vol', '%')}</span> : null}</span>
                {v.limit && v.limit.normalLo !== null && v.limit.normalHi !== null ? <span className="block text-[11px] text-slate-500">{v.limit.normalLo}–{v.limit.normalHi}</span>
                  : v.limit?.normalHi != null ? <span className="block text-[11px] text-slate-500">≤ {v.limit.normalHi}</span> : v.limit?.normalLo != null ? <span className="block text-[11px] text-slate-500">≥ {v.limit.normalLo}</span> : null}
              </Link>))}
          </div>}
        </div>); })}
    </section>
  );
}

export function RemarksCard({ u }: { u: TodayUnit }) {
  if (!u.remarks.length && !u.moreRemarks) return null;
  return (
    <section className="mb-2 rounded-2xl bg-white px-3 py-2.5 ring-1 ring-slate-200">
      <Link to={LOG} className="flex items-baseline gap-2"><span className="text-[17px] font-bold text-brand-800">From the log</span><span className="flex-1 text-[12.5px] text-slate-500">important remarks</span><span className="text-lg font-bold text-brand-800">›</span></Link>
      {u.remarks.map((r) => <Link key={r.key} to={LOG} className="mt-1 block border-t border-slate-100 pt-1 text-[14px]"><b className="text-red-700">●</b> {r.train === 'Common' ? '' : `${r.train} · `}{r.text}</Link>)}
      {u.moreRemarks > 0 && <Link to={LOG} className="mt-1 block text-[13px] font-bold text-brand-700">+{u.moreRemarks} more in the handover ›</Link>}
    </section>
  );
}
