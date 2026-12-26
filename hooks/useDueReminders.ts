import { meetingDate, upcomingMeetings } from '../lib/meetings';
import { expiringProducts } from '../lib/products';
import { useEffect } from 'react';
import { Customer } from '../types';
import { buildWorkList } from '../lib/insights';
import { todayISO } from '../lib/dates';

const LAST_NOTIFIED_KEY = 'aicms.reminder.lastNotified';
const MEETINGS_NOTIFIED_KEY = 'aicms.reminder.meetings';
const MEETING_LEAD_MINUTES = 15;

export const notificationsSupported = () => typeof window !== 'undefined' && 'Notification' in window;

/**
 * Due-date reminders without a server:
 * - the tab title shows how many follow-ups are due today or overdue;
 * - if enabled and permitted, one desktop notification per day lists them.
 */
export const useDueReminders = (customers: Customer[], enabled: boolean, language: 'en' | 'zh', onOpenToday: () => void, loaded: boolean) => {
  useEffect(() => {
    if (!loaded) return;
    const check = () => {
      const due = buildWorkList(customers, todayISO()).filter(i => i.kind === 'overdue' || i.kind === 'dueToday');
      document.title = due.length ? `(${due.length}) PulseCRM AI` : 'PulseCRM AI';
      const today = todayISO();
      const ending = expiringProducts(customers, today, 7).filter(p => p.days >= 0);
      if (!enabled || (!due.length && !ending.length) || !notificationsSupported() || Notification.permission !== 'granted') return;
      try { if (localStorage.getItem(LAST_NOTIFIED_KEY) === today) return; localStorage.setItem(LAST_NOTIFIED_KEY, today); } catch { return; }
      const zh = language === 'zh';
      const names = due.slice(0, 3).map(i => i.customer.name).join('、');
      const title = [
        due.length && (zh ? `今天有 ${due.length} 件跟進待處理` : `${due.length} follow-ups need attention today`),
        ending.length && (zh ? `${ending.length} 項產品 7 天內到期` : `${ending.length} products expire within 7 days`),
      ].filter(Boolean).join(zh ? '，' : ', ');
      const body = [
        due.length > 3 ? `${names}${zh ? ' 等' : ' and more'}` : names,
        ending.slice(0, 3).map(p => `${p.product.name} (${p.customer.name})`).join('、'),
      ].filter(Boolean).join('\n');
      const n = new Notification(title, { body, tag: 'pulse-due-reminder' });
      n.onclick = () => { window.focus(); onOpenToday(); n.close(); };
    };
    check();
    // Re-check hourly so a tab left open still reminds the next morning.
    const timer = setInterval(check, 3600_000);
    return () => clearInterval(timer);
  }, [customers, enabled, language, onOpenToday, loaded]);

  // A reminder shortly before each meeting, once per meeting time, while the page is open.
  useEffect(() => {
    if (!loaded || !enabled || !notificationsSupported()) return;
    const check = () => {
      if (Notification.permission !== 'granted') return;
      const now = Date.now();
      for (const { customer, meeting } of upcomingMeetings(customers)) {
        const minutes = Math.round((meetingDate(meeting).getTime() - now) / 60_000);
        if (minutes < 0 || minutes > MEETING_LEAD_MINUTES) continue;
        const mark = `${meeting.id} ${meeting.date} ${meeting.start}`;
        try {
          const told: string[] = JSON.parse(localStorage.getItem(MEETINGS_NOTIFIED_KEY) ?? '[]');
          if (told.includes(mark)) continue;
          localStorage.setItem(MEETINGS_NOTIFIED_KEY, JSON.stringify([...told, mark].slice(-50)));
        } catch { return; }
        const n = new Notification(`${meeting.start} ${meeting.title}`, { body: [customer.name, meeting.location].filter(Boolean).join(' · '), tag: meeting.id });
        n.onclick = () => { window.focus(); onOpenToday(); n.close(); };
      }
    };
    check();
    const timer = setInterval(check, 30_000);
    return () => clearInterval(timer);
  }, [customers, enabled, onOpenToday, loaded]);
};
