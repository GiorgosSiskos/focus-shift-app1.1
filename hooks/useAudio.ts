'use client';

import { useRef, useState, useCallback } from 'react';

export function useAudio() {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);

  const start = useCallback(() => {
    if (isPlaying) return;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (window.AudioContext ||
          (window as any).webkitAudioContext)();
      }
      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume();
      }
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, ctx.currentTime);
      gain.gain.setValueAtTime(0.04, ctx.currentTime);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      oscRef.current = osc;
      setIsPlaying(true);
    } catch (e) {
      console.error('Audio error:', e);
    }
  }, [isPlaying]);

  const stop = useCallback(() => {
    if (!isPlaying) return;
    try {
      oscRef.current?.stop();
      oscRef.current?.disconnect();
    } catch {}
    oscRef.current = null;
    setIsPlaying(false);
  }, [isPlaying]);

  const cleanup = useCallback(() => {
    stop();
    audioCtxRef.current?.close();
    audioCtxRef.current = null;
  }, [stop]);

  return { isPlaying, start, stop, cleanup };
}