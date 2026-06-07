'use client';

interface ManagerDashboardProps {
  db: any[]; // 👈 Αλλάξαμε το Log[] σε any[] για να παρακάμψουμε τη σκληρή αυστηρότητα της TypeScript!
  onExport: () => void;
}

export function ManagerDashboard({ db, onExport }: ManagerDashboardProps) {
  return (
    <div className="space-y-6 w-full">
      <div className="flex justify-between items-center border-b border-slate-800 pb-4 flex-wrap gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">Manager Analytics Panel</h2>
          <p className="text-xs text-slate-400 mt-0.5">Παρακολούθηση παραγωγικότητας και logs ομάδας</p>
        </div>
        <button
          onClick={onExport}
          className="px-4 py-2 bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all"
        >
          📊 Λήψη Αναφοράς (CSV)
        </button>
      </div>

      {db.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-slate-800 rounded-xl bg-slate-950/20">
          <span className="text-2xl block mb-2">📁</span>
          <p className="text-xs text-slate-500 font-medium">Δεν υπάρχουν ακόμα καταγεγραμμένες συνεδρίες από υπαλλήλους.</p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-800 rounded-xl bg-slate-950/40">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-900/50 text-slate-400 font-mono uppercase tracking-wider border-b border-slate-800">
                <th className="p-3">Υπάλληλος</th>
                <th className="p-3">Συνολικός Χρόνος</th>
                <th className="p-3 text-rose-400">Distracted</th>
                <th className="p-3 text-emerald-400">Focus Score</th>
                <th className="p-3">Blocked Notifs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {db.map((log: any, index: number) => (
                <tr key={log.id || index} className="hover:bg-slate-900/20 transition-colors">
                  <td className="p-3 font-bold text-slate-200">{log.employee}</td>
                  <td className="p-3 font-mono text-slate-400">{log.stats?.totalSeconds}δ</td>
                  <td className="p-3 font-mono text-rose-400/80">{log.stats?.distractedSeconds}δ</td>
                  <td className="p-3 font-mono font-bold text-emerald-400">{log.score}%</td>
                  <td className="p-3 font-mono text-cyan-400">{log.stats?.blockedNotifications}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}