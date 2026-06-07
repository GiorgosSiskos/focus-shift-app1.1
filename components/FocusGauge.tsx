'use client';

interface FocusGaugeProps {
  score: number;
  state: 'focused' | 'distracted' | 'fatigued' | 'idle'; // 👈 Προσθέσαμε το 'idle' εδώ για να λυθεί το σφάλμα!
  isActive: boolean;
}

export function FocusGauge({ score, state, isActive }: FocusGaugeProps) {
  const getColor = () => {
    // Αν ο server είναι κλειστός ή είμαστε σε κατάσταση idle, δείξε ουδέτερο γκρίζο στυλ
    if (!isActive || state === 'idle') return 'text-slate-600 border-slate-800';
    if (state === 'focused') return 'text-emerald-400 border-emerald-500/30';
    if (state === 'distracted') return 'text-rose-400 border-rose-500/30';
    return 'text-amber-400 border-amber-500/30';
  };

  const getStatusText = () => {
    if (!isActive) return 'OFFLINE';
    if (state === 'idle') return 'IDLE'; // 👈 Τι θα γράφει στην οθόνη όταν είναι idle
    if (state === 'focused') return 'FOCUSING';
    if (state === 'distracted') return 'DISTRACTED';
    return 'FATIGUED';
  };

  return (
    <div className={`p-6 border rounded-xl bg-slate-950/50 text-center transition-all duration-300 ${getColor()}`}>
      <div className="text-3xl font-mono font-bold tracking-tight mb-1">
        {isActive && state !== 'idle' ? `${score}%` : '--'}
      </div>
      <div className="text-[10px] font-bold tracking-widest font-mono uppercase">
        {getStatusText()}
      </div>
    </div>
  );
}