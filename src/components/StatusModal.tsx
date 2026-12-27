import React from 'react';
import { Play, RotateCcw, Home, Trophy } from 'lucide-react';
import { GameSnapshot } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
  isOnline: boolean;
}

export function PauseModal({ onResume, onRestart, onTitle, isOnline }: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/62"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="w-full max-w-xs rounded-lg bg-[#221e19] border border-[#f4efe6]/18 shadow-2xl p-6 text-center animate-panel-in">
        <h2
          id="pause-title"
          className="text-3xl font-extrabold tracking-wide text-[#f4efe6] mb-5"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {isOnline ? 'Match Menu' : 'Paused'}
        </h2>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 px-4 rounded-md bg-[#f59e0b] hover:bg-[#fbbf24] text-[#1a1612] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            Resume
          </button>
          {!isOnline && (
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 px-4 rounded-md bg-[#2f2922] hover:bg-[#3e362d] text-[#f4efe6] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Restart Match
            </button>
          )}
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2.5 px-4 rounded-md bg-[#181512] hover:bg-[#2a251f] border border-[#f4efe6]/14 text-[#cbbda8] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Home className="w-4 h-4" />
            Leave to Title
          </button>
        </div>
      </div>
    </div>
  );
}

interface MatchOverModalProps {
  snapshot: GameSnapshot;
  localSlot: 0 | 1 | null;
  onRematch: () => void;
  onTitle: () => void;
}

export function MatchOverModal({ snapshot, localSlot, onRematch, onTitle }: MatchOverModalProps) {
  const winnerId = snapshot.matchWinner ?? 0;
  const winner = snapshot.players[winnerId];
  const mySlot = localSlot ?? 0;
  const me = snapshot.players[mySlot];
  const iWon = winnerId === mySlot;
  const accuracy = me.shotsFired > 0 ? Math.round((me.shotsHit / me.shotsFired) * 100) : 0;

  const heading =
    snapshot.mode === 'local'
      ? `${winner.name} Wins!`
      : iWon
      ? 'Victory!'
      : 'Defeat';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/68"
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-over-title"
    >
      <div className="w-full max-w-sm rounded-lg bg-[#221e19] border border-[#f4efe6]/20 shadow-2xl p-6 text-center animate-panel-in">
        <div className="flex justify-center mb-2">
          <Trophy className={`w-9 h-9 ${winnerId === 0 ? 'text-[#60a5fa]' : 'text-[#f87171]'}`} />
        </div>
        <h2
          id="match-over-title"
          className="text-4xl font-extrabold tracking-wide text-[#f4efe6]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {heading}
        </h2>
        <div className="text-sm text-[#d6cbb8] mt-1 mb-5 tabular-nums">
          Final Score: <span className="text-[#60a5fa] font-bold">{snapshot.players[0].roundsWon}</span>
          {' — '}
          <span className="text-[#f87171] font-bold">{snapshot.players[1].roundsWon}</span>
        </div>

        {/* Stat tiles */}
        <div className="grid grid-cols-3 gap-2 mb-6">
          <div className="rounded bg-[#181512] border border-[#f4efe6]/10 p-2.5">
            <div className="text-[10px] text-[#b8aa95]">Kills</div>
            <div
              className="text-2xl font-extrabold text-[#f4efe6] tabular-nums"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {me.kills}
            </div>
          </div>
          <div className="rounded bg-[#181512] border border-[#f4efe6]/10 p-2.5">
            <div className="text-[10px] text-[#b8aa95]">Accuracy</div>
            <div
              className="text-2xl font-extrabold text-[#f4efe6] tabular-nums"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {accuracy}%
            </div>
          </div>
          <div className="rounded bg-[#181512] border border-[#f4efe6]/10 p-2.5">
            <div className="text-[10px] text-[#b8aa95]">Damage</div>
            <div
              className="text-2xl font-extrabold text-[#f4efe6] tabular-nums"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {Math.round(me.damageDealt)}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRematch}
            className="w-full py-3 px-4 rounded-md bg-[#f59e0b] hover:bg-[#fbbf24] text-[#1a1612] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            {snapshot.mode === 'online' ? 'Rematch' : 'Play Again'}
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2.5 px-4 rounded-md bg-[#181512] hover:bg-[#2a251f] border border-[#f4efe6]/14 text-[#cbbda8] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Home className="w-4 h-4" />
            Back to Title
          </button>
        </div>
      </div>
    </div>
  );
}
