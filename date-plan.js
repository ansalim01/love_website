export const ACTIVITIES = ['Кофе и разговоры', 'Ужин вдвоём', 'Прогулка', 'Кино'];

export function validatePlan(plan, now = Date.now()) {
  if (!plan || !ACTIVITIES.includes(plan.activity)) return 'Выбери, как проведём время.';
  if (typeof plan.venue !== 'string' || !plan.venue.trim() || plan.venue.length > 160) return 'Укажи место встречи (до 160 символов).';
  if (typeof plan.note !== 'string' || plan.note.length > 400) return 'Пожелание должно быть не длиннее 400 символов.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(plan.date) || !/^\d{2}:\d{2}$/.test(plan.time)) return 'Выбери дату и время встречи.';
  const instant = new Date(plan.instant);
  if (!Number.isFinite(instant.getTime()) || instant.getTime() <= now) return 'Выбери дату и время в будущем.';
  try {
    if (typeof plan.timezone !== 'string' || plan.timezone.length > 80) throw new Error();
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
      timeZone: plan.timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(instant).map(part => [part.type, part.value]));
    if (`${parts.year}-${parts.month}-${parts.day}` !== plan.date || `${parts.hour}:${parts.minute}` !== plan.time) return 'Проверь дату и время: такого времени нет в выбранном часовом поясе.';
  } catch { return 'Не удалось определить часовой пояс. Проверь настройки устройства.'; }
  return '';
}

export function formatPlan(plan) {
  const date = new Intl.DateTimeFormat('ru-RU', {
    timeZone: plan.timezone, day: 'numeric', month: 'long', year: 'numeric', weekday: 'long',
  }).format(new Date(plan.instant));
  return `${plan.activity}\nМесто: ${plan.venue.trim()}\nКогда: ${date}, ${plan.time}\nЧасовой пояс: ${plan.timezone}${plan.note.trim() ? `\n\n${plan.note.trim()}` : ''}`;
}
