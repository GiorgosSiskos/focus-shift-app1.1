'use client';
import { useState, useEffect } from 'react';

export function useDatabase() {
  const [db, setDb] = useState<any[]>([]);

  // Φόρτωση δεδομένων από το localStorage κατά την εκκίνηση
  useEffect(() => {
    const saved = localStorage.getItem('focus_shift_logs');
    if (saved) {
      try {
        setDb(JSON.parse(saved));
      } catch (e) {
        console.error('Error loading DB logs:', e);
      }
    }
  }, []);

  // Προσθήκη νέου log συνεδρίας
  const addLog = (employee: string, stats: any, score: number) => {
    const newLog = {
      id: Date.now().toString(),
      employee,
      timestamp: new Date().toLocaleString('el-GR'),
      stats: {
        totalSeconds: stats.totalSeconds,
        distractedSeconds: stats.distractedSeconds,
        focusStreak: stats.focusStreak,
        blockedNotifications: stats.blockedNotifications,
      },
      score,
    };
    const updatedDb = [...db, newLog];
    setDb(updatedDb);
    localStorage.setItem('focus_shift_logs', JSON.stringify(updatedDb));
  };

  // Εξαγωγή των δεδομένων σε αρχείο CSV
  const exportCSV = () => {
    if (db.length === 0) {
      alert('Δεν υπάρχουν δεδομένα για εξαγωγή.');
      return;
    }

    const headers = ['ID', 'Υπάλληλος', 'Ημερομηνία', 'Συνολικός Χρόνος (sec)', 'Χρόνος Απόσπασης (sec)', 'Focus Score', 'Μπλοκαρισμένες Ειδοποιήσεις'];
    const rows = db.map(log => [
      log.id,
      log.employee,
      log.timestamp,
      log.stats?.totalSeconds || 0,
      log.stats?.distractedSeconds || 0,
      log.score || 0,
      log.stats?.blockedNotifications || 0
    ]);

    const csvContent = "\uFEFF" + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `focus_shift_report_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return { db, addLog, exportCSV };
}