import React from 'react';
import { Users, Keyboard, Play, Volume2, VolumeX } from 'lucide-react';
import { MapId } from '../game/types';
import { MAP_LIST } from '../game/maps';

interface TitleOverlayProps {
  selectedMap: MapId;
  onSelectMap: (id: MapId) => void;
  onStartSolo: () => void;
  onStartLocal: () => void;
  onOpenFriendLobby: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export function TitleOverlay({
  selectedMap,
  onSelectMap,
  onStartSolo,
  onStartLocal,
  onOpenFriendLobby,
  muted,
  onToggleMute,
}: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      {/* Left calm gradient scrim for crisp title legibility over live arena skirmish */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(22, 19, 15, 0.90) 0%, rgba(22, 19, 15, 0.72) 34%, rgba(22, 19, 15, 0.18) 64%, rgba(22, 19, 15, 0.08) 100%)',
        }}
      />

      {/* Top right mute icon */}
      <div className="relative z-10 flex justify-end p-5 pointer-events-auto">
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="w-10 h-10 flex items-center justify-center rounded-md bg-[#1f1c18]/90 border border-[#f4efe6]/20 text-[#f4efe6] hover:bg-[#2d2822] transition-colors"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Main Left-Anchored Lockup & Actions */}
      <div className="relative z-10 flex flex-col items-start px-8 sm:px-14 lg:px-18 max-w-xl pointer-events-auto animate-panel-in">
        {/* Bespoke inline SVG Title Lockup */}
        <svg
          viewBox="0 0 380 120"
          className="w-72 sm:w-88 md:w-96 h-auto mb-5"
          role="img"
          aria-label="Duel Yard"
        >
          {/* Crosshair tactical emblem mark */}
          <g transform="translate(0, 8)">
            <circle cx="24" cy="24" r="18" fill="none" stroke="#f59e0b" strokeWidth="3.5" />
            <circle cx="24" cy="24" r="5" fill="#f59e0b" />
            <line x1="24" y1="0" x2="24" y2="12" stroke="#f4efe6" strokeWidth="3.5" />
            <line x1="24" y1="36" x2="24" y2="48" stroke="#f4efe6" strokeWidth="3.5" />
            <line x1="0" y1="24" x2="12" y2="24" stroke="#f4efe6" strokeWidth="3.5" />
            <line x1="36" y1="24" x2="48" y2="24" stroke="#f4efe6" strokeWidth="3.5" />
          </g>
          {/* Upper angled stencil typography */}
          <text
            x="64"
            y="49"
            fill="#f4efe6"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="800"
            fontSize="54"
            letterSpacing="3"
          >
            DUEL
          </text>
          {/* Lower accent plate */}
          <rect x="64" y="59" width="194" height="48" rx="4" fill="#d97706" />
          <text
            x="78"
            y="98"
            fill="#191612"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="800"
            fontSize="44"
            letterSpacing="5"
          >
            YARD
          </text>
          {/* Team accent bars */}
          <rect x="0" y="72" width="48" height="10" rx="2" fill="#2563eb" />
          <rect x="0" y="88" width="48" height="10" rx="2" fill="#dc2626" />
        </svg>

        <p className="text-[#e6dccb] text-sm sm:text-base max-w-sm mb-6 leading-relaxed">
          Connect with a friend using a room code, duel side-by-side on one keyboard, or fight smart bots. Best of 5 rounds.
        </p>

        {/* Primary Menu CTAs */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 w-full max-w-md mb-6">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartSolo();
            }}
            className="flex items-center justify-center gap-2.5 px-6 py-3 rounded-md bg-[#f59e0b] hover:bg-[#fbbf24] active:scale-[0.99] text-[#1a1612] font-bold text-sm tracking-wide transition-all whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4 fill-current" />
            Play Solo
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenFriendLobby();
            }}
            className="flex items-center justify-center gap-2.5 px-5 py-3 rounded-md bg-[#2563eb] hover:bg-[#3b82f6] active:scale-[0.99] text-white font-semibold text-sm transition-all whitespace-nowrap shrink-0"
          >
            <Users className="w-4 h-4" />
            Play with Friend
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartLocal();
            }}
            className="flex items-center justify-center gap-2 px-5 py-3 rounded-md bg-[#2a251f] hover:bg-[#39322a] border border-[#f4efe6]/20 text-[#f4efe6] font-semibold text-sm transition-all whitespace-nowrap shrink-0"
          >
            <Keyboard className="w-4 h-4" />
            Local 2P
          </button>
        </div>

        {/* Clean segmented map selector */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Select arena map">
          {MAP_LIST.map((m) => {
            const active = selectedMap === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectMap(m.id);
                }}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#f4efe6] text-[#1b1916]'
                    : 'bg-[#231f1a]/80 text-[#cbbda8] hover:text-[#f4efe6] border border-[#f4efe6]/12'
                }`}
              >
                {m.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom flat single-line control hint */}
      <div className="relative z-10 px-8 sm:px-14 pb-6 text-xs text-[#d6cbb8]/85 tracking-wide">
        <span>WASD Move</span>
        <span className="mx-2 text-[#f59e0b]" aria-hidden="true">·</span>
        <span>Mouse Aim &amp; Shoot</span>
        <span className="mx-2 text-[#f59e0b]" aria-hidden="true">·</span>
        <span>Shift Dash</span>
        <span className="mx-2 text-[#f59e0b]" aria-hidden="true">·</span>
        <span>1–4 Weapons</span>
        <span className="mx-2 text-[#f59e0b]" aria-hidden="true">·</span>
        <span>R Reload</span>
        <span className="mx-2 text-[#f59e0b]" aria-hidden="true">·</span>
        <span>Esc Pause</span>
      </div>
    </div>
  );
}
