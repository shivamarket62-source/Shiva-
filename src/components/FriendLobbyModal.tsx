import React, { useState } from 'react';
import { X, Copy, Check, Link2, Users, Play, ArrowRight } from 'lucide-react';
import { MapId, RoomInfo } from '../game/types';
import { MAP_LIST } from '../game/maps';

interface FriendLobbyModalProps {
  room: RoomInfo | null;
  youId: string | null;
  selectedMap: MapId;
  initialJoinCode?: string;
  playerName: string;
  onNameChange: (name: string) => void;
  error: string | null;
  connecting: boolean;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onSelectMap: (mapId: MapId) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

export function FriendLobbyModal({
  room,
  youId,
  selectedMap,
  initialJoinCode = '',
  playerName,
  onNameChange,
  error,
  connecting,
  onCreateRoom,
  onJoinRoom,
  onSelectMap,
  onStartMatch,
  onLeaveRoom,
  onClose,
}: FriendLobbyModalProps) {
  const [joinCode, setJoinCode] = useState(initialJoinCode.toUpperCase());
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const isHost = room ? room.hostId === youId : false;
  const inviteUrl = room ? `${window.location.origin}${window.location.pathname}?room=${room.code}` : '';

  const copyText = (text: string, which: 'code' | 'link') => {
    navigator.clipboard?.writeText(text).catch(() => {});
    if (which === 'code') {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } else {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/68"
      role="dialog"
      aria-modal="true"
      aria-labelledby="friend-lobby-title"
    >
      <div className="w-full max-w-md rounded-lg bg-[#221e19] border border-[#f4efe6]/18 shadow-2xl p-6 text-[#f4efe6] animate-panel-in">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#f59e0b]" />
            <h2
              id="friend-lobby-title"
              className="font-bold text-xl tracking-wide"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {room ? `Room ${room.code}` : 'Play with Friend'}
            </h2>
          </div>
          <button
            type="button"
            onClick={room ? onLeaveRoom : onClose}
            aria-label={room ? 'Leave room' : 'Close friend lobby'}
            className="w-9 h-9 flex items-center justify-center rounded-md text-[#cbbda8] hover:text-[#f4efe6] hover:bg-[#312b24] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Waiting Room View */}
        {room ? (
          <div className="space-y-5">
            {/* Share Room Code & Invite Link */}
            <div className="rounded-md bg-[#181512] border border-[#f4efe6]/12 p-4 flex flex-col items-center gap-3">
              <span className="text-xs text-[#b8aa95]">Share this code with your friend</span>
              <div className="flex items-center gap-3">
                <span
                  className="text-4xl font-extrabold tracking-[0.22em] text-[#f59e0b] tabular-nums"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {room.code}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(room.code, 'code')}
                  className="px-3 py-2 rounded bg-[#2d2720] hover:bg-[#3b332a] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-[#10b981]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? 'Copied' : 'Copy Code'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => copyText(inviteUrl, 'link')}
                className="w-full py-2 px-3 rounded bg-[#2563eb]/20 hover:bg-[#2563eb]/30 border border-[#3b82f6]/40 text-xs font-semibold text-[#93c5fd] flex items-center justify-center gap-2 transition-colors"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-[#10b981]" /> : <Link2 className="w-3.5 h-3.5" />}
                {copiedLink ? 'Invite link copied!' : 'Copy Direct Invite Link'}
              </button>
            </div>

            {/* Player Slots */}
            <div className="space-y-2">
              {[0, 1].map((slot) => {
                const member = room.members.find((m) => m.slot === slot);
                const isBlue = slot === 0;
                return (
                  <div
                    key={slot}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-md bg-[#1b1814] border border-[#f4efe6]/10"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`w-3 h-3 rounded-sm ${isBlue ? 'bg-[#2563eb]' : 'bg-[#dc2626]'}`}
                        aria-hidden="true"
                      />
                      <span className={`text-sm font-semibold ${member ? 'text-[#f4efe6]' : 'text-[#8e8270]'}`}>
                        {member ? member.name : 'Waiting for friend to join...'}
                      </span>
                    </div>
                    <span className="text-xs text-[#b8aa95]">
                      {member
                        ? member.id === youId
                          ? 'You'
                          : isBlue
                          ? 'Host'
                          : 'Friend'
                        : isBlue
                        ? 'Blue'
                        : 'Red'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Arena Map Selector */}
            <div>
              <div className="text-xs text-[#b8aa95] mb-2">Arena Map</div>
              <div className="grid grid-cols-3 gap-1.5">
                {MAP_LIST.map((m) => {
                  const active = room.mapId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onSelectMap(m.id)}
                      className={`py-2 px-2 rounded text-xs font-semibold transition-colors truncate ${
                        active
                          ? 'bg-[#f4efe6] text-[#1b1916]'
                          : 'bg-[#181512] text-[#cbbda8] hover:text-[#f4efe6] border border-[#f4efe6]/10 disabled:opacity-50'
                      }`}
                    >
                      {m.name.split(' ')[0]}
                    </button>
                  );
                })}
              </div>
            </div>

            {error && (
              <div className="text-xs text-[#fca5a5] bg-[#7f1d1d]/30 border border-[#ef4444]/40 rounded px-3 py-2">
                {error}
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="px-4 py-2.5 rounded-md bg-[#2f2922] hover:bg-[#3d352c] text-sm font-semibold text-[#e2d8c8] transition-colors"
              >
                Leave
              </button>
              {isHost ? (
                <button
                  type="button"
                  disabled={room.members.length < 2}
                  onClick={onStartMatch}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-45 disabled:cursor-not-allowed text-[#1a1612] font-bold text-sm transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {room.members.length < 2 ? 'Waiting for friend...' : 'Start Match'}
                </button>
              ) : (
                <div className="flex-1 flex items-center justify-center py-2.5 px-4 rounded-md bg-[#181512] border border-[#f4efe6]/12 text-xs text-[#d6cbb8]">
                  Waiting for host to start...
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Create or Join Form */
          <div className="space-y-5">
            <div>
              <label htmlFor="player-name-input" className="block text-xs font-medium text-[#cbbda8] mb-1.5">
                Your Name
              </label>
              <input
                id="player-name-input"
                type="text"
                maxLength={14}
                value={playerName}
                onChange={(e) => onNameChange(e.target.value)}
                placeholder="Enter your name"
                className="w-full px-3.5 py-2.5 rounded-md bg-[#161310] border border-[#f4efe6]/20 focus:border-[#f59e0b] focus:outline-none text-sm text-[#f4efe6]"
              />
            </div>

            {/* Create Room */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-1.5">
                {MAP_LIST.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMap(m.id)}
                    className={`py-2 px-2 rounded text-xs font-semibold transition-colors ${
                      selectedMap === m.id
                        ? 'bg-[#f4efe6] text-[#1b1916]'
                        : 'bg-[#181512] text-[#cbbda8] hover:text-[#f4efe6] border border-[#f4efe6]/10'
                    }`}
                  >
                    {m.name.split(' ')[0]}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={connecting}
                onClick={onCreateRoom}
                className="w-full py-3 px-4 rounded-md bg-[#f59e0b] hover:bg-[#fbbf24] disabled:opacity-50 text-[#1a1612] font-bold text-sm transition-colors"
              >
                {connecting ? 'Connecting...' : 'Create Friend Room'}
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs text-[#8f8270]">
              <div className="h-px flex-1 bg-[#f4efe6]/12" />
              <span>or join with code</span>
              <div className="h-px flex-1 bg-[#f4efe6]/12" />
            </div>

            {/* Join Room */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (joinCode.trim().length >= 4) {
                  onJoinRoom(joinCode.trim().toUpperCase());
                }
              }}
              className="flex gap-2"
            >
              <label htmlFor="join-room-code" className="sr-only">
                Room code
              </label>
              <input
                id="join-room-code"
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="ABCD"
                className="flex-1 px-3.5 py-2.5 rounded-md bg-[#161310] border border-[#f4efe6]/20 focus:border-[#3b82f6] focus:outline-none text-sm font-semibold tracking-[0.2em] uppercase text-[#f4efe6]"
                style={{ fontFamily: 'var(--font-mono)' }}
              />
              <button
                type="submit"
                disabled={connecting || joinCode.trim().length < 4}
                className="px-4 py-2.5 rounded-md bg-[#2563eb] hover:bg-[#3b82f6] disabled:opacity-45 text-white font-semibold text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                Join
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {error && (
              <div
                role="alert"
                className="text-xs text-[#fca5a5] bg-[#7f1d1d]/30 border border-[#ef4444]/40 rounded px-3 py-2"
              >
                {error}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
