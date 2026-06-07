export type FocusState = 'idle' | 'focused' | 'distracted' | 'fatigued';

export interface EmployeeLog {
  id: string;
  name: string;
  date: string;
  totalTime: string;
  unfocusedTime: string;
  avgScore: number;
  status: 'High Productivity' | 'High Distraction' | 'Heavy Fatigue';
  badges: string[];
}

export interface SessionStats {
  totalSeconds: number;
  distractedSeconds: number;
  focusStreak: number;
  blockedNotifications: number;
  scoreHistory: number[];
  badges: string[];
}
export {};