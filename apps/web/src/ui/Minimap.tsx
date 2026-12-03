import { MAP_H, MAP_W, TILE_SIZE } from '@vo/shared';
import { useOfficeStore } from '../store/officeStore';
import { STATUS_VISUALS } from '../lib/statusVisuals';

const SCALE = 5; // px per tile

export function Minimap() {
  const units = useOfficeStore((s) => s.units);
  const members = useOfficeStore((s) => s.members);
  const player = useOfficeStore((s) => s.player);
  const unitFilter = useOfficeStore((s) => s.unitFilter);

  return (
    <div
      className="absolute bottom-2 left-2 z-10 rounded-lg border border-slate-700 bg-slate-900/85 p-1.5"
      aria-hidden
    >
      <svg width={MAP_W * SCALE} height={MAP_H * SCALE} viewBox={`0 0 ${MAP_W} ${MAP_H}`} className="block">
        <rect x={0} y={0} width={MAP_W} height={MAP_H} fill="#1e293b" />
        {Object.values(units).map((u) => (
          <rect
            key={u.id}
            x={u.zoneX}
            y={u.zoneY}
            width={u.zoneW}
            height={u.zoneH}
            fill={u.color}
            fillOpacity={unitFilter === null || unitFilter === u.id ? 0.35 : 0.1}
            stroke={u.color}
            strokeWidth={unitFilter === u.id ? 0.4 : 0.15}
          />
        ))}
        {Object.values(members).map((m) => {
          const s = m.activeSession?.status;
          if (!s || s === 'DONE') return null;
          return (
            <circle
              key={m.id}
              cx={m.deskX + 1}
              cy={m.deskY + 1.5}
              r={0.7}
              fill={STATUS_VISUALS[s].color}
              className={s === 'WAITING_INPUT' ? 'animate-pulse' : undefined}
            />
          );
        })}
        <circle
          cx={player.x / TILE_SIZE}
          cy={player.y / TILE_SIZE}
          r={0.8}
          fill="#fff"
          stroke="#0ea5e9"
          strokeWidth={0.3}
        />
      </svg>
    </div>
  );
}
