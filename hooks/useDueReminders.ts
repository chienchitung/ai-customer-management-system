import { expiringProducts } from '../lib/products';
import { useEffect } from 'react';
import { Customer } from '../types';
import { buildWorkList } from '../lib/insights';
import { todayISO } from '../lib/dates';

const LAST_NOTIFIED_KEY = 'aicms.reminder.lastNotified';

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
      document.title = due.length ? `(${due.length}) Pulse CRM` : 'Pulse CRM';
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
};
