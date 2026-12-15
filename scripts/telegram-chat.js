const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('Укажи TELEGRAM_BOT_TOKEN в .env или переменных окружения.');
  process.exitCode = 1;
} else {
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/getUpdates`, { signal: AbortSignal.timeout(15000) });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error();
    const chats = new Map();
    for (const update of result.result) {
      const chat = (update.message || update.channel_post || update.my_chat_member)?.chat;
      if (chat) chats.set(chat.id, chat.title || chat.first_name || chat.username || chat.type);
    }
    if (!chats.size) console.log('Сообщений пока нет. Открой своего бота, нажми Start, отправь ему сообщение и запусти команду ещё раз. При активном webhook используй известный chat_id.');
    for (const [id, name] of chats) console.log(`${name}: TELEGRAM_CHAT_ID=${id}`);
  } catch {
    console.error('Не удалось получить чаты. Проверь токен, подключение и отсутствие активного webhook у бота.');
    process.exitCode = 1;
  }
}
