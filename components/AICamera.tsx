'use client';

import { useEffect, useRef, useState } from 'react';
import * as faceapi from 'face-api.js';

interface AICameraProps {
  state: 'focused' | 'distracted' | 'fatigued' | 'idle';
  isActive: boolean;
  onStateDetected: (newState: 'focused' | 'distracted' | 'fatigued', liveScore?: number) => void;
  privacyMode: boolean;
}

export function AICamera({ state, isActive, onStateDetected, privacyMode }: AICameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [modelError, setModelError] = useState<boolean>(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const animationRef = useRef<number | null>(null);

  const onStateDetectedRef = useRef(onStateDetected);
  useEffect(() => {
    onStateDetectedRef.current = onStateDetected;
  }, [onStateDetected]);

  useEffect(() => {
    async function loadModels() {
      try {
        const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.12/model/';
        await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
        await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
        setModelsLoaded(true);
      } catch (err) {
        console.error('AI Models failed to load:', err);
        setModelError(true);
      }
    }
    loadModels();
  }, []);

  const calculateEAR = (eyePoints: faceapi.Point[]) => {
    const h1 = Math.hypot(eyePoints[1].x - eyePoints[5].x, eyePoints[1].y - eyePoints[5].y);
    const h2 = Math.hypot(eyePoints[2].x - eyePoints[4].x, eyePoints[2].y - eyePoints[4].y);
    const w = Math.hypot(eyePoints[0].x - eyePoints[3].x, eyePoints[0].y - eyePoints[3].y);
    return (h1 + h2) / (2.0 * w);
  };

  useEffect(() => {
    let isMounted = true;
    let localStream: MediaStream | null = null;
    let animationFrameId: number | null = null;

    async function startBiometricsSystem() {
      if (!isActive || privacyMode || !modelsLoaded) return;

      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({
          video: { width: 320, height: 240, facingMode: 'user' }
        });

        if (!isMounted) {
          videoStream.getTracks().forEach(t => t.stop());
          return;
        }

        localStream = videoStream;
        if (videoRef.current) videoRef.current.srcObject = videoStream;

        let lastAnalysis = 0;
        const detectorOptions = new faceapi.TinyFaceDetectorOptions({ inputSize: 160, scoreThreshold: 0.4 });

        async function loop(timestamp: number) {
          if (!isMounted || !videoRef.current || videoRef.current.paused || videoRef.current.ended) return;

          if (timestamp - lastAnalysis > 250) {
            lastAnalysis = timestamp;
            const video = videoRef.current;

            if (video.readyState === 4 && video.videoWidth > 0) {
              setIsAnalyzing(true);
              try {
                const detection = await faceapi
                  .detectSingleFace(video, detectorOptions)
                  .withFaceLandmarks();

                if (!isMounted) return;

                if (!detection) {
                  onStateDetectedRef.current('distracted', 0);
                } else {
                  const positions = detection.landmarks.positions;
                  const farLeftCheek = positions[0];
                  const farRightCheek = positions[16];
                  const noseTip = positions[30];

                  const leftDist = Math.abs(noseTip.x - farLeftCheek.x);
                  const rightDist = Math.abs(farRightCheek.x - noseTip.x);
                  const turnRatio = leftDist / (rightDist || 1);

                  const landmarks = detection.landmarks;
                  const leftEAR = calculateEAR(landmarks.getLeftEye());
                  const rightEAR = calculateEAR(landmarks.getRightEye());
                  const avgEAR = (leftEAR + rightEAR) / 2;

                  if (turnRatio < 0.55 || turnRatio > 1.85) {
                    onStateDetectedRef.current('distracted', 25);
                  } else if (avgEAR < 0.22) {
                    onStateDetectedRef.current('fatigued', 10);
                  } else {
                    const turnDev = Math.abs(1.0 - turnRatio);
                    const scoreMinus = Math.min(30, Math.round(turnDev * 40));
                    const liveScore = 100 - scoreMinus;
                    onStateDetectedRef.current('focused', liveScore);
                  }
                }
              } catch (err) {
                console.error("Biometrics error:", err);
              } {
                if (isMounted) setIsAnalyzing(false);
              }
            }
          }

          if (isMounted) {
            animationFrameId = requestAnimationFrame(loop);
          }
        }

        animationFrameId = requestAnimationFrame(loop);

      } catch (err) {
        console.error('Webcam failed:', err);
      }
    }

    startBiometricsSystem();

    return () => {
      isMounted = false;
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      if (localStream) localStream.getTracks().forEach(t => t.stop());
    };
  }, [isActive, privacyMode, modelsLoaded]);

  const getHudStyles = () => {
    if (modelError) return { border: 'border-rose-600', text: 'text-rose-500', label: 'AI ERROR' };
    if (!modelsLoaded) return { border: 'border-amber-500/30', text: 'text-amber-500 animate-pulse', label: 'LOADING AI...' };
    if (privacyMode) return { border: 'border-blue-500/40', text: 'text-blue-400', label: '🛡️ PRIVACY MODE' };
    if (!isActive || state === 'idle') return { border: 'border-slate-800', text: 'text-slate-500', label: 'OFFLINE' };
    if (state === 'focused') return { border: 'border-emerald-500/50 shadow-emerald-500/10', text: 'text-emerald-400', label: 'AI ACTIVE' };
    if (state === 'distracted') return { border: 'border-rose-500 shadow-rose-500/20 animate-pulse', text: 'text-rose-400', label: 'DISTRACTED' };
    return { border: 'border-amber-500 shadow-amber-500/20', text: 'text-amber-400', label: 'FATIGUED' };
  };

  const hud = getHudStyles();

  return (
    <div className={`relative w-full aspect-square max-w-[240px] mx-auto rounded-full overflow-hidden border-2 bg-slate-950 flex items-center justify-center shadow-2xl transition-all duration-300 ${hud.border}`}>
      {isActive && !privacyMode && modelsLoaded && (
        <video ref={videoRef} autoPlay playsInline muted className="absolute inset-0 w-full h-full object-cover grayscale opacity-50 scale-x-[-1]" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent pointer-events-none" />
      <div className="absolute bottom-3 left-0 right-0 text-center pointer-events-none z-30">
        <span className={`text-[7px] font-mono font-bold tracking-widest uppercase bg-slate-950 px-2 py-0.5 rounded border border-slate-800 ${hud.text}`}>
          {isAnalyzing && !privacyMode && state !== 'idle' ? '⚡ SCANNING...' : hud.label}
        </span>
      </div>
    </div>
  );
}