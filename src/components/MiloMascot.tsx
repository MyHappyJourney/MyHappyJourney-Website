'use client';

import React, { Suspense, lazy, useEffect, useState } from 'react';
import type { MiloCharacterState } from './MiloRivePlayer';

export type { MiloCharacterState };

const LazyMiloRivePlayer = lazy(() => import('./MiloRivePlayer'));

export interface MiloMascotProps {
  state: MiloCharacterState;
  size?: number;
  paused?: boolean;
  /** Optional rigged Rive (.riv) state machine path */
  riveSrc?: string;
  stateMachine?: string;
  artboard?: string;
  variant?: 'header' | 'launcher';
  className?: string;
}

/**
 * Interactive Maya mascot with genuine multi-pose transitions:
 * - CHAT_OPEN / SUCCESS / launcher: Folded-hands Namaskar / Vanakkam pose + natural eyelid blink
 * - THINKING: Dedicated thoughtful finger-on-chin thinking pose (/brand/maya-thinking.jpg)
 * - IDLE / USER_TYPING / RESPONDING: Friendly open non-Vanakkam portrait (/brand/maya-conversing.jpg)
 *   with attentive listening lean and gentle conversational motion.
 */
export function MiloMascot({
  state,
  size = 58,
  paused = false,
  riveSrc = process.env.NEXT_PUBLIC_MAYA_STATE_MACHINE_RIVE_SRC || '',
  stateMachine = '',
  artboard,
  variant = 'header',
  className = '',
}: MiloMascotProps) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [riveFailed, setRiveFailed] = useState(false);
  const [riveReady, setRiveReady] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);

    const onVis = () => setTabHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVis);
    onVis();

    return () => {
      mq.removeEventListener?.('change', onChange);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const isMotionPaused = paused || tabHidden || reducedMotion;
  const shouldUseRive = Boolean(riveSrc && !riveFailed && !reducedMotion);
  const isThinkingPose = state === 'THINKING';
  const isVanakkamPose =
    !isThinkingPose &&
    (variant === 'launcher' || state === 'CHAT_OPEN' || state === 'SUCCESS');
  const isConversingPose = !isThinkingPose && !isVanakkamPose;
  const isListeningOrSpeaking = state === 'USER_TYPING' || state === 'RESPONDING';

  // Preload blink, thinking, and conversing frames so transitions are seamless
  useEffect(() => {
    if (typeof window === 'undefined' || reducedMotion) return;
    const preBlink = new window.Image();
    preBlink.src = '/brand/maya-blink.jpg';
    const preThink = new window.Image();
    preThink.src = '/brand/maya-thinking.jpg';
    const preConverse = new window.Image();
    preConverse.src = '/brand/maya-conversing.jpg';
  }, [reducedMotion]);

  // Natural human blinking rhythm during Vanakkam poses (matching folded-hands blink frame)
  useEffect(() => {
    if (isMotionPaused || shouldUseRive || imgError || !isVanakkamPose) {
      setIsBlinking(false);
      return;
    }

    let active = true;
    let t1: ReturnType<typeof setTimeout> | null = null;
    let t2: ReturnType<typeof setTimeout> | null = null;
    let t3: ReturnType<typeof setTimeout> | null = null;

    const scheduleBlink = (delayMs: number) => {
      t1 = setTimeout(() => {
        if (!active) return;
        setIsBlinking(true);
        t2 = setTimeout(() => {
          if (!active) return;
          setIsBlinking(false);
          if (state === 'CHAT_OPEN' || state === 'SUCCESS') {
            t3 = setTimeout(() => {
              if (!active) return;
              setIsBlinking(true);
              setTimeout(() => active && setIsBlinking(false), 120);
            }, 190);
          }
          scheduleBlink(3000 + Math.floor(Math.random() * 1400));
        }, 140);
      }, delayMs);
    };

    scheduleBlink(state === 'CHAT_OPEN' ? 450 : 1700);

    return () => {
      active = false;
      if (t1) clearTimeout(t1);
      if (t2) clearTimeout(t2);
      if (t3) clearTimeout(t3);
    };
  }, [isMotionPaused, shouldUseRive, imgError, state, isVanakkamPose]);

  if (reducedMotion) {
    return (
      <div
        className={`mhj-milo-root mhj-milo-static relative inline-flex items-center justify-center select-none rounded-2xl overflow-hidden border border-amber-200/80 ${className}`}
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        {!imgError ? (
          <img
            src={variant === 'launcher' ? '/brand/maya-mascot.jpg' : '/brand/maya-conversing.jpg'}
            alt="Maya"
            width={size}
            height={size}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <span className="w-full h-full flex items-center justify-center bg-[#0052B4] text-white font-bold text-sm">
            M
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`mhj-milo-root mhj-milo-state-${state.toLowerCase()} relative inline-flex items-center justify-center select-none ${
        variant === 'launcher' ? 'mhj-maya-launcher' : 'mhj-maya-inchat'
      } ${isMotionPaused ? 'mhj-milo-paused' : ''} ${className}`}
      style={{ width: size, height: size }}
      data-milo-state={state}
      data-maya-pose={isThinkingPose ? 'thinking' : isVanakkamPose ? 'vanakkam' : 'conversing'}
      aria-hidden="true"
    >
      {/* Clean Rounded Portrait Frame */}
      <div className="mhj-maya-rive-shell relative w-full h-full rounded-2xl overflow-hidden shadow-xs border border-amber-200/90 bg-[#FFFDF7]">
        {!riveReady && !imgError && (
          <div className="mhj-maya-pose-stage relative w-full h-full">
            {/* 1. Namaskar / Vanakkam Pose (CHAT_OPEN greeting, SUCCESS confirmation, and closed launcher) */}
            <div
              className={`absolute inset-0 transition-opacity duration-200 ${
                isVanakkamPose ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <img
                src="/brand/maya-mascot.jpg"
                alt="Maya"
                width={size}
                height={size}
                onError={() => setImgError(true)}
                className="w-full h-full object-cover object-center"
              />
              <img
                src="/brand/maya-blink.jpg"
                alt=""
                width={size}
                height={size}
                className={`absolute inset-0 w-full h-full object-cover object-center pointer-events-none transition-opacity duration-75 ${
                  isBlinking && isVanakkamPose ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </div>

            {/* 2. Open Friendly Conversing / Listening / Speaking Pose (/brand/maya-conversing.jpg - no folded hands) */}
            <img
              src="/brand/maya-conversing.jpg"
              alt="Maya conversing"
              width={size}
              height={size}
              className={`absolute inset-0 w-full h-full object-cover pointer-events-none transition-all duration-300 ease-out ${
                isListeningOrSpeaking ? 'object-top scale-[1.06]' : 'object-center scale-100'
              } ${isConversingPose ? 'opacity-100' : 'opacity-0'}`}
            />

            {/* 3. Thinking Pose (/brand/maya-thinking.jpg) */}
            <img
              src="/brand/maya-thinking.jpg"
              alt="Maya thinking"
              width={size}
              height={size}
              className={`absolute inset-0 w-full h-full object-cover object-center pointer-events-none transition-opacity duration-200 ${
                isThinkingPose ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </div>
        )}

        {shouldUseRive && (
          <Suspense fallback={null}>
            <LazyMiloRivePlayer
              src={riveSrc}
              stateMachine={stateMachine || undefined}
              artboard={artboard}
              state={state}
              paused={isMotionPaused}
              className={`absolute inset-0 w-full h-full transition-opacity duration-200 ${
                riveReady ? 'opacity-100' : 'opacity-0'
              }`}
              onReady={() => setRiveReady(true)}
              onLoadError={() => setRiveFailed(true)}
            />
          </Suspense>
        )}

        {(riveFailed || !shouldUseRive) && imgError && (
          <span className="w-full h-full flex items-center justify-center bg-[#0052B4] text-white font-bold text-sm">
            M
          </span>
        )}
      </div>

      <style jsx global>{`
        .mhj-milo-root .mhj-maya-pose-stage {
          transform-origin: center bottom;
          will-change: transform;
        }
        .mhj-milo-root.mhj-milo-state-chat_open .mhj-maya-pose-stage,
        .mhj-milo-root.mhj-milo-state-success .mhj-maya-pose-stage {
          animation: mhjWelcomeSettle 650ms cubic-bezier(0.22, 1, 0.36, 1) 1;
        }
        .mhj-milo-root.mhj-milo-state-thinking .mhj-maya-pose-stage {
          animation: mhjCalmThink 2.4s ease-in-out infinite;
        }
        .mhj-milo-root.mhj-milo-state-user_typing .mhj-maya-pose-stage {
          animation: mhjAttentiveListen 2.2s ease-in-out infinite;
        }
        .mhj-milo-root.mhj-milo-state-responding .mhj-maya-pose-stage {
          animation: mhjConversingCadence 1.35s ease-in-out infinite;
        }
        .mhj-milo-root.mhj-milo-state-idle .mhj-maya-pose-stage {
          animation: mhjIdleBreathe 3.8s ease-in-out infinite;
        }
        .mhj-milo-root.mhj-milo-paused .mhj-maya-pose-stage {
          animation-play-state: paused !important;
        }

        @keyframes mhjWelcomeSettle {
          0% {
            transform: translateY(1.5px);
          }
          45% {
            transform: translateY(-1px);
          }
          100% {
            transform: translateY(0px);
          }
        }
        @keyframes mhjCalmThink {
          0%,
          100% {
            transform: translateY(0px) rotate(0deg);
          }
          50% {
            transform: translateY(-1.4px) rotate(1.1deg);
          }
        }
        @keyframes mhjAttentiveListen {
          0%,
          100% {
            transform: translateY(0.4px) rotate(-1.2deg);
          }
          50% {
            transform: translateY(-0.8px) rotate(-2deg);
          }
        }
        @keyframes mhjConversingCadence {
          0%,
          100% {
            transform: translateY(0px) rotate(0deg);
          }
          35% {
            transform: translateY(-1.3px) rotate(0.9deg);
          }
          70% {
            transform: translateY(0.4px) rotate(-0.8deg);
          }
        }
        @keyframes mhjIdleBreathe {
          0%,
          100% {
            transform: translateY(0px);
          }
          50% {
            transform: translateY(-0.9px);
          }
        }
      `}</style>
    </div>
  );
}

export default MiloMascot;
