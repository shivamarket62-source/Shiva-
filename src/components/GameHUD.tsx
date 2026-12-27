import React, { useEffect, useState } from 'react';
import { Volume2, VolumeX, Pause, RotateCcw } from 'lucide-react';
import {
  GameSnapshot,
  MAX_HP,
  MAX_SHIELD,
  ROUNDS_TO_WIN,
  WEAPON_ORDER,
  WEAPONS,
  WeaponId,
} from '../game/types';

interface GameHUDProps {
  snapshot: GameSnapshot;
  localSlot: 0 | 1 | null;
  muted: boolean;
  rttMs?: number;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onSelectWeapon: (weapon: WeaponId) => void;
}

function TrailingBar({ value, max, color }: { value: number; max: number; color: string }) {
  const [ghost, setGhost] = useState(value);
  useEffect(() => {
    if (value >= ghost) {
      setGhost(value);
      return;
    }
    const timer = window.setTimeout(() => setGhost(value), 240);
    return () => window.clearTimeout(timer);
  }, [value, ghost]);

  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const ghostPct = Math.max(0, Math.min(100, (ghost / max) * 100));

  return (
    <div className="relative h-2.5 w-full rounded-sm bg-[#12100d] overflow-hidden border border-[#f4efe6]/14">
      <div
        className="absolute inset-y-0 left-0 bg-[#f59e0b]/60 transition-all duration-300"
        style={{ width: `${ghostPct}%` }}
      />
      <div
        className="absolute inset-y-0 left-0 transition-all duration-75"
        style={{ width: `${pct}%`, backgroundColor: color }}
      />
    </div>
  );
}

export function GameHUD({
  snapshot,
  localSlot,
  muted,
  rttMs,
  onToggleMute,
  onPause,
  onRestart,
  onSelectWeapon,
}: GameHUDProps) {
  const p0 = snapshot.players[0];
  const p1 = snapshot.players[1];
  const mySlot = localSlot ?? 0;
  const me = snapshot.players[mySlot];
  const opp = snapshot.players[mySlot === 0 ? 1 : 0];
  const mySpec = WEAPONS[me.weapon];
  const oppSpec = WEAPONS[opp.weapon];

  const isLocal2P = snapshot.mode === 'local';
  const showCountdown = snapshot.phase === 'countdown';
  const showRoundBanner = snapshot.phase === 'round_end' && snapshot.roundWinner !== null;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top Perimeter Row */}
      <div className="flex items-start justify-between gap-3">
        {/* Top Left: subtle room/mode indicator */}
        <div className="hidden sm:flex items-center gap-2 text-xs text-[#e2d8c8]/85 px-2.5 py-1 rounded bg-[#1b1916]/85 border border-[#f4efe6]/12">
          <span>{snapshot.mode === 'online' ? 'Online Match' : snapshot.mode === 'local' ? 'Local 2P' : 'Solo vs Bot'}</span>
          {snapshot.mode === 'online' && rttMs ? (
            <>
              <span aria-hidden="true" className="text-[#f59e0b]">·</span>
              <span className="tabular-nums">{rttMs} ms</span>
            </>
          ) : null}
        </div>

        {/* Top Center: Compact Round & Score Bar */}
        <div className="mx-auto sm:mx-0 flex items-center gap-3 px-4 py-1.5 rounded-md bg-[#1c1915]/92 border border-[#f4efe6]/16 shadow-lg">
          {/* Blue Score & Pips */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#93c5fd] hidden sm:inline truncate max-w-[84px]">
              {p0.name}
            </span>
            <div className="flex gap-1" aria-label={`Blue won ${p0.roundsWon} rounds`}>
              {Array.from({ length: ROUNDS_TO_WIN }).map((_, i) => (
                <span
                  key={i}
                  className={`w-2.5 h-2.5 rounded-sm border ${
                    i < p0.roundsWon
                      ? 'bg-[#3b82f6] border-[#93c5fd]'
                      : 'bg-[#12100d] border-[#f4efe6]/20'
                  }`}
                />
              ))}
            </div>
            <span
              className="text-2xl font-extrabold leading-none text-[#f4efe6] tabular-nums"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {p0.roundsWon}
            </span>
          </div>

          <div className="flex flex-col items-center px-2 border-x border-[#f4efe6]/12">
            <span className="text-[10px] tracking-widest text-[#d6cbb8] font-semibold leading-none mb-0.5">
              R{snapshot.round}
            </span>
            <span
              className="text-xs font-bold text-[#f59e0b] tabular-nums leading-none"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {Math.ceil(snapshot.timeRemaining)}s
            </span>
          </div>

          {/* Red Score & Pips */}
          <div className="flex items-center gap-2">
            <span
              className="text-2xl font-extrabold leading-none text-[#f4efe6] tabular-nums"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {p1.roundsWon}
            </span>
            <div className="flex gap-1" aria-label={`Red won ${p1.roundsWon} rounds`}>
              {Array.from({ length: ROUNDS_TO_WIN }).map((_, i) => (
                <span
                  key={i}
                  className={`w-2.5 h-2.5 rounded-sm border ${
                    i < p1.roundsWon
                      ? 'bg-[#ef4444] border-[#fca5a5]'
                      : 'bg-[#12100d] border-[#f4efe6]/20'
                  }`}
                />
              ))}
            </div>
            <span className="text-xs font-semibold text-[#fca5a5] hidden sm:inline truncate max-w-[84px]">
              {p1.name}
            </span>
          </div>
        </div>

        {/* Top Right: Utility square icon buttons */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            className="w-9 h-9 flex items-center justify-center rounded bg-[#1c1915]/90 border border-[#f4efe6]/16 text-[#f4efe6] hover:bg-[#2c2721] transition-colors"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Pause game (P)"
            className="w-9 h-9 flex items-center justify-center rounded bg-[#1c1915]/90 border border-[#f4efe6]/16 text-[#f4efe6] hover:bg-[#2c2721] transition-colors"
          >
            <Pause className="w-4 h-4" />
          </button>
          {snapshot.mode !== 'online' && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="Restart match"
              className="w-9 h-9 flex items-center justify-center rounded bg-[#1c1915]/90 border border-[#f4efe6]/16 text-[#f4efe6] hover:bg-[#2c2721] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Center Brief Round Banner (only during countdown / round_end) */}
      {(showCountdown || showRoundBanner) && (
        <div className="mx-auto text-center animate-panel-in">
          {showCountdown ? (
            <div className="px-6 py-2 rounded-md bg-[#181512]/90 border border-[#f59e0b]/45">
              <div className="text-xs font-semibold tracking-[0.2em] text-[#f59e0b]">
                ROUND {snapshot.round}
              </div>
              <div
                className="text-4xl font-extrabold text-[#f4efe6] tracking-wider"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {snapshot.phaseTimer > 0.5 ? 'READY' : 'FIGHT!'}
              </div>
            </div>
          ) : showRoundBanner ? (
            <div className="px-7 py-2.5 rounded-md bg-[#181512]/92 border border-[#f4efe6]/20">
              <div
                className={`text-3xl font-extrabold tracking-wide ${
                  snapshot.roundWinner === 0 ? 'text-[#60a5fa]' : 'text-[#f87171]'
                }`}
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {snapshot.players[snapshot.roundWinner!].name} wins Round {snapshot.round}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Bottom Perimeter Clusters */}
      <div className="flex items-end justify-between gap-3">
        {/* Bottom Left: Player Vitality & Weapon Dock */}
        <div className="w-60 sm:w-72 p-2.5 rounded-md bg-[#1c1915]/92 border border-[#f4efe6]/16 space-y-2 pointer-events-auto">
          <div className="flex items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span className="text-[11px] font-bold tracking-wide text-[#93c5fd] truncate">
                {me.name}
              </span>
              <span className="text-[10px] text-[#b8aa95]">
                {mySpec.shortName} · {mySpec.role}
              </span>
            </div>
            <div className="flex items-baseline gap-1 tabular-nums shrink-0">
              <span
                className="text-2xl font-extrabold leading-none text-[#f4efe6]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {Math.round(me.hp)}
              </span>
              <span className="text-[10px] text-[#b8aa95]">HP</span>
            </div>
          </div>

          <TrailingBar value={me.hp} max={MAX_HP} color={mySlot === 0 ? '#3b82f6' : '#ef4444'} />
          {me.shield > 0 && (
            <div className="h-1.5 w-full rounded-sm bg-[#12100d] overflow-hidden">
              <div
                className="h-full bg-[#38bdf8] transition-all duration-100"
                style={{ width: `${(me.shield / MAX_SHIELD) * 100}%` }}
              />
            </div>
          )}

          {/* Ammo readout & Weapon Switcher */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1" role="group" aria-label="Select weapon">
              {WEAPON_ORDER.map((wid) => {
                const spec = WEAPONS[wid];
                const active = me.weapon === wid;
                return (
                  <button
                    key={wid}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectWeapon(wid);
                    }}
                    className={`px-2 py-1 rounded text-[10px] font-bold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#f59e0b] text-[#1a1612]'
                        : 'bg-[#2a251f] text-[#cbbda8] hover:text-[#f4efe6]'
                    }`}
                  >
                    {spec.slotKey} {spec.shortName.split('-')[0]}
                  </button>
                );
              })}
            </div>
            <div className="text-right tabular-nums shrink-0">
              {me.reloadTimer > 0 ? (
                <span className="text-xs font-bold text-[#fbbf24]">
                  {me.reloadTimer.toFixed(1)}s
                </span>
              ) : (
                <span
                  className="text-sm font-bold text-[#f4efe6]"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {me.ammo[me.weapon]}/{mySpec.magSize}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Right: Opponent Vitality Mirror */}
        <div className="w-48 sm:w-56 p-2.5 rounded-md bg-[#1c1915]/88 border border-[#f4efe6]/14 space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span
              className="text-xl font-extrabold leading-none text-[#f4efe6] tabular-nums"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {Math.round(opp.hp)}
            </span>
            <span className={`text-[11px] font-bold truncate ${mySlot === 0 ? 'text-[#fca5a5]' : 'text-[#93c5fd]'}`}>
              {opp.name}
            </span>
          </div>
          <TrailingBar value={opp.hp} max={MAX_HP} color={mySlot === 0 ? '#ef4444' : '#3b82f6'} />
          <div className="flex items-center justify-between text-[10px] text-[#cbbda8]">
            <span>{oppSpec.shortName}</span>
            {isLocal2P ? (
              <span>Arrows · L Shoot · K Dash</span>
            ) : (
              <span className="tabular-nums">
                {opp.ammo[opp.weapon]}/{oppSpec.magSize}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
