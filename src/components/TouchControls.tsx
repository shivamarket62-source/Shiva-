import React, { useRef } from 'react';
import { Crosshair, Zap, RotateCw, RefreshCw } from 'lucide-react';

interface TouchControlsProps {
  onMoveVector: (x: number, y: number) => void;
  onAimVector: (x: number, y: number, firing: boolean) => void;
  onDash: () => void;
  onReload: () => void;
  onCycleWeapon: () => void;
}

/** Lightweight virtual dual-thumbstick overlay shown only on touch devices during active play. */
export function TouchControls({ onMoveVector, onAimVector, onDash, onReload, onCycleWeapon }: TouchControlsProps) {
  const moveOrigin = useRef<{ x: number; y: number } | null>(null);
  const aimOrigin = useRef<{ x: number; y: number } | null>(null);

  const handleMoveStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    moveOrigin.current = { x: t.clientX, y: t.clientY };
  };

  const handleMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!moveOrigin.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - moveOrigin.current.x;
    const dy = t.clientY - moveOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    const maxR = 44;
    if (dist < 4) {
      onMoveVector(0, 0);
      return;
    }
    const clamped = Math.min(1, dist / maxR);
    onMoveVector((dx / dist) * clamped, (dy / dist) * clamped);
  };

  const handleMoveEnd = () => {
    moveOrigin.current = null;
    onMoveVector(0, 0);
  };

  const handleAimStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.changedTouches[0];
    aimOrigin.current = { x: t.clientX, y: t.clientY };
    onAimVector(0, 0, true);
  };

  const handleAim = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!aimOrigin.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - aimOrigin.current.x;
    const dy = t.clientY - aimOrigin.current.y;
    if (Math.hypot(dx, dy) > 6) {
      onAimVector(dx, dy, true);
    }
  };

  const handleAimEnd = () => {
    aimOrigin.current = null;
    onAimVector(0, 0, false);
  };

  return (
    <div className="fixed inset-x-0 bottom-20 z-20 flex items-end justify-between px-4 pointer-events-none sm:hidden">
      {/* Left Move Pad */}
      <div
        onTouchStart={handleMoveStart}
        onTouchMove={handleMove}
        onTouchEnd={handleMoveEnd}
        onTouchCancel={handleMoveEnd}
        className="w-24 h-24 rounded-full bg-[#1b1916]/45 border-2 border-[#f4efe6]/30 flex items-center justify-center pointer-events-auto"
        aria-label="Movement joystick"
      >
        <div className="w-9 h-9 rounded-full bg-[#f4efe6]/40" />
      </div>

      {/* Right Fire/Aim Pad + Action Buttons */}
      <div className="flex items-end gap-2.5 pointer-events-auto">
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onTouchStart={(e) => {
              e.preventDefault();
              onCycleWeapon();
            }}
            aria-label="Switch weapon"
            className="w-11 h-11 rounded-full bg-[#2563eb]/85 border border-[#93c5fd]/40 text-white flex items-center justify-center"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onTouchStart={(e) => {
              e.preventDefault();
              onReload();
            }}
            aria-label="Reload"
            className="w-11 h-11 rounded-full bg-[#1b1916]/75 border border-[#f4efe6]/30 text-[#f4efe6] flex items-center justify-center"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onTouchStart={(e) => {
              e.preventDefault();
              onDash();
            }}
            aria-label="Dash"
            className="w-11 h-11 rounded-full bg-[#f59e0b]/90 text-[#1a1612] flex items-center justify-center"
          >
            <Zap className="w-4 h-4" />
          </button>
        </div>

        <div
          onTouchStart={handleAimStart}
          onTouchMove={handleAim}
          onTouchEnd={handleAimEnd}
          onTouchCancel={handleAimEnd}
          className="w-24 h-24 rounded-full bg-[#dc2626]/45 border-2 border-[#fca5a5]/50 flex items-center justify-center"
          aria-label="Aim and fire pad"
        >
          <Crosshair className="w-8 h-8 text-[#fef2f2]" />
        </div>
      </div>
    </div>
  );
}
