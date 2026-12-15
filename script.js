import { validatePlan, formatPlan } from './date-plan.js';

const themeInputs = [...document.querySelectorAll('input[name="theme"]')];
const themeColors = {porcelain: '#edf2fa', sage: '#edf2ee', lavender: '#efedf8', apricot: '#fbefe5', cherry: '#f6eff1', ocean: '#e8f3f5', sand: '#f3efe3', midnight: '#181f32', plum: '#261d2e', graphite: '#222625'};
function applyTheme(theme) {
  if (!Object.hasOwn(themeColors, theme)) return;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = themeColors[theme];
  themeInputs.forEach(input => { input.checked = input.value === theme; });
  document.querySelector('#theme-name').textContent = themeInputs.find(input => input.checked).closest('label').querySelector('.palette-name').textContent;
}
try {
  const saved = document.querySelector('.palette-picker').hidden ? null : localStorage.getItem('date-theme');
  applyTheme(Object.hasOwn(themeColors, saved) ? saved : 'lavender');
} catch { applyTheme('lavender'); }
themeInputs.forEach(input => input.addEventListener('change', () => {
  if (!input.checked) return;
  applyTheme(input.value);
  try { localStorage.setItem('date-theme', input.value); } catch { /* Themes also work without storage. */ }
}));

const noButton = document.querySelector('#no');
const yesButton = document.querySelector('#yes');
const hint = document.querySelector('#hint');
let escapes = 0;
let escapeAnimation = null;
let noPlaceholder = null;
const hints = ['Ой. У «Нет», кажется, другие планы.', 'Ладно, признаюсь: я болею за «Да» ♡', 'Это не баг. Это бабочки в кнопке.', 'Уговорить кнопку сложнее, чем выбрать кафе.'];

function escapeButton() {
  if (escapeAnimation) return;
  // Read geometry before changing the hint or removing the button from the row.
  const current = noButton.getBoundingClientRect();
  const { width, height } = current;
  const maxX = Math.max(12, window.innerWidth - width - 12);
  const maxY = Math.max(12, window.innerHeight - height - 12);
  const yesRect = yesButton.getBoundingClientRect();
  let x = 12, y = 12;
  for (let attempt = 0; attempt < 30; attempt++) {
    x = 12 + Math.random() * Math.max(0, maxX - 12);
    y = 12 + Math.random() * Math.max(0, maxY - 12);
    const overlapsYes = x < yesRect.right + 20 && x + width > yesRect.left - 20 && y < yesRect.bottom + 20 && y + height > yesRect.top - 20;
    if (!overlapsYes && Math.hypot(x - current.left, y - current.top) > 110) break;
  }
  if (!noPlaceholder) {
    noPlaceholder = document.createElement('span');
    noPlaceholder.setAttribute('aria-hidden', 'true');
    noPlaceholder.style.width = `${width}px`;
    noPlaceholder.style.height = `${height}px`;
    noPlaceholder.style.flexShrink = '0';
    noButton.before(noPlaceholder);
  }
  noButton.style.left = `${x}px`;
  noButton.style.top = `${y}px`;
  noButton.classList.add('escaping');
  escapes += 1;
  hint.textContent = hints[Math.min(escapes - 1, hints.length - 1)];
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    // Animate the compositor transform from the visible position, including on first hover.
    escapeAnimation = noButton.animate([
      { transform: `translate(${current.left - x}px, ${current.top - y}px)` },
      { transform: 'translate(0, 0)' },
    ], { duration: 260, easing: 'cubic-bezier(.2,.7,.3,1)' });
    escapeAnimation.onfinish = () => { escapeAnimation = null; };
  }
}
noButton.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') escapeButton(); });
noButton.addEventListener('click', escapeButton);
function resetNoButton() {
  escapeAnimation?.cancel();
  escapeAnimation = null;
  noPlaceholder?.remove();
  noPlaceholder = null;
  noButton.classList.remove('escaping');
  noButton.style.removeProperty('left');
  noButton.style.removeProperty('top');
}
window.addEventListener('resize', resetNoButton);

function celebrate() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const container = document.querySelector('#confetti');
  for (let i = 0; i < 45; i++) {
    const heart = document.createElement('span');
    heart.className = 'confetti-heart';
    heart.textContent = ['♡', '♥', '✧'][i % 3];
    heart.style.left = `${Math.random() * 100}%`;
    heart.style.fontSize = `${14 + Math.random() * 21}px`;
    heart.style.setProperty('--duration', `${3 + Math.random() * 3}s`);
    heart.style.setProperty('--drift', `${Math.random() * 180 - 90}px`);
    heart.style.animationDelay = `${Math.random() * 1.5}s`;
    heart.addEventListener('animationend', () => heart.remove(), { once: true });
    container.append(heart);
  }
}
yesButton.addEventListener('click', () => {
  document.body.classList.add('planning');
  updateDateMinimum();
  document.querySelector('#invite-content').hidden = true;
  document.querySelector('#success-content').hidden = false;
  document.querySelector('#success-title').focus({ preventScroll: true });
  celebrate();
});
document.querySelector('#again').addEventListener('click', () => {
  document.body.classList.remove('planning');
  document.querySelector('#success-content').hidden = true;
  document.querySelector('#invite-content').hidden = false;
  resetNoButton();
  escapes = 0;
  hint.textContent = 'P.S. «Нет» сегодня немного стесняется.';
  yesButton.focus({ preventScroll: true });
});

const form = document.querySelector('#date-form');
const dateInput = document.querySelector('#date');
const timeInput = document.querySelector('#time');
const venueInput = document.querySelector('#venue');
const error = document.querySelector('#form-error');
const status = document.querySelector('#share-status');
const submit = document.querySelector('#send-plan');
const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
document.querySelector('#timezone-note').textContent = `Часовой пояс: ${timezone.replaceAll('_', ' ')}.`;
let lastPayload = '';
let requestId = '';

function updateDateMinimum() {
  const now = new Date();
  dateInput.min = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
updateDateMinimum();

function getPlan() {
  const data = Object.fromEntries(new FormData(form));
  const local = new Date(`${data.date}T${data.time}`);
  return { ...data, venue: data.venue.trim(), note: data.note.trim(), timezone, instant: Number.isFinite(local.getTime()) ? local.toISOString() : '' };
}

function updatePreview() {
  updateDateMinimum();
  error.hidden = true;
  status.textContent = '';
  venueInput.setCustomValidity('');
  timeInput.setCustomValidity('');
  const plan = getPlan();
  const issue = validatePlan(plan);
  document.querySelector('#plan-summary').textContent = issue
    ? `${plan.activity}${plan.venue ? ` · ${plan.venue}` : ''}\n${plan.date && plan.time ? `${plan.date} · ${plan.time}` : 'Осталось выбрать место, дату и время'}`
    : formatPlan(plan);
}
form.addEventListener('input', updatePreview);
form.addEventListener('change', updatePreview);
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const plan = getPlan();
  const issue = validatePlan(plan);
  if (issue) {
    error.textContent = issue;
    error.hidden = false;
    return;
  }
  const serialized = JSON.stringify(plan);
  if (serialized !== lastPayload) {
    requestId = crypto.randomUUID();
    lastPayload = serialized;
  }
  submit.disabled = true;
  document.querySelector('#again').disabled = true;
  error.hidden = true;
  status.textContent = 'Отправляем…';
  try {
    const response = await fetch('/api/invitations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...plan, requestId }), signal: AbortSignal.timeout(20000),
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || 'Не удалось отправить приглашение. Попробуй ещё раз.');
    status.textContent = 'План отправлен. До встречи ♡';
    celebrate();
  } catch (failure) {
    status.textContent = '';
    error.textContent = failure.name === 'TimeoutError'
      ? 'Ответ задерживается. Проверь Telegram перед повторной отправкой.'
      : failure instanceof TypeError || failure instanceof SyntaxError
        ? 'Не удалось связаться с сервером. Проверь подключение и попробуй ещё раз.'
        : failure.message;
    error.hidden = false;
  } finally {
    submit.disabled = false;
    document.querySelector('#again').disabled = false;
  }
});
