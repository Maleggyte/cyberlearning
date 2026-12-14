'use client';

import { useCallback, useEffect, useRef } from 'react';

export type ScenarioCue = 'positive' | 'malware';

const cues = {
  positive: { wave: 'sine', notes: [[660, 0.10], [880, 0.16]], level: 0.17 },
  malware: { wave: 'triangle', notes: [[820, 0.10], [490, 0.12], [820, 0.10], [490, 0.26]], level: 0.19 },
} as const;

export function useScenarioAudio(volume: number) {
  const contextRef = useRef<AudioContext | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const volumeRef = useRef(volume);

  useEffect(() => {
    volumeRef.current = volume;
    if (volume !== 0) return;
    stopRef.current?.();
    const context = contextRef.current;
    if (context?.state === 'running') void context.suspend().catch(() => {});
  }, [volume]);

  useEffect(() => () => {
    stopRef.current?.();
    const context = contextRef.current;
    contextRef.current = null;
    if (context) void context.close().catch(() => {});
  }, []);

  return useCallback((cue: ScenarioCue) => {
    if (volumeRef.current === 0 || typeof window.AudioContext !== 'function') return;
    let context = contextRef.current;
    if (!context) {
      try {
        context = new window.AudioContext();
      } catch {
        return;
      }
      contextRef.current = context;
    }

    stopRef.current?.();
    const { wave, notes, level } = cues[cue];
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime;
    let time = start;
    oscillator.type = wave;
    oscillator.connect(gain);
    gain.connect(context.destination);

    for (const [frequency, duration] of notes) {
      oscillator.frequency.setValueAtTime(frequency, time);
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(level * volumeRef.current / 100, time + 0.015);
      gain.gain.linearRampToValueAtTime(0, time + duration);
      time += duration + 0.025;
    }

    const disconnect = () => {
      oscillator.onended = null;
      oscillator.disconnect();
      gain.disconnect();
      stopRef.current = null;
    };
    const stop = () => {
      oscillator.stop();
      disconnect();
    };
    stopRef.current = stop;
    oscillator.onended = () => {
      disconnect();
      if (context.state === 'running') void context.suspend().catch(() => {});
    };
    oscillator.start(start);
    oscillator.stop(time);
    void context.resume().catch(() => {
      if (stopRef.current === stop) stop();
    });
  }, []);
}
