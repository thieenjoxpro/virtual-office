import { statusLabel, type SessionStatus } from '@vo/shared';
import { STATUS_VISUALS, visualKey } from '../lib/statusVisuals';

export function StatusBadge({
  status,
  unitCode,
}: {
  status: SessionStatus | null | undefined;
  unitCode?: string;
}) {
  const v = STATUS_VISUALS[visualKey(status)];
  const text = status ? statusLabel(status, unitCode) : 'OFFLINE';
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold"
      style={{ backgroundColor: `${v.color}26`, color: v.color, border: `1px solid ${v.color}66` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: v.color }} />
      {text}
    </span>
  );
}
