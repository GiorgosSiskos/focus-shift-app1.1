'use client';

interface SparklineChartProps {
  data: number[];
}

// ΠΡΟΣΟΧΗ: Πρέπει να γράφει ακριβώς "export function" στην αρχή!
export function SparklineChart({ data }: SparklineChartProps) {
  const points = data && data.length > 0 ? data : [50, 50, 50];

  const width = 500;
  const height = 50;
  const padding = 4;

  const max = Math.max(...points, 100);
  const min = Math.min(...points, 0);
  const range = max - min || 1;

  // Μετατροπή των τιμών του score σε συντεταγμένες SVG
  const svgPoints = points
    .map((val, index) => {
      const x = (index / (points.length - 1 || 1)) * (width - padding * 2) + padding;
      const y = height - ((val - min) / range) * (height - padding * 2) - padding;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div className="w-full bg-slate-950/40 border border-slate-800/80 rounded-xl p-3 flex items-center justify-center min-h-[60px]">
      {data && data.length > 1 ? (
        <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} className="overflow-visible">
          <polyline
            fill="none"
            stroke="#22d3ee" // Cyan χρώμα που ταιριάζει με το UI σου
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={svgPoints}
          />
        </svg>
      ) : (
        <span className="text-[10px] font-mono text-slate-600 uppercase tracking-wider animate-pulse">
          ⏳ Αναμονή για περισσότερα δεδομένα συνεδρίας...
        </span>
      )}
    </div>
  );
}