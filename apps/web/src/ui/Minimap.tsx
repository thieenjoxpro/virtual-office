import { TILE_SIZE } from '@vo/shared';
import { useOfficeStore } from '../store/officeStore';
import { STATUS_VISUALS } from '../lib/statusVisuals';

/** Fits the (variable size) floor plan in at most ~220×140 px. */
const MAX_W = 220;
const MAX_H = 140;

export function Minimap() {
  const units = useOfficeStore((s) => s.units);
  const members = useOfficeStore((s) => s.members);
  const player = useOfficeStore((s) => s.player);
  const unitFilter = useOfficeStore((s) => s.unitFilter);
  const { mapW, mapH, lobby } = useOfficeStore((s) => s.layout);
  const scale = Math.min(MAX_W / mapW, MAX_H / mapH, 6);

  return (
    <div
      className="absolute bottom-2 left-2 z-10 rounded-lg border border-slate-700 bg-slate-900/85 p-1.5"
      aria-hidden
    >
      <svg width={mapW * scale} height={mapH * scale} viewBox={`0 0 ${mapW} ${mapH}`} className="block">
        <rect x={0} y={0} width={mapW} height={mapH} fill="#3a2f27" />
        <rect x={lobby.x} y={lobby.y} width={lobby.w} height={lobby.h} fill="#3a3f4c" />
        {Object.values(units).map((u) => (
          <rect
            key={u.id}
            x={u.zoneX}
            y={u.zoneY}
            width={u.zoneW}
            height={u.zoneH}
            fill={u.color}
            fillOpacity={unitFilter === null || unitFilter === u.id ? 0.4 : 0.1}
            stroke={u.color}
            strokeWidth={unitFilter === u.id ? 0.4 : 0.15}
          />
        ))}
        {Object.values(members).map((m) => {
          const s = m.activeSession?.status;
          return (
            <circle
              key={m.id}
              cx={m.deskX + 1}
              cy={m.deskY + 1.5}
              r={0.7}
              fill={s && s !== 'DONE' ? STATUS_VISUALS[s].color : '#475569'}
              fillOpacity={s && s !== 'DONE' ? 1 : 0.6}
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
