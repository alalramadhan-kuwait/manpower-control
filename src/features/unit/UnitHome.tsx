// The Unit home page (owner, 29 Nov 2026): six cards, each one tap to its page, only what tells the situation in a
// few seconds. Approved design: Unit log (two identical train tiles + product dots), Preventive maintenance, Unit
// status, Live tracker, Next shutdown, Actions.
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { emailDelay, emailState } from '@/core/logbook/staff';
import { staleSince } from '@/core/unit/stale';
import { freshness } from '@/core/unit/fresh';
import { FreshNote } from './FreshNote';
import { fetchUnitHome, type UnitHome as Home } from '@/data/unitHome';
import { ErrorBox, cx } from '@/ui/components';
import { localToday, shortDate } from '@/ui/leave';

const to = (section: string) => `/shutdowns?section=${section}`;
const SPEC = { on: 'bg-green-500', warn: 'bg-amber-400', off: 'bg-red-600', none: 'bg-slate-300' } as const;
const SPEC_WORD = { on: 'on spec', warn: 'warning', off: 'off spec', none: 'not judged' } as const;

export default function UnitHome() {
  const today = localToday();
  const [d, setD] = useState<Home | null>(null);
  const [err, setErr] = useState<unknown>(null);
  useEffect(() => { fetchUnitHome(today).then(setD).catch(setErr); }, [today]);
  if (err) return <ErrorBox error={err} />;
  return (
    <div className="space-y-2.5 lg:max-w-3xl">
      <h1 className="text-xl font-semibold text-brand-800">Unit</h1>
      <StaleLine last={d?.lastReceived ?? null} />
      <LogCard d={d} />
      <Card to={to('maintenance')} edge="border-l-slate-300" title="Preventive maintenance" sub={d ? (d.followUps ? `${d.followUps} follow-up${d.followUps === 1 ? '' : 's'} open` : 'no follow-ups open') : null}>
        <p className="text-[13px] text-slate-500">PM list not loaded yet: due this month, overdue and handed over will show here.</p>
      </Card>
      <Card to={to('modes')} edge={d?.units.some((u) => u.down) ? 'border-l-red-500' : 'border-l-green-500'} title="Unit status" sub={d ? (d.units.some((u) => u.down) ? 'section down' : 'all running') : null}>
        <div className="grid grid-cols-3 gap-1.5">
          {(d?.units ?? [null, null, null]).map((u, i) => (
            <Tile key={u?.code ?? i} label={u?.label.replace(' Section', '') ?? '…'} value={u ? (u.down ? 'Down' : 'Running') : '…'} tone={u ? (u.down ? 'red' : 'green') : 'grey'} />
          ))}
        </div>
      </Card>
      <Card to={to('progress')} edge={d?.live.active ? 'border-l-brand-800' : 'border-l-slate-300'} title="Live tracker" sub={d?.live.active ? d.live.title : null}>
        {d && (d.live.active ? <p className="text-[14px] font-semibold text-brand-800">{d.live.line}</p> : <p className="text-[14px] text-slate-500">No active shutdown</p>)}
      </Card>
      <Card to={to('plans')} edge="border-l-brand-800" title={d?.next?.running ? 'Shutdown running' : 'Next shutdown'} sub={d?.next ? `${d.next.title} · ${d.next.unit ?? ''}` : null}>
        {d && (d.next ? (
          <div className="flex flex-wrap items-baseline gap-x-2">
            <b className="text-[22px] font-extrabold leading-tight text-brand-800">{d.next.running ? `Day ${d.next.days}` : `${d.next.days} day${d.next.days === 1 ? '' : 's'}`}</b>
            <span className="text-[13px] text-slate-500">{d.next.running ? `${shortDate(d.next.start)} – ${shortDate(d.next.end)}` : `${shortDate(d.next.start)} ${d.next.start.slice(0, 4)}`}</span>
            <span className={cx('rounded-md px-1.5 py-0.5 text-[11.5px] font-extrabold', d.next.tentative ? 'bg-amber-100 text-amber-900' : 'bg-green-100 text-green-800')}>{d.next.tentative ? 'TENTATIVE' : 'CONFIRMED'}</span>
          </div>
        ) : <p className="text-[14px] text-slate-500">No shutdown planned</p>)}
      </Card>
      <div className={cx('rounded-2xl border border-l-4 border-slate-200 bg-white', d?.actions?.overdue ? 'border-l-red-500' : d?.actions?.today ? 'border-l-amber-400' : 'border-l-slate-300')}>
        <Link to={to('actions')} className="block px-3 pt-2.5 active:bg-slate-50">
          <div className="mb-1.5 flex items-baseline gap-2"><span className="flex-1 text-[16px] font-bold text-brand-800">Actions</span><span className="text-lg font-bold text-brand-800">›</span></div>
          <div className="grid grid-cols-3 gap-1.5">
            <Tile label="Overdue" value={d?.actions ? d.actions.overdue : '…'} tone={d?.actions?.overdue ? 'red' : 'grey'} />
            <Tile label="Due today" value={d?.actions ? d.actions.today : '…'} tone="grey" />
            <Tile label="Waiting" value={d?.actions ? d.actions.waiting : '…'} tone="grey" />
          </div>
        </Link>
        <Link to={`${to('actions')}&add=1`} className="m-3 mt-2 flex min-h-11 items-center justify-center rounded-xl bg-brand-800 text-[15px] font-bold text-white">+ Add action</Link>
      </div>
    </div>
  );
}

function Card({ to: href, edge, title, sub, children }: { to: string | null; edge: string; title: string; sub: ReactNode; children?: ReactNode }) {
  const cls = cx('block rounded-2xl border border-l-4 border-slate-200 bg-white px-3 py-2.5', href && 'active:bg-slate-50', edge);
  const body = (<>
      <div className="mb-1.5 flex items-baseline gap-2">
        <span className="text-[16px] font-bold text-brand-800">{title}</span>
        <span className="min-w-0 flex-1 truncate text-[12.5px] text-slate-500">{sub}</span>
        {href && <span className="text-lg font-bold text-brand-800">›</span>}
      </div>
      {children}
    </>);
  return href ? <Link to={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

function Tile({ label, value, tone, small }: { label: string; value: ReactNode; tone: 'red' | 'green' | 'grey'; small?: ReactNode }) {
  return (
    <div className={cx('min-w-0 rounded-xl px-2 py-1.5', tone === 'red' ? 'bg-red-50' : tone === 'green' ? 'bg-green-50' : 'bg-slate-50')}>
      <div className="truncate text-[11.5px] font-semibold text-slate-500">{label}</div>
      <div className={cx('whitespace-nowrap text-[17px] font-extrabold leading-tight', tone === 'red' ? 'text-red-700' : tone === 'green' ? 'text-green-700' : 'text-slate-700')}>{value}</div>
      {small && <div className="truncate text-[11.5px] text-slate-500">{small}</div>}
    </div>
  );
}

function LogCard({ d }: { d: Home | null }) {
  const l = d?.log;
  const st = l ? emailState(emailDelay(l.log)) : null;
  const red = !!l && l.trains.some((t) => t.count > 0);
  return (
    <Card to={to('log')} edge={!l ? 'border-l-slate-300' : red ? 'border-l-red-500' : 'border-l-green-500'} title="Unit log"
      sub={l ? `${new Date(`${l.log.date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })} · ${l.log.shift ?? ''} · ${l.log.crew ?? '?'} crew` : d ? 'no log yet' : null}>
      {l && <>
        {(() => { const f = freshness(l.log, Date.now()); return f ? <FreshNote f={f} className="mb-1.5" /> : null; })()}
        <p className="mb-1.5 text-[12.5px] text-slate-500">
          {l.log.emailedAt && <span className={cx('font-semibold', st === 'very_late' ? 'text-red-700' : st === 'late' ? 'text-amber-700' : 'text-green-700')}>e-mailed {l.log.emailedAt.slice(11, 16)}</span>}
          {l.controller && <> · Controller {l.controller}</>}
        </p>
        {l.trains.length > 0 && <div className="grid grid-cols-2 gap-1.5">
          {l.trains.map((t) => (
            <Tile key={t.train} label={t.train} tone={t.count ? 'red' : 'green'} value={t.count ? `${t.count} to check` : '✓ all in range'}
              small={`Feed ${t.feed ?? '—'} · WABT ${t.wabt && Number.isFinite(Number(t.wabt)) ? Math.round(Number(t.wabt)) : t.wabt ?? '—'}°F`} />
          ))}
        </div>}
        {l.products.length > 0 && <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-slate-700">
          {l.products.map((p) => (
            <span key={p.name} className="inline-flex items-center gap-1" title={SPEC_WORD[p.state]}>
              <span className={cx('h-2.5 w-2.5 rounded-full', SPEC[p.state], p.late && 'ring-2 ring-violet-500 ring-offset-1')} />{p.name.replace(' (LSAR)', '')}
              {p.state !== 'on' && p.state !== 'none' && <b className={p.state === 'off' ? 'text-red-700' : 'text-amber-700'}>{SPEC_WORD[p.state]}</b>}
              {p.late && <span className="font-semibold text-violet-700">sample overdue</span>}
            </span>
          ))}
        </div>}
      </>}
    </Card>
  );
}

/** Red line when nothing has come from the Mac's export for 9 hours (owner, 11 Dec 2026). */
export function StaleLine({ last }: { last: string | null }) {
  const s = staleSince(last);
  if (!s) return null;
  return (
    <p role="alert" className="rounded-xl bg-red-600 px-3 py-2 text-[14px] font-semibold text-white">
      No log received since {s.since} ({s.hours} h). Check that the Mac is on and Outlook is open.
    </p>
  );
}
