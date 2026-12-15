const noButton = document.querySelector('#no');
const yesButton = document.querySelector('#yes');
const hint = document.querySelector('#hint');
let escapes = 0;
const hints = ['Ой, кажется, кнопка немного стесняется…', 'Она тоже хочет, чтобы ты согласилась ♡', 'Обещаю: будет очень уютно', 'Ладно, я подожду твоё «Да» ♡'];

function escapeButton() {
  escapes += 1;
  hint.textContent = hints[Math.min(escapes - 1, hints.length - 1)];
  const width = noButton.offsetWidth;
  const height = noButton.offsetHeight;
  const maxX = Math.max(12, window.innerWidth - width - 12);
  const maxY = Math.max(12, window.innerHeight - height - 12);
  const yesRect = yesButton.getBoundingClientRect();
  const current = noButton.getBoundingClientRect();
  let x = 12, y = 12;
  for (let attempt = 0; attempt < 30; attempt++) {
    x = 12 + Math.random() * Math.max(0, maxX - 12);
    y = 12 + Math.random() * Math.max(0, maxY - 12);
    const overlapsYes = x < yesRect.right + 20 && x + width > yesRect.left - 20 && y < yesRect.bottom + 20 && y + height > yesRect.top - 20;
    if (!overlapsYes && Math.hypot(x - current.left, y - current.top) > 110) break;
  }
  noButton.classList.add('escaping');
  noButton.style.left = `${x}px`;
  noButton.style.top = `${y}px`;
}
noButton.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') escapeButton(); });
noButton.addEventListener('click', escapeButton);
window.addEventListener('resize', () => {
  noButton.classList.remove('escaping');
  noButton.style.removeProperty('left');
  noButton.style.removeProperty('top');
});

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
  document.querySelector('#invite-content').hidden = true;
  document.querySelector('#success-content').hidden = false;
  document.querySelector('#success-title').focus({ preventScroll: true });
  celebrate();
});
document.querySelector('#again').addEventListener('click', () => {
  document.querySelector('#success-content').hidden = true;
  document.querySelector('#invite-content').hidden = false;
  noButton.classList.remove('escaping');
  noButton.style.cssText = '';
  escapes = 0;
  hint.textContent = 'Мне кажется, ответ уже в твоём сердце';
  yesButton.focus({ preventScroll: true });
});
