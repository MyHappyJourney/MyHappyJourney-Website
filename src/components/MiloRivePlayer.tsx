'use client';

import React, { useEffect } from 'react';
import { Alignment, Fit, Layout, useRive, useStateMachineInput } from '@rive-app/react-canvas';

export type MiloCharacterState =
  | 'IDLE'
  | 'CHAT_OPEN'
  | 'USER_TYPING'
  | 'THINKING'
  | 'RESPONDING'
  | 'SUCCESS'
  | 'ERROR';

const STATE_INDEX: Record<MiloCharacterState, number> = {
  IDLE: 0,
  CHAT_OPEN: 1,
  USER_TYPING: 2,
  THINKING: 3,
  RESPONDING: 4,
  SUCCESS: 5,
  ERROR: 6,
};

export interface MiloRivePlayerProps {
  src: string;
  stateMachine?: string;
  artboard?: string;
  state: MiloCharacterState;
  paused?: boolean;
  className?: string;
  onLoadError: () => void;
  onReady?: () => void;
}

export default function MiloRivePlayer({
  src,
  stateMachine,
  artboard,
  state,
  paused = false,
  className,
  onLoadError,
  onReady,
}: MiloRivePlayerProps) {
  const { rive, RiveComponent } = useRive({
    src,
    ...(stateMachine ? { stateMachines: stateMachine } : {}),
    ...(artboard ? { artboard } : {}),
    autoplay: !paused,
    layout: new Layout({
      fit: Fit.Cover,
      alignment: Alignment.Center,
    }),
    onLoad: () => onReady?.(),
    onLoadError: () => onLoadError(),
  });

  const activeMachine = stateMachine || '';
  const stateNumInput = useStateMachineInput(rive, activeMachine, 'stateIndex');
  const isTypingInput = useStateMachineInput(rive, activeMachine, 'isTyping');
  const isThinkingInput = useStateMachineInput(rive, activeMachine, 'isThinking');
  const isRespondingInput = useStateMachineInput(rive, activeMachine, 'isResponding');
  const isErrorInput = useStateMachineInput(rive, activeMachine, 'isError');
  const openTrigger = useStateMachineInput(rive, activeMachine, 'triggerOpen');
  const successTrigger = useStateMachineInput(rive, activeMachine, 'triggerSuccess');
  const errorTrigger = useStateMachineInput(rive, activeMachine, 'triggerError');

  useEffect(() => {
    if (!rive) return;
    if (paused) {
      rive.pause();
      return;
    }
    const machines = rive.stateMachineNames ?? [];
    const anims = rive.animationNames ?? [];
    if (stateMachine && machines.includes(stateMachine)) {
      rive.play(stateMachine);
    } else if (machines.length > 0 && !stateMachine) {
      rive.play(machines[0]);
    } else if (anims.length > 0) {
      rive.play(anims[0]);
    } else {
      rive.play();
    }
  }, [rive, paused, stateMachine]);

  useEffect(() => {
    if (stateNumInput) stateNumInput.value = STATE_INDEX[state];
    if (isTypingInput) isTypingInput.value = state === 'USER_TYPING';
    if (isThinkingInput) isThinkingInput.value = state === 'THINKING';
    if (isRespondingInput) isRespondingInput.value = state === 'RESPONDING';
    if (isErrorInput) isErrorInput.value = state === 'ERROR';

    if (state === 'CHAT_OPEN' && openTrigger) openTrigger.fire();
    if (state === 'SUCCESS' && successTrigger) successTrigger.fire();
    if (state === 'ERROR' && errorTrigger) errorTrigger.fire();
  }, [
    state,
    stateNumInput,
    isTypingInput,
    isThinkingInput,
    isRespondingInput,
    isErrorInput,
    openTrigger,
    successTrigger,
    errorTrigger,
  ]);

  return <RiveComponent className={className} aria-hidden="true" />;
}
