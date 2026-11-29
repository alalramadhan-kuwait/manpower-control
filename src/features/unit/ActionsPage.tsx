// Action Tracker (owner, 29 Nov 2026): daily follow-ups that would otherwise be forgotten. Quick add takes one line
// and an optional reminder chip; everything else is optional and can be filled later. Private to the person.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BUCKET_LABEL, PRESET_LABEL, STATUS_LABEL, filterActions, grouped, homeCounts, isOverdue, isToday, kwDate, presetDate, remindOn, suggestions,
  type Action, type ActionFilter, type ActionNote, type ActionStatus, type Preset } from '@/core/unit/actions';
import { addAction, addNote, fetchActions, fetchNotes, searchEquipment, updateAction, type ActionFields, type EquipmentHit } from '@/data/actions';
import { BottomSheet, ErrorBox, Spinner, cx } from '@/ui/components';
import { localToday, shortDate } from '@/ui/leave';

const inp = 'min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-[16px]';
const lbl = 'mb-1 block text-[12px] font-semibold text-slate-500';
const when = (iso: string) => { const d = new Date(Date.parse(iso) + 3 * 3600_000).toISOString(); return `${shortDate(d.slice(0, 10))} ${d.slice(11, 16)}`; };

export default function ActionsPage() {
  const today = localToday();
  const [params, setParams] = useSearchParams();
  const [list, setList] = useState<Action[] | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const [show, setShow] = useState<'open' | 'overdue' | 'today' | 'waiting' | 'done'>('open');
  const [f, setF] = useState<ActionFilter>({ q: '', person: null, department: null, equipment: null, status: null });
  const load = useCallback(() => fetchActions().then((x) => { setList(x); setErr(null); }).catch(setErr), []);
  useEffect(() => { void load(); }, [load]);
  const adding = params.get('add') === '1';
  const openId = params.get('open');
  const setParam = (k: string, v: string | null) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true });
  const counts = useMemo(() => homeCounts(list ?? [], today), [list, today]);
  if (err) return <ErrorBox error={err} />;
  if (!list) return <Spinner />;
  const opened = list.find((a) => a.id === openId) ?? null;
  const base = filterActions(list, f);
  const shown = show === 'done' ? base.filter((a) => a.status === 'done') : show === 'overdue' ? base.filter((a) => isOverdue(a, today))
    : show === 'today' ? base.filter((a) => isToday(a, today)) : show === 'waiting' ? base.filter((a) => a.status === 'waiting') : base.filter((a) => a.status !== 'done');
  const people = suggestions(list, 'person'), depts = suggestions(list, 'department');
  const eqs = [...new Set(list.map((a) => a.equipmentTag).filter((x): x is string => !!x))].sort();
  const chip = (k: typeof show, label: string, n?: number, tone?: string) => (
    <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}
      className={cx('min-h-10 whitespace-nowrap rounded-full border-[1.5px] px-3 text-[13.5px] font-bold', show === k ? 'border-brand-800 bg-brand-800 text-white' : 'border-slate-200 bg-white', show !== k && tone)}>
      {label}{n !== undefined ? ` ${n}` : ''}</button>);
  return (
    <div className="space-y-2.5 lg:max-w-3xl">
      <div className="flex items-center gap-2">
        <h1 className="flex-1 text-xl font-semibold text-brand-800">Actions</h1>
        <button type="button" onClick={() => setParam('add', '1')} className="min-h-11 rounded-xl bg-brand-800 px-4 text-[15px] font-bold text-white">+ Add</button>
      </div>
      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
        {chip('open', 'Open', list.filter((a) => a.status !== 'done').length)}
        {chip('overdue', 'Overdue', counts.overdue, counts.overdue ? 'text-red-700' : 'text-slate-600')}
        {chip('today', 'Today', counts.today, counts.today ? 'text-amber-800' : 'text-slate-600')}
        {chip('waiting', 'Waiting', counts.waiting, 'text-slate-700')}
        {chip('done', 'Completed', undefined, 'text-slate-600')}
      </div>
      <input type="search" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Search text, person, equipment, reference" className={inp} />
      {(people.length > 0 || depts.length > 0 || eqs.length > 0) && <div className="grid grid-cols-3 gap-1.5">
        {([['person', 'Person', people], ['department', 'Department', depts], ['equipment', 'Equipment', eqs]] as const).map(([k, l, vals]) => (
          <select key={k} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value || null })} aria-label={l}
            className={cx('min-h-10 rounded-xl border bg-white px-2 text-[13.5px]', f[k] ? 'border-brand-800 font-bold text-brand-800' : 'border-slate-300 text-slate-600')}>
            <option value="">{l}: all</option>{vals.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>))}
      </div>}
      {shown.length === 0 ? <p className="rounded-2xl bg-white p-4 text-[14px] text-slate-500 ring-1 ring-slate-200">{list.length ? 'Nothing here.' : 'No actions yet. + Add takes one line.'}</p>
        : grouped(shown, today).map((g) => (
          <div key={g.bucket} className="rounded-2xl bg-white px-3 py-1 ring-1 ring-slate-200">
            <div className={cx('pt-1.5 text-[12px] font-extrabold uppercase tracking-wide', g.bucket === 'overdue' ? 'text-red-700' : g.bucket === 'today' ? 'text-amber-800' : 'text-slate-500')}>{BUCKET_LABEL[g.bucket]} · {g.items.length}</div>
            {g.items.map((a) => <Row key={a.id} a={a} today={today} onOpen={() => setParam('open', a.id)} />)}
          </div>))}
      {adding && <AddSheet today={today} people={people} depts={depts} onClose={() => setParam('add', null)} onSaved={(a) => { setList([a, ...list]); setParam('add', null); }} />}
      {opened && <ActionSheet a={opened} today={today} people={people} depts={depts} onClose={() => setParam('open', null)}
        onChanged={(a) => setList(list.map((x) => (x.id === a.id ? a : x)))} />}
    </div>
  );
}

function Row({ a, today, onOpen }: { a: Action; today: string; onOpen: () => void }) {
  const late = isOverdue(a, today);
  const sub = [a.person, a.department, a.equipmentTag, a.ref, a.dueOn ? `due ${shortDate(a.dueOn)}` : null].filter(Boolean).join(' · ');
  const tag = a.status === 'done' ? ['Done', 'bg-green-100 text-green-800'] : late ? [`${Math.round((Date.parse(today) - Date.parse(a.dueOn!)) / 864e5)} d late`, 'bg-red-100 text-red-800']
    : a.status === 'waiting' ? ['Waiting', 'bg-indigo-100 text-indigo-800'] : isToday(a, today) ? ['Today', 'bg-amber-100 text-amber-900']
    : a.remindAt ? [`⏰ ${shortDate(kwDate(a.remindAt))}`, 'bg-slate-100 text-slate-600'] : a.status === 'in_progress' ? ['In progress', 'bg-sky-100 text-sky-800'] : null;
  return (
    <button type="button" onClick={onOpen} className="flex min-h-12 w-full items-center gap-2 border-t border-slate-100 py-2 text-left first:border-t-0">
      <span className="min-w-0 flex-1"><span className={cx('block text-[15px] leading-snug', a.status === 'done' ? 'text-slate-500 line-through' : 'font-semibold text-slate-900')}>{a.body}</span>
        {sub && <span className="block truncate text-[12.5px] text-slate-500">{sub}</span>}</span>
      {tag && <span className={cx('shrink-0 rounded-md px-1.5 py-0.5 text-[11.5px] font-extrabold', tag[1])}>{tag[0]}</span>}
    </button>
  );
}

/** Reminder chips: Tomorrow, Next week, Next month, a date, or none. */
function Remind({ value, onChange, today }: { value: string | null; onChange: (iso: string | null) => void; today: string }) {
  const d = value ? kwDate(value) : '';
  const pill = (on: boolean) => cx('min-h-10 rounded-full border-[1.5px] px-3 text-[13.5px] font-bold', on ? 'border-brand-800 bg-brand-800 text-white' : 'border-slate-200 bg-white text-slate-700');
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {(Object.keys(PRESET_LABEL) as Preset[]).map((p) => { const pd = presetDate(p, today); return <button key={p} type="button" className={pill(d === pd)} onClick={() => onChange(d === pd ? null : remindOn(pd))}>{PRESET_LABEL[p]}</button>; })}
      <input type="date" aria-label="Reminder date" value={d} onChange={(e) => onChange(e.target.value ? remindOn(e.target.value) : null)} className="min-h-10 rounded-full border-[1.5px] border-slate-200 bg-white px-3 text-[14px]" />
    </div>
  );
}

function EquipmentPick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [hits, setHits] = useState<EquipmentHit[]>([]);
  const t = useRef<number>();
  const type = (v: string) => { onChange(v); window.clearTimeout(t.current); t.current = window.setTimeout(() => { void searchEquipment(v).then(setHits); }, 250); };
  return (
    <div>
      <input value={value} onChange={(e) => type(e.target.value)} placeholder="Tag or name, e.g. E-211" className={inp} />
      {hits.length > 0 && <div className="mt-1 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white">
        {hits.map((h) => <button key={h.tag} type="button" onClick={() => { onChange(h.tag); setHits([]); }} className="block min-h-11 w-full border-t border-slate-100 px-3 py-1.5 text-left text-[14px] first:border-t-0">
          <b>{h.tag}</b> <span className="text-slate-500">{h.name}</span></button>)}
      </div>}
    </div>
  );
}

function MoreFields({ v, set, people, depts }: { v: ActionFields; set: (f: ActionFields) => void; people: string[]; depts: string[] }) {
  return (
    <div className="space-y-2.5">
      <label className="block"><span className={lbl}>Responsible person</span><input list="act-people" value={v.person ?? ''} onChange={(e) => set({ ...v, person: e.target.value })} className={inp} /></label>
      <label className="block"><span className={lbl}>Department</span><input list="act-depts" value={v.department ?? ''} onChange={(e) => set({ ...v, department: e.target.value })} className={inp} /></label>
      <datalist id="act-people">{people.map((p) => <option key={p} value={p} />)}</datalist>
      <datalist id="act-depts">{depts.map((p) => <option key={p} value={p} />)}</datalist>
      <div><span className={lbl}>Equipment</span><EquipmentPick value={v.equipmentTag ?? ''} onChange={(x) => set({ ...v, equipmentTag: x })} /></div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block"><span className={lbl}>Reference / memo</span><input value={v.ref ?? ''} onChange={(e) => set({ ...v, ref: e.target.value })} className={inp} /></label>
        <label className="block"><span className={lbl}>Due date</span><input type="date" value={v.dueOn ?? ''} onChange={(e) => set({ ...v, dueOn: e.target.value || null })} className={inp} /></label>
      </div>
      <label className="block"><span className={lbl}>Comments</span><textarea rows={2} value={v.comment ?? ''} onChange={(e) => set({ ...v, comment: e.target.value })} className={cx(inp, 'py-2')} /></label>
    </div>
  );
}

function AddSheet({ today, people, depts, onClose, onSaved }: { today: string; people: string[]; depts: string[]; onClose: () => void; onSaved: (a: Action) => void }) {
  const [v, setV] = useState<ActionFields>({ body: '', remindAt: null });
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<unknown>(null);
  const save = async () => { setBusy(true); setErr(null); try { onSaved(await addAction(v)); } catch (e) { setErr(e); setBusy(false); } };
  return (
    <BottomSheet open onClose={onClose} title="New action">
      <form className="space-y-3 pb-2" onSubmit={(e) => { e.preventDefault(); if ((v.body ?? '').trim().length >= 2) void save(); }}>
        {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
        <textarea autoFocus rows={2} value={v.body ?? ''} onChange={(e) => setV({ ...v, body: e.target.value })} placeholder="What needs to happen?" className={cx(inp, 'py-2')} />
        <div><span className={lbl}>Remind me</span><Remind value={v.remindAt ?? null} onChange={(x) => setV({ ...v, remindAt: x })} today={today} /></div>
        {more ? <MoreFields v={v} set={setV} people={people} depts={depts} />
          : <button type="button" onClick={() => setMore(true)} className="min-h-10 text-[14px] font-semibold text-brand-700">More: person, department, equipment, reference, due date ▾</button>}
        {err ? <ErrorBox error={err} /> : null}
        <button type="submit" disabled={busy || (v.body ?? '').trim().length < 2} className="min-h-12 w-full rounded-xl bg-brand-800 text-[16px] font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : 'Save'}</button>
      </form>
    </BottomSheet>
  );
}

function ActionSheet({ a, today, people, depts, onClose, onChanged }: { a: Action; today: string; people: string[]; depts: string[]; onClose: () => void; onChanged: (a: Action) => void }) {
  const [v, setV] = useState<ActionFields>({ body: a.body, person: a.person, department: a.department, equipmentTag: a.equipmentTag, ref: a.ref, dueOn: a.dueOn, comment: a.comment });
  const [notes, setNotes] = useState<ActionNote[] | null>(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState<unknown>(null); const [busy, setBusy] = useState(false);
  const reload = useCallback(() => fetchNotes(a.id).then(setNotes).catch(setErr), [a.id]);
  useEffect(() => { void reload(); }, [reload, a.updatedAt]);
  const patch = async (f: ActionFields) => { setBusy(true); setErr(null); try { onChanged(await updateAction(a.id, f)); } catch (e) { setErr(e); } setBusy(false); };
  const dirty = (['body', 'person', 'department', 'equipmentTag', 'ref', 'dueOn', 'comment'] as const).some((k) => (v[k] ?? '') !== (a[k] ?? ''));
  const status = (s: ActionStatus) => cx('min-h-11 rounded-xl border-[1.5px] px-2 text-[13.5px] font-bold', a.status === s ? 'border-brand-800 bg-brand-800 text-white' : 'border-slate-200 bg-white text-slate-700');
  return (
    <BottomSheet open onClose={onClose} title={a.status === 'done' ? 'Completed action' : 'Action'}>
      <div className="space-y-3 pb-2">
        <textarea rows={2} value={v.body ?? ''} onChange={(e) => setV({ ...v, body: e.target.value })} className={cx(inp, 'py-2 font-semibold')} />
        <div className="grid grid-cols-2 gap-1.5">
          {(['open', 'in_progress', 'waiting', 'done'] as ActionStatus[]).map((s) => <button key={s} type="button" disabled={busy} className={status(s)} onClick={() => a.status !== s && void patch({ status: s })}>{s === 'done' && a.status !== 'done' ? '✓ Complete' : STATUS_LABEL[s]}</button>)}
        </div>
        {a.status === 'done' && <button type="button" disabled={busy} onClick={() => void patch({ status: 'open' })} className="min-h-10 text-[14px] font-semibold text-brand-700">Reopen</button>}
        <div><span className={lbl}>Reminder{a.remindAt ? ` · ${when(a.remindAt)}` : ''} (the due date stays as it is)</span>
          <Remind value={a.remindAt} onChange={(x) => void patch({ remindAt: x })} today={today} /></div>
        <div className="rounded-xl bg-slate-50 p-2.5">
          <div className="flex gap-1.5">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Follow-up note" className={cx(inp, 'min-h-10')} />
            <button type="button" disabled={!note.trim() || busy} onClick={async () => { setBusy(true); try { await addNote(a.id, note); setNote(''); await reload(); } catch (e) { setErr(e); } setBusy(false); }}
              className="min-h-10 shrink-0 rounded-xl bg-brand-800 px-3 text-[14px] font-bold text-white disabled:opacity-50">Add</button>
          </div>
          <ul className="mt-2 space-y-1.5">
            {(notes ?? []).map((n) => (
              <li key={n.id} className="flex gap-2 text-[13.5px]"><span className="w-[92px] shrink-0 text-[12px] text-slate-500">{when(n.createdAt)}</span>
                <span className={n.kind === 'note' ? 'text-slate-900' : 'text-slate-500'}>{n.body}</span></li>))}
          </ul>
        </div>
        <MoreFields v={v} set={setV} people={people} depts={depts} />
        {dirty && <button type="button" disabled={busy || (v.body ?? '').trim().length < 2} onClick={() => void patch(v)} className="min-h-11 w-full rounded-xl bg-brand-800 text-[15px] font-bold text-white disabled:opacity-50">Save changes</button>}
        {err ? <ErrorBox error={err} /> : null}
      </div>
    </BottomSheet>
  );
}
