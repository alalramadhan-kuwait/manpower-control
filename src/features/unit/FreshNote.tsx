// Says which log is not in yet when the log shown is not the latest shift (owner, 13 Dec 2026).
import type { Freshness } from '@/core/unit/fresh';
import { cx } from '@/ui/components';

const dayName = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });
export function FreshNote({ f, className }: { f: Freshness; className?: string }) {
  const name = `${dayName(f.missing.date)} ${f.missing.shift}`;
  return (
    <div role="status" className={cx('rounded-lg px-2.5 py-1.5 text-[13px] leading-snug', f.late ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900', className)}>
      {f.late ? <><b>⚠ {name} log late</b> · not received by {f.arrives.to} (usually {f.arrives.from}–{f.arrives.to})</>
        : <><b>⏳ {name} log not in yet</b> · usually e-mailed {f.arrives.from}–{f.arrives.to} (most by {f.arrives.median})</>}
      <span className="block">{f.labDue ? `Lab report due ${f.labDue} · ` : ''}next update {f.nextRun}</span>
    </div>
  );
}
