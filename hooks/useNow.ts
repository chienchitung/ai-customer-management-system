import { useEffect, useState } from 'react';
import { todayISO } from '../lib/dates';
import { nowHHMM } from '../lib/meetings';

/** The current day and minute, kept up to date while the page stays open. */
export const useNow = () => {
  const [now, setNow] = useState(() => ({ today: todayISO(), time: nowHHMM() }));
  useEffect(() => {
    const timer = setInterval(() => {
      const next = { today: todayISO(), time: nowHHMM() };
      setNow(prev => (prev.today === next.today && prev.time === next.time ? prev : next));
    }, 10_000);
    return () => clearInterval(timer);
  }, []);
  return now;
};
