import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { validatePlan, formatPlan } from './date-plan.js';

const staticFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/script.js', ['script.js', 'text/javascript; charset=utf-8']],
  ['/date-plan.js', ['date-plan.js', 'text/javascript; charset=utf-8']],
]);

export function createApp({ env = process.env, telegramFetch = fetch } = {}) {
  const requests = new Map();
  const limits = new Map();
  function json(res, code, body) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  }
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, value] of limits) if (value.until < now) limits.delete(key);
    for (const [key, value] of requests) if (value.until < now) requests.delete(key);
  }, 60000);
  cleanup.unref();

  const app = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      if (path === '/api/invitations') {
        if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return json(res, 405, { error: 'Метод не поддерживается.' }); }
        if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return json(res, 403, { error: 'Запрос с другого сайта запрещён.' });
        if (!req.headers['content-type']?.startsWith('application/json')) return json(res, 415, { error: 'Ожидается JSON.' });
        if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return json(res, 503, { error: 'Отправка пока не настроена. Владелец сайта должен подключить Telegram-бота на сервере.' });
        const ip = env.TRUST_PROXY === '1' ? String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0].trim() : req.socket.remoteAddress;
        const now = Date.now();
        const limit = limits.get(ip);
        if (limit && limit.until > now && limit.count >= 10) return json(res, 429, { error: 'Слишком много попыток. Попробуй через несколько минут.' });
        limits.set(ip, limit?.until > now ? { ...limit, count: limit.count + 1 } : { count: 1, until: now + 300000 });
        const chunks = [];
        let bytes = 0;
        for await (const chunk of req) {
          bytes += chunk.length;
          if (bytes > 8192) return json(res, 413, { error: 'Слишком большой запрос.' });
          chunks.push(chunk);
        }
        let plan;
        try { plan = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return json(res, 400, { error: 'Некорректный запрос.' }); }
        const issue = validatePlan(plan);
        if (issue) return json(res, 400, { error: issue });
        if (typeof plan.requestId !== 'string' || !/^[a-z0-9-]{36}$/i.test(plan.requestId)) return json(res, 400, { error: 'Обнови страницу и попробуй ещё раз.' });
        const fingerprint = JSON.stringify([plan.activity, plan.venue, plan.date, plan.time, plan.instant, plan.timezone, plan.note]);
        const previous = requests.get(plan.requestId);
        if (previous && previous.fingerprint !== fingerprint) return json(res, 409, { error: 'Данные приглашения изменились. Обнови страницу.' });
        if (previous) { const result = await previous.pending; return json(res, result.code, result.body); }
        const pending = (async () => {
          try {
            const response = await telegramFetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(12000),
              body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: `Свиданию — да! ♡\n\n${formatPlan(plan)}` }),
            });
            const result = await response.json();
            if (!response.ok || result.ok !== true) {
              requests.delete(plan.requestId);
              return { code: 502, body: { error: 'Telegram не принял сообщение. Проверь, что бот запущен и подключён к нужному чату, затем попробуй ещё раз.' } };
            }
            return { code: 200, body: { ok: true } };
          } catch {
            // Delivery may have happened before a timeout. Retain the result to avoid duplicate messages.
            return { code: 504, body: { error: 'Не удалось подтвердить доставку. Проверь Telegram перед новой отправкой; для повтора измени план или обнови страницу.' } };
          }
        })();
        requests.set(plan.requestId, { fingerprint, pending, until: now + 86400000 });
        const result = await pending;
        return json(res, result.code, result.body);
      }
      const file = staticFiles.get(path);
      if (!file || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(404); return res.end('Not found'); }
      const content = await readFile(new URL(file[0], import.meta.url));
      res.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch { if (!res.headersSent) json(res, 500, { error: 'Ошибка сервера. Попробуй ещё раз.' }); else res.end(); }
  });
  app.on('close', () => clearInterval(cleanup));
  app.requestTimeout = 30000;
  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 3000);
  createApp().listen(port, '0.0.0.0', () => {
    console.log(`Local: http://localhost:${port}`);
    if (!process.env.TELEGRAM_BOT_TOKEN || !process.env.TELEGRAM_CHAT_ID) console.log('Telegram: set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID to enable delivery.');
  });
}
