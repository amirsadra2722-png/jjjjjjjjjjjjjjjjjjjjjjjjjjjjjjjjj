const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: number | string): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function formatMeetClock(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    return toPersianDigits(`${h}:${m}`);
  }
}

export function formatMeetHeaderDate(date: Date = new Date()): string {
  try {
    const time = formatMeetClock(date);
    const dayDate = new Intl.DateTimeFormat('fa-IR', {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
    }).format(date);
    return `${time} • ${dayDate}`;
  } catch {
    return formatMeetClock(date);
  }
}

export function formatChatTimestamp(ts: number): string {
  return formatMeetClock(new Date(ts));
}

export function getInitialChar(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'ک';
  return trimmed.slice(0, 1).toUpperCase();
}
