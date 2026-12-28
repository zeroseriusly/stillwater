import { Capacitor, registerPlugin } from '@capacitor/core';
import {
  DEFAULT_NOTIFICATION_SETTINGS,
  type StillwaterData,
} from '../types/models';
import { formatMoney } from '../utils/currency';
import { getFirstOpenStep } from '../utils/stepTree';
import { computeDebtCycleInfo, getCreditCardNextDates } from './financeStats';

export interface ScheduledReminder {
  id: number;
  title: string;
  body: string;
  triggerAtMillis: number;
}

interface StillwaterNotificationsPlugin {
  checkPermission(): Promise<{ granted: boolean }>;
  requestPermission(): Promise<{ granted: boolean }>;
  scheduleReminders(options: { items: ScheduledReminder[] }): Promise<{ scheduled: number }>;
  cancelAll(): Promise<{ cancelled: boolean }>;
  sendTestNotification(options: { title: string; body: string }): Promise<{ sent: boolean }>;
}

const StillwaterNotifications =
  registerPlugin<StillwaterNotificationsPlugin>('StillwaterNotifications');

const MAX_SCHEDULED = 24;

function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

function parseReminderTime(raw?: string): { hour: number; minute: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec((raw ?? '').trim());
  if (!match) return { hour: 9, minute: 0 };
  const hour = Math.min(23, Math.max(0, Number(match[1])));
  const minute = Math.min(59, Math.max(0, Number(match[2])));
  return { hour, minute };
}

function localTimestampForIsoDate(
  isoDate: string,
  dayOffset: number,
  hour: number,
  minute: number
): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const [, ys, ms, ds] = match;
  const dt = new Date(Number(ys), Number(ms) - 1, Number(ds) + dayOffset, hour, minute, 0, 0);
  const msVal = dt.getTime();
  return Number.isFinite(msVal) ? msVal : null;
}

/**
 * Pure planner creating upcoming calm notifications (payments + daily gentle next step).
 */
export function buildReminderPlan(
  data: StillwaterData,
  now: Date = new Date()
): ScheduledReminder[] {
  const cfg = {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...(data.settings.notifications ?? {}),
  };
  if (!cfg.enabled) return [];

  const nowMs = now.getTime();
  const maxFutureMs = nowMs + 14 * 24 * 60 * 60 * 1000;
  const { hour, minute } = parseReminderTime(cfg.reminderTime);
  const raw: Array<{ title: string; body: string; triggerAtMillis: number }> = [];

  if (cfg.paymentReminders) {
    const currency = data.finance.currency;

    for (const bill of data.finance.bills) {
      if (!bill.active || bill.frequency !== 'prepaid' || !bill.nextDueDate) continue;
      const beforeTs = localTimestampForIsoDate(bill.nextDueDate, -1, hour, minute);
      if (beforeTs && beforeTs > nowMs && beforeTs <= maxFutureMs) {
        raw.push({
          title: 'Stillwater · Recharge tomorrow',
          body: `${bill.name} (${formatMoney(bill.amount, currency)}) is due tomorrow.`,
          triggerAtMillis: beforeTs,
        });
      }
      const dueTs = localTimestampForIsoDate(bill.nextDueDate, 0, hour, minute);
      if (dueTs && dueTs > nowMs && dueTs <= maxFutureMs) {
        raw.push({
          title: 'Stillwater · Recharge due today',
          body: `${bill.name} (${formatMoney(bill.amount, currency)}) is due today.`,
          triggerAtMillis: dueTs,
        });
      }
    }

    for (const debt of data.finance.debts) {
      if ((Number(debt.balance) || 0) <= 0 || !debt.nextDueDate) continue;
      const info = computeDebtCycleInfo(debt);
      const amtText =
        info.cyclePayment > 0 ? ` (${formatMoney(Math.round(info.cyclePayment), currency)})` : '';
      const label = info.repaymentType === 'flexible_principal' ? 'interest' : 'payment';

      const beforeTs = localTimestampForIsoDate(debt.nextDueDate, -1, hour, minute);
      if (beforeTs && beforeTs > nowMs && beforeTs <= maxFutureMs) {
        raw.push({
          title: `Stillwater · Loan ${label} tomorrow`,
          body: `${debt.name}${amtText} is due tomorrow.`,
          triggerAtMillis: beforeTs,
        });
      }
      const dueTs = localTimestampForIsoDate(debt.nextDueDate, 0, hour, minute);
      if (dueTs && dueTs > nowMs && dueTs <= maxFutureMs) {
        raw.push({
          title: `Stillwater · Loan ${label} due today`,
          body: `${debt.name}${amtText} is due today.`,
          triggerAtMillis: dueTs,
        });
      }
    }

    for (const card of data.finance.creditCards ?? []) {
      const dates = getCreditCardNextDates(card, now);
      const stmtTs = localTimestampForIsoDate(dates.nextStatementDate, 0, hour, minute);
      if (stmtTs && stmtTs > nowMs && stmtTs <= maxFutureMs) {
        raw.push({
          title: `Stillwater · ${card.name} statement out`,
          body: `Check your bank message and enter this month's total bill for ${card.name}.`,
          triggerAtMillis: stmtTs,
        });
      }

      if (!card.billPaid) {
        const amtText =
          card.currentBillAmount > 0
            ? ` (${formatMoney(card.currentBillAmount, currency)})`
            : '';
        for (const [offset, whenLabel] of [
          [-3, 'due in 3 days'],
          [-1, 'due tomorrow'],
          [0, 'due today'],
        ] as Array<[number, string]>) {
          const ts = localTimestampForIsoDate(dates.nextDueDate, offset, hour, minute);
          if (ts && ts > nowMs && ts <= maxFutureMs) {
            raw.push({
              title: `Stillwater · ${card.name} bill ${whenLabel}`,
              body: `${card.name}${amtText} is ${whenLabel}.`,
              triggerAtMillis: ts,
            });
          }
        }
      }
    }
  }

  if (cfg.dailyTaskNudge) {
    const focusedGoals = data.goals.filter((g) => g.status === 'active' && g.focused);
    let nextStepText: string | null = null;
    for (const g of focusedGoals) {
      const open = getFirstOpenStep(g.steps);
      if (open) {
        nextStepText = `${open.text} (${g.title})`;
        break;
      }
    }

    if (nextStepText) {
      for (let d = 0; d < 7; d++) {
        const dt = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() + d,
          hour,
          minute,
          0,
          0
        );
        const ts = dt.getTime();
        if (ts > nowMs && ts <= maxFutureMs) {
          raw.push({
            title: 'Stillwater · One tiny step',
            body: nextStepText,
            triggerAtMillis: ts,
          });
        }
      }
    }
  }

  raw.sort((a, b) => a.triggerAtMillis - b.triggerAtMillis);
  return raw.slice(0, MAX_SCHEDULED).map((item, idx) => ({
    id: 1001 + idx,
    ...item,
  }));
}

export async function checkNotificationPermission(): Promise<boolean> {
  if (isNativeAndroid()) {
    const res = await StillwaterNotifications.checkPermission();
    return Boolean(res.granted);
  }
  if (typeof Notification !== 'undefined') {
    return Notification.permission === 'granted';
  }
  return false;
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (isNativeAndroid()) {
    const res = await StillwaterNotifications.requestPermission();
    return Boolean(res.granted);
  }
  if (typeof Notification !== 'undefined') {
    if (Notification.permission === 'granted') return true;
    const perm = await Notification.requestPermission();
    return perm === 'granted';
  }
  return false;
}

export async function syncScheduledReminders(data: StillwaterData): Promise<number> {
  const plan = buildReminderPlan(data);
  if (isNativeAndroid()) {
    if (plan.length === 0) {
      await StillwaterNotifications.cancelAll();
      return 0;
    }
    const res = await StillwaterNotifications.scheduleReminders({ items: plan });
    return res.scheduled;
  }
  return plan.length;
}

export async function sendTestReminder(): Promise<{ ok: boolean; message: string }> {
  const title = 'Stillwater · Calm reminder';
  const body = 'Notifications are active. Just one small step at a time.';

  if (isNativeAndroid()) {
    const granted = await requestNotificationPermission();
    if (!granted) {
      return { ok: false, message: 'Notification permission is turned off in Android settings.' };
    }
    await StillwaterNotifications.sendTestNotification({ title, body });
    return { ok: true, message: 'Test notification sent.' };
  }

  if (typeof Notification !== 'undefined') {
    const granted = await requestNotificationPermission();
    if (!granted) {
      return { ok: false, message: 'Browser notifications are blocked.' };
    }
    new Notification(title, { body });
    return { ok: true, message: 'Test notification sent.' };
  }

  return { ok: false, message: 'Notifications are not supported on this browser.' };
}
