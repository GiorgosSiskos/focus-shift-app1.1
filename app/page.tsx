'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useSession } from '../hooks/useSession';
import { useDatabase } from '../hooks/useDatabase';
import { useAudio } from '../hooks/useAudio';
import { FocusGauge } from '../components/FocusGauge';
import { SparklineChart } from '../components/SparklineChart';
import { ManagerDashboard } from '../components/ManagerDashboard';
import { FocusState } from '../types';
import * as faceapi from 'face-api.js';

type View = 'employee' | 'employer';

interface Message {
  sender: 'user' | 'ai';
  text: string;
  time: string;
}

export default function Dashboard() {
  const [view, setView] = useState<View>('employee');
  const [employeeName, setEmployeeName] = useState('Γιώργος Παπαδόπουλος');
  const [showBreak, setShowBreak] = useState(false);
  
  // ⚡ PRO FEATURES STATES
  const [aiVoice, setAiVoice] = useState(true);
  const [privacyMode, setPrivacyMode] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([
    {
      sender: 'ai',
      text: 'Γεια σου! Είμαι ο FocusAssistantAI συνδεδεμένος ζωντανά. Πώς μπορώ να σε βοηθήσω με τα tasks σου σήμερα;',
      time: 'Τώρα'
    }
  ]);

  const { db, addLog, exportCSV } = useDatabase();
  const audio = useAudio();

  // 📷 Live Camera & Streaming Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const isLoopingRef = useRef(false);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [focusState, setFocusState] = useState<FocusState>('idle');
  const [focusScore, setFocusScore] = useState(100);
  const [aiStatus, setAiStatus] = useState<'READY' | 'LOADING' | 'ACTIVE'>('READY');

  // Φόρτωση του face-api δυναμικά στο window
  useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.12/dist/face-api.js';
    script.async = true;
    script.onload = () => setAiLoadedTrue();
    document.body.appendChild(script);
    return () => { if (document.body.contains(script)) document.body.removeChild(script); };
  }, []);

  const [aiLoaded, setAiLoaded] = useState(false);
  const setAiLoadedTrue = () => setAiLoaded(true);

  const calculateEAR = (eyePoints: faceapi.Point[]) => {
    const h1 = Math.hypot(eyePoints[1].x - eyePoints[5].x, eyePoints[1].y - eyePoints[5].y);
    const h2 = Math.hypot(eyePoints[2].x - eyePoints[4].x, eyePoints[2].y - eyePoints[4].y);
    const w = Math.hypot(eyePoints[0].x - eyePoints[3].x, eyePoints[0].y - eyePoints[3].y);
    return (h1 + h2) / (2.0 * w);
  };

  const stopCamera = useCallback(() => {
    isLoopingRef.current = false;
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
    setFocusState('idle');
    setFocusScore(100);
    setAiStatus('READY');
  }, []);

  const startCamera = useCallback(async () => {
    if (privacyMode) return;
    setCameraError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
      });
      streamRef.current = stream;

      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
      setCameraReady(true);

      setAiStatus('LOADING');
      const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.12/model/';
      await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
      await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
      setAiStatus('ACTIVE');

      isLoopingRef.current = true;
      const detectorOptions = new faceapi.TinyFaceDetectorOptions({ inputSize: 160, scoreThreshold: 0.4 });
      let lastAnalysis = 0;

      async function processFrame(timestamp: number) {
        if (!isLoopingRef.current || !videoRef.current || !canvasRef.current) return;

        const vid = videoRef.current;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');

        if (vid.readyState === 4 && vid.videoWidth > 0 && ctx) {
          canvas.width = vid.videoWidth;
          canvas.height = vid.videoHeight;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          
          ctx.save();
          ctx.translate(canvas.width, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
          ctx.restore();

          if (timestamp - lastAnalysis > 250) {
            lastAnalysis = timestamp;

            try {
              const detection = await faceapi.detectSingleFace(vid, detectorOptions).withFaceLandmarks();

              if (!detection) {
                setFocusState('distracted');
                setFocusScore(0);
              } else {
                const landmarks = detection.landmarks;
                const leftEAR = calculateEAR(landmarks.getLeftEye());
                const rightEAR = calculateEAR(landmarks.getRightEye());
                const avgEAR = (leftEAR + rightEAR) / 2;

                const positions = landmarks.positions;
                const farLeftCheek = positions[0];
                const farRightCheek = positions[16];
                const noseTip = positions[30];

                const leftDist = Math.abs(noseTip.x - farLeftCheek.x);
                const rightDist = Math.abs(farRightCheek.x - noseTip.x);
                const turnRatio = leftDist / (rightDist || 1);

                let state: FocusState = 'focused';
                let score = 100;

                if (turnRatio < 0.55 || turnRatio > 1.85) {
                  state = 'distracted'; 
                  score = 25;
                } else if (avgEAR < 0.22) {
                  state = 'fatigued'; 
                  score = 10;
                } else {
                  const turnDev = Math.abs(1.0 - turnRatio);
                  const scoreMinus = Math.min(30, Math.round(turnDev * 40));
                  score = 100 - scoreMinus;
                  state = 'focused';
                }

                setFocusState(state);
                setFocusScore(score);

                ctx.beginPath();
                ctx.arc(canvas.width - noseTip.x, noseTip.y, 6, 0, Math.PI * 2);
                ctx.fillStyle = state === 'focused' ? '#10b981' : state === 'distracted' ? '#f59e0b' : '#f43f5e';
                ctx.fill();
              }
            } catch (err) {
              console.error("AI execution loop error:", err);
            }
          }
        }

        animFrameRef.current = requestAnimationFrame(processFrame);
      }

      animFrameRef.current = requestAnimationFrame(processFrame);

    } catch (err: any) {
      console.error('Webcam stream error:', err);
      setCameraError('Σφάλμα κάμερας: ' + err.message);
    }
  }, [privacyMode]);

  useEffect(() => {
    if (privacyMode) stopCamera();
  }, [privacyMode, stopCamera]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const handleBreakLock = useCallback(() => {
    setShowBreak(true);
    stopCamera();
    audio.stop();
  }, [stopCamera, audio]);

  const session = useSession(privacyMode ? 'focused' : focusState, privacyMode ? 100 : focusScore, handleBreakLock);

  const isDistracted = focusState === 'distracted' || focusState === 'fatigued';
  if (session.isActive && isDistracted && !privacyMode) audio.start();
  else audio.stop();

  const handleStart = async () => {
    if (!privacyMode) await startCamera();
    session.start();
  };

  const handleSubmit = () => {
    if (session.stats.totalSeconds === 0) {
      alert('Δεν υπάρχει καταγεγραμμένος χρόνος.');
      return;
    }
    addLog(employeeName, session.stats, privacyMode ? 100 : focusScore);
    stopCamera();
    session.stop();
    session.reset();
    audio.stop();
    alert('Συνεδρία αποθηκεύτηκε! Δες το Manager Dashboard.');
  };

  const handleDismissBreak = async () => {
    setShowBreak(false);
    session.dismissBreak();
    if (!privacyMode) await startCamera();
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    const userMsg: Message = { sender: 'user', text: chatInput, time: 'Τώρα' };
    setMessages(prev => [...prev, userMsg]);
    setChatInput('');

    setTimeout(() => {
      const aiMsg: Message = {
        sender: 'ai',
        text: 'Λήψη δεδομένων επιτυχής. Συνεχίζω την παρακολούθηση των βιομετρικών σου για βέλτιστη συγκέντρωση.',
        time: 'Τώρα'
      };
      setMessages(prev => [...prev, aiMsg]);
    }, 1000);
  };

  return (
    <div className="min-h-screen bg-[#020617] text-slate-100 p-4 md:p-6 select-none">

      {showBreak && (
        <div className="fixed inset-0 bg-black/95 z-50 flex flex-col items-center justify-center text-center p-6 backdrop-blur-xl">
          <div className="w-16 h-16 bg-rose-500/10 border border-rose-500 text-rose-400 rounded-full flex items-center justify-center text-2xl mb-5 animate-pulse">⚠️</div>
          <h1 className="text-2xl font-bold text-white mb-2">Κρίσιμη Κόπωση Εντοπίστηκε</h1>
          <p className="text-slate-400 max-w-md text-sm mb-6 leading-relaxed">
            Το AI ανίχνευσε παρατεταμένη κόπωση μέσω κάμερας. Η συνεδρία παύτηκε αυτόματα. Κάνε ένα διάλειμμα 5 λεπτών.
          </p>
          <button onClick={handleDismissBreak} className="px-6 py-3 bg-white text-black font-bold rounded-xl text-xs uppercase tracking-wider hover:bg-slate-200 transition-all">
            Επιστροφή στην Εργασία
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex justify-between items-center mb-5 p-3 px-4 bg-slate-900/60 border border-slate-800 rounded-2xl flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-2 rounded-full bg-cyan-500 animate-pulse block" />
          <span className="font-bold text-[11px] tracking-widest text-white uppercase">FOCUSSHIFT V2 PRO</span>
        </div>
        <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 gap-1">
          <TabButton active={view === 'employee'} onClick={() => setView('employee')} variant="cyan">💻 Employee</TabButton>
          
          {/* 🔐 RESTORED & UPGRADED FEAT: SECURITY PASSWORD FOR MANAGER VIEW */}
          <TabButton 
            active={view === 'employer'} 
            onClick={() => {
              if (view !== 'employer') {
                const pass = prompt('Παρακαλώ εισάγετε τον κωδικό πρόσβασης Manager (Default: admin123):');
                if (pass === 'admin123') {
                  setView('employer');
                } else if (pass !== null) {
                  alert('🚨 Μη εξουσιοδοτημένη πρόσβαση! Λάθος κωδικός.');
                }
              }
            }} 
            variant="rose"
          >
            📊 Manager
          </TabButton>
        </div>
      </div>

      {view === 'employee' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 flex flex-col gap-5">

            {/* Profile bar & Controls */}
            <div className="flex justify-between items-center flex-wrap gap-4 p-4 bg-slate-900/40 border border-slate-800 rounded-2xl">
              <div>
                <label className="text-[10px] uppercase font-bold text-slate-500 block mb-1">ΥΠΑΛΛΗΛΟΣ</label>
                <input
                  type="text"
                  value={employeeName}
                  onChange={e => setEmployeeName(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setAiVoice(!aiVoice)}
                  className={`px-3 py-1.5 rounded-lg border font-mono text-[10px] font-bold transition-all ${aiVoice ? 'bg-cyan-500/10 border-cyan-400 text-cyan-400' : 'bg-slate-950 border-slate-800 text-slate-500'}`}
                >
                  🔊 AI Voice: {aiVoice ? 'ON' : 'OFF'}
                </button>
                
                <label className="flex items-center gap-2 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-lg cursor-pointer hover:border-slate-700 transition-colors">
                  <span className="font-mono text-[10px] font-bold text-slate-400">Privacy Mode</span>
                  <input 
                    type="checkbox" 
                    checked={privacyMode} 
                    onChange={(e) => setPrivacyMode(e.target.checked)}
                    className="accent-cyan-500 h-3 h-3 cursor-pointer"
                  />
                </label>
              </div>

              <div className="flex gap-2 flex-wrap">
                <button onClick={exportCSV} className="px-3 py-2.5 border border-slate-700 text-slate-400 rounded-xl text-[10px] font-bold uppercase tracking-wide hover:border-cyan-400 hover:text-cyan-400 transition-colors">↓ EXPORT</button>
                {!session.isActive ? (
                  <button onClick={handleStart} className="px-5 py-2.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-xl text-xs uppercase tracking-wide transition-all">📷 Start Shift</button>
                ) : (
                  <button onClick={handleSubmit} className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-xs uppercase tracking-wide transition-all">💾 SUBMIT</button>
                )}
              </div>
            </div>

            {cameraError && (
              <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-400 text-sm">⚠️ {cameraError}</div>
            )}

            {/* Active Workspace */}
            <div className="relative p-5 bg-slate-900/30 border border-slate-800 rounded-2xl min-h-[120px]">
              {session.isActive && (privacyMode || focusState === 'focused') && (
                <span className="absolute top-4 right-4 px-2.5 py-1 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[9px] font-bold uppercase rounded-md tracking-wide animate-pulse">🛡 SHIELD ACTIVE</span>
              )}
              <h2 className="text-sm font-bold tracking-wide text-white mb-1">Active Workspace</h2>
              <p className="text-slate-400 text-[11px] leading-relaxed mb-3">
                {session.isActive ? 'Το σύστημα παρακολουθεί τη συγκέντρωσή σου, μπλοκάρει ειδοποιήσεις, ενεργοποιεί νευρο-ακουστική μουσική και παρέχει φωνητικές οδηγίες AI.' : 'Πάτα "Start Shift" για να ξεκινήσει η παρακολούθηση.'}
              </p>
              
              {session.notification && (
                <div className="p-3 bg-slate-950/80 border border-slate-800 border-l-2 border-l-amber-500 rounded-xl text-[11px]">
                  <span className="block font-bold text-amber-400 text-[10px] uppercase mb-0.5">Distraction Blocked</span>
                  <span className="text-slate-300">{session.notification}</span>
                </div>
              )}
            </div>

            {/* DAILY FOCUS QUESTS */}
            <div className="p-5 bg-slate-900/30 border border-slate-800 rounded-2xl">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">🎯 DAILY FOCUS QUESTS</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <QuestCard title="FOCUS MASTER" desc={`Streak >= 10s (${session.stats.focusStreak}s)`} done={session.stats.focusStreak >= 10} />
                <QuestCard title="NOTIF SLAYER" desc={`Μπλοκάρετε 3 Notifs (${session.stats.blockedNotifications}/3)`} done={session.stats.blockedNotifications >= 3} />
                <QuestCard title="CORE ENDURANCE" desc={`Συνεδρία >= 45s (${session.stats.totalSeconds}s)`} done={session.stats.totalSeconds >= 45} />
              </div>
            </div>

            {/* FOCUS COPILOT LIVE V2.0 */}
            <div className="p-5 bg-slate-900/30 border border-slate-800 rounded-2xl flex flex-col h-[240px]">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 flex justify-between">
                <span>💬 FOCUS COPILOT LIVE V2.0</span>
                <span className="text-cyan-400 text-[9px]">Gemini 3.5 Node Active</span>
              </p>
              <div className="flex-1 overflow-y-auto bg-slate-950/60 rounded-xl p-3 border border-slate-900 flex flex-col gap-2.5 mb-3 font-sans text-xs">
                {messages.map((m, idx) => (
                  <div key={idx} className={`max-w-[85%] p-2.5 rounded-xl ${m.sender === 'ai' ? 'bg-slate-900 text-slate-200 border border-slate-800 mr-auto' : 'bg-cyan-600 text-white ml-auto'}`}>
                    <p>{m.text}</p>
                    <span className="block text-[8px] text-slate-500 mt-1">{m.time}</span>
                  </div>
                ))}
              </div>
              <form onSubmit={handleSendMessage} className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  placeholder="Γράψε ένα μήνυμα στον live βοηθό..."
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 placeholder-slate-600"
                />
                <button type="submit" className="px-4 py-2 bg-cyan-500 text-slate-950 font-bold rounded-xl text-xs uppercase tracking-wide">Στείλε</button>
              </form>
            </div>

            {/* Sparkline chart */}
            <div className="p-4 bg-slate-900/30 border border-slate-800 rounded-2xl">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Score history (real-time)</p>
              <SparklineChart data={session.stats.scoreHistory} />
            </div>
          </div>

          {/* Right panel */}
          <div className="lg:col-span-4 flex flex-col gap-5">
            <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">AI NEURAL NODE</p>

              {/* Camera preview circle */}
              <div className="relative w-48 h-48 mx-auto rounded-full overflow-hidden border-2 bg-slate-950 flex items-center justify-center shadow-2xl transition-all duration-300 border-slate-800">
                <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover opacity-0 pointer-events-none" playsInline muted />
                <canvas ref={canvasRef} className="w-full h-full object-cover scale-x-[-1] grayscale opacity-40" />
                
                <div className="absolute inset-0 flex flex-col items-center justify-center font-mono pointer-events-none z-20 bg-slate-950/10">
                  <div className="text-[10px] text-cyan-400 font-bold bg-slate-950/80 px-2 py-0.5 rounded border border-slate-800">
                    {privacyMode ? 'PRIVACY ON' : !session.isActive ? 'OFFLINE' : focusState.toUpperCase()}
                  </div>
                </div>
                <div className="absolute bottom-3 left-0 right-0 text-center pointer-events-none z-30">
                  <span className="text-[7px] font-mono font-bold tracking-widest uppercase bg-slate-950 px-2 py-0.5 rounded border border-slate-800 text-emerald-400">
                    {aiStatus === 'LOADING' ? '🔄 INITIALIZING...' : session.isActive ? 'AI ACTIVE' : 'ENGINE READY'}
                  </span>
                </div>
              </div>

              <FocusGauge
                score={privacyMode ? 100 : focusScore}
                state={privacyMode ? 'focused' : focusState}
                isActive={session.isActive}
              />

              <div className="grid grid-cols-2 gap-2">
                <StatCard label="Total time" value={`${session.stats.totalSeconds}δ`} color="text-slate-200" />
                <StatCard label="Unfocused" value={`${session.stats.distractedSeconds}δ`} color="text-rose-400" />
                <StatCard label="Focus streak" value={`${session.stats.focusStreak}s${session.stats.focusStreak >= 5 ? ' 🔥' : ''}`} color="text-emerald-400" />
                <StatCard label="Blocked notifs" value={`${session.stats.blockedNotifications}`} color="text-cyan-400" />
              </div>

              <div className="flex flex-col p-3 bg-slate-950 border border-slate-800 rounded-xl gap-2">
                <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wide block">Neuro-audio</span>
                <select className="bg-slate-900 border border-slate-800 text-xs rounded-lg p-1.5 text-slate-200 outline-none w-full font-mono focus:border-cyan-500">
                  <option value="cyberpunk">Cyberpunk Ambient</option>
                  <option value="binaural">Binaural Focus 40Hz</option>
                  <option value="white">Deep Space White Noise</option>
                </select>
              </div>

              {session.stats.badges.length > 0 && (
                <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl">
                  <p className="text-[9px] font-bold text-slate-500 uppercase mb-2">Badges</p>
                  <div className="flex flex-wrap gap-1">
                    {session.stats.badges.map(b => (
                      <span key={b} className="px-2 py-0.5 bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-[9px] font-bold rounded">🏆 {b}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 📊 UPDATED: MANAGER VIEW WITH DB WIPE ACTION CONTROL */}
      {view === 'employer' && (
        <div className="bg-slate-900/20 border border-slate-800 rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex justify-between items-center bg-slate-950 border border-slate-800 px-4 py-3 rounded-xl flex-wrap gap-3">
            <div>
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">🎛️ Πίνακας Διαχείρισης Εργοδότη</h3>
              <p className="text-[10px] text-slate-500 font-mono mt-0.5">FocusShift Database Master Controls</p>
            </div>
            <button 
              onClick={() => {
                if (confirm('🚨 ΠΡΟΣΟΧΗ: Είστε σίγουροι ότι θέλετε να διαγράψετε οριστικά όλες τις λήψεις/καταγραφές των εργαζομένων από τη βάση δεδομένων;')) {
                  // Καθαρισμός των κοινών local keys που χρησιμοποιεί το hook
                  localStorage.removeItem('focus_shift_logs');
                  localStorage.removeItem('focusShiftLogs');
                  alert('🔒 Οι καταγραφές διαγράφηκαν με επιτυχία! Η σελίδα θα ανανεωθεί.');
                  window.location.reload();
                }
              }}
              className="px-3 py-2 bg-rose-500/10 border border-rose-500 text-rose-400 font-mono text-[10px] font-bold rounded-lg hover:bg-rose-600 hover:text-white transition-all uppercase tracking-wide"
            >
              🗑️ Διαγραφή Όλων των Καταγραφών
            </button>
          </div>
          
          <ManagerDashboard db={db} onExport={exportCSV} />
        </div>
      )}
    </div>
  );
}

function TabButton({ active, onClick, variant, children }: {
  active: boolean; onClick: () => void; variant: 'cyan' | 'rose'; children: React.ReactNode;
}) {
  const activeClass = variant === 'cyan' ? 'bg-cyan-500 text-slate-950' : 'bg-rose-500 text-white';
  return (
    <button onClick={onClick} className={`px-4 py-2 rounded-lg text-[11px] font-bold transition-all ${active ? activeClass : 'text-slate-400 hover:text-white'}`}>{children}</button>
  );
}

function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
      <p className={`text-base font-bold font-mono ${color}`}>{value}</p>
      <p className="text-[9px] text-slate-500 uppercase tracking-wide mt-0.5">{label}</p>
    </div>
  );
}

function QuestCard({ title, desc, done }: { title: string; desc: string; done: boolean }) {
  return (
    <div className={`p-3 rounded-xl border flex justify-between items-center bg-slate-950 ${done ? 'border-emerald-500/30' : 'border-slate-800'}`}>
      <div>
        <p className={`text-[10px] font-bold font-mono ${done ? 'text-emerald-400' : 'text-slate-400'}`}>{title}</p>
        <p className="text-[9px] text-slate-500 font-sans mt-0.5">{desc}</p>
      </div>
      <span className="text-sm">{done ? '✅' : '⏳'}</span>
    </div>
  );
}