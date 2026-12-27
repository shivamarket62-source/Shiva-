import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/engine';
import { ArenaRenderer } from './game/renderer';
import { BotMemory, computeBotInput, createBotMemory } from './game/ai';
import { sound } from './game/audio';
import { multiplayer } from './game/network';
import {
  EMPTY_INPUT,
  FIXED_DT,
  GameMode,
  GameSnapshot,
  MapId,
  PlayerInput,
  RoomInfo,
  WeaponId,
} from './game/types';
import { TitleOverlay } from './components/TitleOverlay';
import { FriendLobbyModal } from './components/FriendLobbyModal';
import { GameHUD } from './components/GameHUD';
import { MatchOverModal, PauseModal } from './components/StatusModal';
import { TouchControls } from './components/TouchControls';

type ScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [screen, setScreen] = useState<ScreenState>('title');
  const [selectedMap, setSelectedMap] = useState<MapId>('courtyard');
  const [muted, setMuted] = useState(false);
  const [hudSnapshot, setHudSnapshot] = useState<GameSnapshot | null>(null);
  const [localSlot, setLocalSlot] = useState<0 | 1 | null>(0);
  const [rttMs, setRttMs] = useState(0);

  // Friend lobby state
  const [lobbyOpen, setLobbyOpen] = useState(false);
  const [initialRoomCode, setInitialRoomCode] = useState('');
  const [playerName, setPlayerName] = useState(() => {
    try {
      return localStorage.getItem('duelyard_name') || 'Player';
    } catch {
      return 'Player';
    }
  });
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [youId, setYouId] = useState<string | null>(null);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);

  // Imperative refs so the 60fps loop never re-renders React or restarts on state changes
  const screenRef = useRef<ScreenState>('title');
  const modeRef = useRef<GameMode>('demo');
  const mapRef = useRef<MapId>('courtyard');
  const localSlotRef = useRef<0 | 1 | null>(0);
  const engineRef = useRef<GameEngine>(new GameEngine({ mapId: 'courtyard', mode: 'demo', skipCountdown: true }));
  const onlineSnapshotRef = useRef<GameSnapshot | null>(null);
  const rendererRef = useRef<ArenaRenderer>(new ArenaRenderer());
  const bot0Ref = useRef<BotMemory>(createBotMemory(0.75));
  const bot1Ref = useRef<BotMemory>(createBotMemory(0.74));
  const keysRef = useRef<Set<string>>(new Set());
  const mouseDownRef = useRef(false);
  const mouseClientRef = useRef<{ x: number; y: number } | null>(null);
  const pendingWeaponRef = useRef<WeaponId | null>(null);
  const p1CycleSeqRef = useRef(0);
  const p2CycleSeqRef = useRef(0);
  const touchMoveRef = useRef({ x: 0, y: 0 });
  const touchAimRef = useRef({ x: 0, y: 0, active: false, firing: false });
  const touchDashRef = useRef(false);
  const touchReloadRef = useRef(false);
  const lastHudPushRef = useRef(0);
  const lastOnlineSendRef = useRef(0);
  const prevPhaseRef = useRef<string>('fighting');

  const syncBodyState = useCallback((next: ScreenState) => {
    screenRef.current = next;
    document.body.dataset.state = next;
    setScreen(next);
  }, []);

  const clearInputs = useCallback(() => {
    keysRef.current.clear();
    mouseDownRef.current = false;
    touchMoveRef.current = { x: 0, y: 0 };
    touchAimRef.current = { x: 0, y: 0, active: false, firing: false };
    touchDashRef.current = false;
    touchReloadRef.current = false;
    pendingWeaponRef.current = null;
  }, []);

  const startLocalGame = useCallback(
    (mode: 'solo' | 'local', mapId: MapId = mapRef.current) => {
      sound.unlock();
      clearInputs();
      setLobbyOpen(false);
      setNoticeBanner(null);
      modeRef.current = mode;
      mapRef.current = mapId;
      localSlotRef.current = 0;
      setLocalSlot(0);
      onlineSnapshotRef.current = null;

      bot0Ref.current = createBotMemory(0.75);
      bot1Ref.current = createBotMemory(0.76);
      const engine = new GameEngine({
        mapId,
        mode,
        p1Name: mode === 'local' ? 'Blue' : playerName.trim() || 'You',
        p2Name: mode === 'local' ? 'Red' : 'Bot',
        seed: Math.floor(Math.random() * 1_000_000),
      });
      engineRef.current = engine;
      rendererRef.current.clearDecals();
      prevPhaseRef.current = engine.phase;
      setHudSnapshot(engine.getSnapshot());
      syncBodyState('playing');
      canvasRef.current?.focus();
    },
    [clearInputs, playerName, syncBodyState]
  );

  const returnToTitle = useCallback(() => {
    clearInputs();
    if (modeRef.current === 'online') {
      multiplayer.leaveRoom();
      setRoom(null);
      setYouId(null);
    }
    onlineSnapshotRef.current = null;
    modeRef.current = 'demo';
    localSlotRef.current = 0;
    setLocalSlot(0);
    setNoticeBanner(null);
    engineRef.current = new GameEngine({
      mapId: mapRef.current,
      mode: 'demo',
      p1Name: 'Blue',
      p2Name: 'Red',
      skipCountdown: true,
    });
    rendererRef.current.clearDecals();
    setHudSnapshot(null);
    syncBodyState('title');
  }, [clearInputs, syncBodyState]);

  const handleRestart = useCallback(() => {
    if (modeRef.current === 'online') {
      multiplayer.rematch();
      return;
    }
    if (modeRef.current === 'solo' || modeRef.current === 'local') {
      startLocalGame(modeRef.current, mapRef.current);
    }
  }, [startLocalGame]);

  const handleTogglePause = useCallback(() => {
    if (screenRef.current === 'playing') {
      clearInputs();
      syncBodyState('paused');
    } else if (screenRef.current === 'paused') {
      clearInputs();
      syncBodyState('playing');
      canvasRef.current?.focus();
    }
  }, [clearInputs, syncBodyState]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      sound.setMuted(next);
      return next;
    });
  }, []);

  const handleSelectMap = useCallback((id: MapId) => {
    setSelectedMap(id);
    mapRef.current = id;
    if (screenRef.current === 'title' && modeRef.current === 'demo') {
      engineRef.current = new GameEngine({
        mapId: id,
        mode: 'demo',
        p1Name: 'Blue',
        p2Name: 'Red',
        skipCountdown: true,
      });
      rendererRef.current.clearDecals();
    }
  }, []);

  const handleWeaponSelect = useCallback((weapon: WeaponId) => {
    pendingWeaponRef.current = weapon;
  }, []);

  // Persist nickname
  useEffect(() => {
    try {
      localStorage.setItem('duelyard_name', playerName);
    } catch {
      // ignore
    }
  }, [playerName]);

  // Initial URL params (?autostart=1, ?room=ABCD)
  useEffect(() => {
    document.body.dataset.state = 'title';
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    const autostart = params.get('autostart');

    if (roomParam && roomParam.trim().length >= 4) {
      setInitialRoomCode(roomParam.trim().toUpperCase());
      setLobbyOpen(true);
    } else if (autostart === '1') {
      startLocalGame('solo', 'courtyard');
    }
  }, [startLocalGame]);

  // Subscribe to WebSocket multiplayer events
  useEffect(() => {
    const offMsg = multiplayer.onMessage((msg) => {
      if (msg.type === 'room_joined') {
        setConnecting(false);
        setLobbyError(null);
        setRoom(msg.room);
        setYouId(msg.youId);
        localSlotRef.current = msg.yourSlot;
        setLocalSlot(msg.yourSlot);
        setSelectedMap(msg.room.mapId);
        mapRef.current = msg.room.mapId;
      } else if (msg.type === 'room_updated') {
        setRoom(msg.room);
        setSelectedMap(msg.room.mapId);
        mapRef.current = msg.room.mapId;
      } else if (msg.type === 'room_error') {
        setConnecting(false);
        setLobbyError(msg.message);
      } else if (msg.type === 'match_started') {
        sound.unlock();
        clearInputs();
        setRoom(msg.room);
        setLobbyOpen(false);
        setNoticeBanner(null);
        modeRef.current = 'online';
        mapRef.current = msg.room.mapId;
        onlineSnapshotRef.current = msg.snapshot;
        rendererRef.current.clearDecals();
        prevPhaseRef.current = msg.snapshot.phase;
        setHudSnapshot(msg.snapshot);
        syncBodyState('playing');
        canvasRef.current?.focus();
      } else if (msg.type === 'snapshot') {
        if (modeRef.current !== 'online') return;
        onlineSnapshotRef.current = msg.snapshot;
        setRttMs(multiplayer.rttMs);
        if (msg.events.length > 0) {
          rendererRef.current.handleEvents(msg.events, localSlotRef.current);
          for (const ev of msg.events) {
            sound.playEvent(ev, false);
          }
        }
        if (msg.snapshot.phase === 'match_end' && prevPhaseRef.current !== 'match_end') {
          prevPhaseRef.current = 'match_end';
          setHudSnapshot(msg.snapshot);
          syncBodyState('gameover');
        } else {
          prevPhaseRef.current = msg.snapshot.phase;
        }
      } else if (msg.type === 'opponent_left') {
        setRoom(msg.room);
        setLobbyOpen(true);
        onlineSnapshotRef.current = null;
        modeRef.current = 'demo';
        setNoticeBanner('Your friend left the match.');
        syncBodyState('title');
      }
    });

    return () => {
      offMsg();
    };
  }, [clearInputs, syncBodyState]);

  // Unified keyboard & focus-loss hygiene
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (e.code === 'KeyM' && !isInput) {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (screenRef.current === 'title' && !lobbyOpen && !isInput) {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          startLocalGame('solo', mapRef.current);
          return;
        }
      }

      if ((e.code === 'Escape' || e.code === 'KeyP') && !isInput) {
        if (screenRef.current === 'playing' || screenRef.current === 'paused') {
          e.preventDefault();
          handleTogglePause();
          return;
        }
      }

      if (!isInput) {
        if (e.code === 'Digit1' || e.key === '1') pendingWeaponRef.current = 'rifle';
        if (e.code === 'Digit2' || e.key === '2') pendingWeaponRef.current = 'shotgun';
        if (e.code === 'Digit3' || e.key === '3') pendingWeaponRef.current = 'sniper';
        if (e.code === 'Digit4' || e.key === '4') pendingWeaponRef.current = 'smg';
        if (e.code === 'KeyQ' && !e.repeat) p1CycleSeqRef.current++;
        if (e.code === 'KeyO' && !e.repeat) p2CycleSeqRef.current++;
      }

      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) &&
        screenRef.current === 'playing'
      ) {
        e.preventDefault();
      }
      keysRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onBlur = () => clearInputs();
    const onVisibility = () => {
      if (document.hidden) clearInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [clearInputs, handleTogglePause, handleToggleMute, lobbyOpen, startLocalGame]);

  // Isolated 60fps canvas simulation & rendering loop (never restarts on HUD state updates)
  useEffect(() => {
    const canvas = canvasRef.current;
    const mount = mountRef.current;
    if (!canvas || !mount) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cssW = mount.clientWidth || window.innerWidth;
    let cssH = mount.clientHeight || window.innerHeight;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cssW = mount.clientWidth || window.innerWidth;
      cssH = mount.clientHeight || window.innerHeight;
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    const onPointerMove = (e: PointerEvent) => {
      mouseClientRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      sound.unlock();
      mouseClientRef.current = { x: e.clientX, y: e.clientY };
      mouseDownRef.current = true;
    };
    const onPointerUp = () => {
      mouseDownRef.current = false;
    };

    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);

    let rafId = 0;
    let lastTime = performance.now();
    let accum = 0;
    let demoPanTime = 0;

    const readP1Input = (snap: GameSnapshot, slot: 0 | 1): PlayerInput => {
      const keys = keysRef.current;
      const isLocal2P = modeRef.current === 'local';
      let mx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      let my = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0);
      if (!isLocal2P) {
        if (keys.has('ArrowRight')) mx += 1;
        if (keys.has('ArrowLeft')) mx -= 1;
        if (keys.has('ArrowDown')) my += 1;
        if (keys.has('ArrowUp')) my -= 1;
      }
      if (Math.hypot(touchMoveRef.current.x, touchMoveRef.current.y) > 0.05) {
        mx = touchMoveRef.current.x;
        my = touchMoveRef.current.y;
      }

      const me = snap.players[slot];
      const opp = snap.players[slot === 0 ? 1 : 0];
      let aimAngle = me.aim;

      if (touchAimRef.current.active && Math.hypot(touchAimRef.current.x, touchAimRef.current.y) > 4) {
        aimAngle = Math.atan2(touchAimRef.current.y, touchAimRef.current.x);
      } else if (!isLocal2P && mouseClientRef.current) {
        const rect = canvas.getBoundingClientRect();
        const worldPt = rendererRef.current.screenToWorld(
          mouseClientRef.current.x,
          mouseClientRef.current.y,
          rect
        );
        aimAngle = Math.atan2(worldPt.y - me.y, worldPt.x - me.x);
      } else if (isLocal2P) {
        // Smart facing/aim toward opponent in same-keyboard 2P mode so both friends fight cleanly
        aimAngle = Math.atan2(opp.y - me.y, opp.x - me.x);
      }

      const firing =
        touchAimRef.current.firing ||
        (isLocal2P ? keys.has('KeyF') || keys.has('Space') : mouseDownRef.current || keys.has('Space'));
      const dash = isLocal2P
        ? keys.has('KeyG') || keys.has('ShiftLeft')
        : keys.has('ShiftLeft') || keys.has('ShiftRight') || touchDashRef.current;
      const reload = keys.has('KeyR') || touchReloadRef.current;
      touchDashRef.current = false;
      touchReloadRef.current = false;

      const ws = pendingWeaponRef.current;
      pendingWeaponRef.current = null;

      return {
        moveX: mx,
        moveY: my,
        aimAngle,
        firing,
        dash,
        reload,
        weaponSwitch: ws,
        weaponCycle: p1CycleSeqRef.current,
      };
    };

    const readP2LocalInput = (snap: GameSnapshot): PlayerInput => {
      const keys = keysRef.current;
      const mx = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
      const my = (keys.has('ArrowDown') ? 1 : 0) - (keys.has('ArrowUp') ? 1 : 0);
      const me = snap.players[1];
      const opp = snap.players[0];
      const aimAngle = Math.atan2(opp.y - me.y, opp.x - me.x);

      return {
        moveX: mx,
        moveY: my,
        aimAngle,
        firing: keys.has('KeyL') || keys.has('Enter'),
        dash: keys.has('KeyK') || keys.has('ShiftRight'),
        reload: keys.has('KeyU'),
        weaponCycle: p2CycleSeqRef.current,
      };
    };

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      demoPanTime += dt;

      const curScreen = screenRef.current;
      const curMode = modeRef.current;
      let activeSnap: GameSnapshot;
      let aimWorld: { x: number; y: number } | null = null;

      if (curMode === 'online' && onlineSnapshotRef.current) {
        activeSnap = onlineSnapshotRef.current;
        if (curScreen === 'playing' && now - lastOnlineSendRef.current >= 28) {
          lastOnlineSendRef.current = now;
          const slot = localSlotRef.current ?? 0;
          multiplayer.sendInput(readP1Input(activeSnap, slot));
        }
        if (mouseClientRef.current && curScreen === 'playing') {
          aimWorld = rendererRef.current.screenToWorld(
            mouseClientRef.current.x,
            mouseClientRef.current.y,
            canvas.getBoundingClientRect()
          );
        }
      } else {
        const engine = engineRef.current;
        if (curScreen !== 'paused') {
          accum += dt;
          while (accum >= FIXED_DT) {
            accum -= FIXED_DT;
            const snapBefore = engine.getSnapshot();
            let inp0: PlayerInput = EMPTY_INPUT;
            let inp1: PlayerInput = EMPTY_INPUT;

            if (curMode === 'demo') {
              inp0 = computeBotInput(snapBefore, 0, bot0Ref.current, FIXED_DT);
              inp1 = computeBotInput(snapBefore, 1, bot1Ref.current, FIXED_DT);
            } else if (curMode === 'solo') {
              inp0 = curScreen === 'playing' ? readP1Input(snapBefore, 0) : EMPTY_INPUT;
              inp1 = computeBotInput(snapBefore, 1, bot1Ref.current, FIXED_DT);
            } else if (curMode === 'local') {
              inp0 = curScreen === 'playing' ? readP1Input(snapBefore, 0) : EMPTY_INPUT;
              inp1 = curScreen === 'playing' ? readP2LocalInput(snapBefore) : EMPTY_INPUT;
            }

            engine.step(FIXED_DT, [inp0, inp1]);
            const events = engine.consumeEvents();
            if (events.length > 0) {
              rendererRef.current.handleEvents(events, curMode === 'demo' ? null : 0);
              for (let i = 0; i < events.length; i++) {
                sound.playEvent(events[i], curMode === 'demo');
              }
            }
          }
        }

        activeSnap = engine.getSnapshot();

        if (curMode === 'solo' && mouseClientRef.current && curScreen === 'playing') {
          aimWorld = rendererRef.current.screenToWorld(
            mouseClientRef.current.x,
            mouseClientRef.current.y,
            canvas.getBoundingClientRect()
          );
        }

        if (
          curMode !== 'demo' &&
          curScreen === 'playing' &&
          activeSnap.phase === 'match_end' &&
          prevPhaseRef.current !== 'match_end'
        ) {
          prevPhaseRef.current = 'match_end';
          setHudSnapshot(activeSnap);
          syncBodyState('gameover');
        } else {
          prevPhaseRef.current = activeSnap.phase;
        }
      }

      // Render world
      const cameraPan =
        curMode === 'demo'
          ? { x: Math.sin(demoPanTime * 0.25) * 18, y: Math.cos(demoPanTime * 0.2) * 10 }
          : undefined;

      rendererRef.current.render(ctx, cssW, cssH, activeSnap, dt, {
        localSlot: curMode === 'demo' ? null : localSlotRef.current,
        aimWorld,
        isDemo: curMode === 'demo',
        cameraPan,
      });

      // Throttled HUD updates (~15Hz) so React stays snappy and decoupled from 60fps canvas
      if (curMode !== 'demo' && now - lastHudPushRef.current >= 66) {
        lastHudPushRef.current = now;
        setHudSnapshot(activeSnap);
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [syncBodyState]);

  const handleCreateRoom = async () => {
    sound.unlock();
    setLobbyError(null);
    setConnecting(true);
    try {
      await multiplayer.createRoom(playerName.trim() || 'Host', selectedMap);
    } catch {
      setConnecting(false);
      setLobbyError('Unable to reach multiplayer server. Try again.');
    }
  };

  const handleJoinRoom = async (code: string) => {
    sound.unlock();
    setLobbyError(null);
    setConnecting(true);
    try {
      await multiplayer.joinRoom(code, playerName.trim() || 'Guest');
    } catch {
      setConnecting(false);
      setLobbyError('Unable to reach multiplayer server. Try again.');
    }
  };

  const handleLobbyMapChange = (mapId: MapId) => {
    setSelectedMap(mapId);
    mapRef.current = mapId;
    if (room) {
      multiplayer.selectMap(mapId);
    }
  };

  const handleLeaveLobbyRoom = () => {
    multiplayer.leaveRoom();
    setRoom(null);
    setYouId(null);
    setLobbyError(null);
    setNoticeBanner(null);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#1b1916]">
      {/* Isolated full-viewport game canvas */}
      <div ref={mountRef} className="fixed inset-0 z-0">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          data-testid="game-canvas"
          className={`block w-full h-full outline-none ${
            screen === 'playing' && modeRef.current !== 'local' ? 'cursor-none' : 'cursor-default'
          }`}
        />
      </div>

      {/* Title Screen */}
      {screen === 'title' && (
        <TitleOverlay
          selectedMap={selectedMap}
          onSelectMap={handleSelectMap}
          onStartSolo={() => startLocalGame('solo', selectedMap)}
          onStartLocal={() => startLocalGame('local', selectedMap)}
          onOpenFriendLobby={() => {
            sound.unlock();
            setLobbyError(null);
            setLobbyOpen(true);
          }}
          muted={muted}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Friend Room Multiplayer Lobby */}
      {lobbyOpen && screen === 'title' && (
        <FriendLobbyModal
          room={room}
          youId={youId}
          selectedMap={selectedMap}
          initialJoinCode={initialRoomCode}
          playerName={playerName}
          onNameChange={setPlayerName}
          error={lobbyError || noticeBanner}
          connecting={connecting}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onSelectMap={handleLobbyMapChange}
          onStartMatch={() => multiplayer.startMatch()}
          onLeaveRoom={handleLeaveLobbyRoom}
          onClose={() => {
            setLobbyOpen(false);
            setLobbyError(null);
            setNoticeBanner(null);
          }}
        />
      )}

      {/* Active Gameplay HUD */}
      {(screen === 'playing' || screen === 'paused') && hudSnapshot && (
        <GameHUD
          snapshot={hudSnapshot}
          localSlot={localSlot}
          muted={muted}
          rttMs={rttMs}
          onToggleMute={handleToggleMute}
          onPause={handleTogglePause}
          onRestart={handleRestart}
          onSelectWeapon={handleWeaponSelect}
        />
      )}

      {/* Touch Controls on mobile viewports */}
      {screen === 'playing' && hudSnapshot?.mode !== 'local' && (
        <TouchControls
          onMoveVector={(x, y) => {
            touchMoveRef.current = { x, y };
          }}
          onAimVector={(x, y, firing) => {
            touchAimRef.current = { x, y, active: Math.hypot(x, y) > 4, firing };
          }}
          onDash={() => {
            touchDashRef.current = true;
          }}
          onReload={() => {
            touchReloadRef.current = true;
          }}
          onCycleWeapon={() => {
            p1CycleSeqRef.current++;
          }}
        />
      )}

      {/* Pause Modal */}
      {screen === 'paused' && (
        <PauseModal
          isOnline={hudSnapshot?.mode === 'online'}
          onResume={handleTogglePause}
          onRestart={handleRestart}
          onTitle={returnToTitle}
        />
      )}

      {/* Victory / Defeat Modal */}
      {screen === 'gameover' && hudSnapshot && (
        <MatchOverModal
          snapshot={hudSnapshot}
          localSlot={localSlot}
          onRematch={handleRestart}
          onTitle={returnToTitle}
        />
      )}
    </div>
  );
}
