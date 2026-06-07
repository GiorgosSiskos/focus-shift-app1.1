'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { FocusState, SessionStats } from '../types';

const NOTIFICATIONS = [
  "Slack: Μήνυμα από Manager: 'Έχεις έτοιμο το report;'",
  'Email: Επείγουσα ειδοποίηση από Client',
  'Facebook: Ο Νίκος σχολίασε τη δημοσίευσή σου',
];

export function useSession(
  focusState: FocusState,
  focusScore: number,
  onBreakLock: () => void
) {
  const [isActive, setIsActive] = useState(false);
  const [stats, setStats] = useState<SessionStats>({
    totalSeconds: 0,
    distractedSeconds: 0,
    focusStreak: 0,
    blockedNotifications: 0,
    scoreHistory: [],
    badges: [],
  });
  const [notification, setNotification] = useState<string | null>(null);
  const [isBreakLocked, setIsBreakLocked] = useState(false);

  const mainInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const notifInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const notifTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fatigueCounter = useRef(0);

  const focusStateRef = useRef(focusState);
  const focusScoreRef = useRef(focusScore);

  useEffect(() => {
    focusStateRef.current = focusState;
    focusScoreRef.current = focusScore;
  }, [focusState, focusScore]);

  const addBadge = useCallback((badge: string) => {
    setStats(prev =>
      prev.badges.includes(badge) ? prev : { ...prev, badges: [...prev.badges, badge] }
    );
  }, []);

  const clearIntervals = useCallback(() => {
    if (mainInterval.current) clearInterval(mainInterval.current);
    if (notifInterval.current) clearInterval(notifInterval.current);
    if (notifTimeout.current) clearTimeout(notifTimeout.current);
  }, []);

  useEffect(() => {
    if (!isActive || isBreakLocked) return;

    mainInterval.current = setInterval(() => {
      const currentScore = focusScoreRef.current;
      const currentState = focusStateRef.current;

      setStats(prev => {
        const next = { ...prev };
        next.totalSeconds++;
        next.scoreHistory = [...next.scoreHistory.slice(-59), currentScore];

        if (currentState === 'focused') {
          next.focusStreak++;
          fatigueCounter.current = 0;
          if (next.focusStreak >= 10) addBadge('Deep Work Master');
        } else {
          next.focusStreak = 0;
        }

        if (currentState === 'distracted' || currentState === 'fatigued') {
          next.distractedSeconds++;
        }

        if (currentState === 'fatigued') {
          fatigueCounter.current++;
          if (fatigueCounter.current >= 10) {
            setIsBreakLocked(true);
            onBreakLock();
          }
        } else {
          fatigueCounter.current = 0;
        }

        return next;
      });
    }, 1000);

    return () => { if (mainInterval.current) clearInterval(mainInterval.current); };
  }, [isActive, isBreakLocked, addBadge, onBreakLock]);

  useEffect(() => {
    if (!isActive || isBreakLocked) return;

    notifInterval.current = setInterval(() => {
      const msg = NOTIFICATIONS[Math.floor(Math.random() * NOTIFICATIONS.length)];
      const currentState = focusStateRef.current;

      if (currentState === 'focused') {
        setStats(prev => {
          const next = { ...prev, blockedNotifications: prev.blockedNotifications + 1 };
          if (next.blockedNotifications >= 3) addBadge('Notification Shield');
          return next;
        });
      } else {
        setNotification(msg);
        notifTimeout.current = setTimeout(() => setNotification(null), 4500);
      }
    }, 7000);

    return () => { if (notifInterval.current) clearInterval(notifInterval.current); };
  }, [isActive, isBreakLocked, addBadge]);

  const start = useCallback(() => {
    setIsActive(true);
    fatigueCounter.current = 0;
  }, []);

  const stop = useCallback(() => {
    clearIntervals();
    setIsActive(false);
  }, [clearIntervals]);

  const reset = useCallback(() => {
    setStats({
      totalSeconds: 0,
      distractedSeconds: 0,
      focusStreak: 0,
      blockedNotifications: 0,
      scoreHistory: [],
      badges: [],
    });
    setIsBreakLocked(false);
    fatigueCounter.current = 0;
  }, []);

  const dismissBreak = useCallback(() => {
    setIsBreakLocked(false);
    fatigueCounter.current = 0;
  }, []);

  useEffect(() => () => clearIntervals(), [clearIntervals]);

  return { isActive, stats, notification, isBreakLocked, start, stop, reset, dismissBreak };
}