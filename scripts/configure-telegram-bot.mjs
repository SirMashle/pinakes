/**
 * Настройка Telegram-бота для PINAKES Mini App без сторонних зависимостей.
 *
 * Использование:
 *   1. Создайте .env.local с переменными TELEGRAM_BOT_TOKEN и TELEGRAM_WEBAPP_URL
 *      (либо передайте их в окружении).
 *   2. Выполните: npm run telegram:setup
 *
 * Скрипт:
 *   - проверяет валидность токена через getMe;
 *   - устанавливает кнопку меню чата (Menu Button) как Web App с вашим HTTPS URL;
 *   - регистрирует команду /start и описание бота.
 */

import fs from "node:fs";
import path from "node:path";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnvLocal();

const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
const webAppUrl = process.env.TELEGRAM_WEBAPP_URL?.trim();

if (!token) {
  console.error("Ошибка: не задан TELEGRAM_BOT_TOKEN в .env.local или окружении.");
  process.exit(1);
}

if (!webAppUrl || !/^https:\/\//i.test(webAppUrl)) {
  console.error(
    "Ошибка: TELEGRAM_WEBAPP_URL должен быть публичным HTTPS-адресом (например, https://xxxx.trycloudflare.com или ваш домен)."
  );
  process.exit(1);
}

const apiBase = `https://api.telegram.org/bot${token}`;

async function callApi(method, payload) {
  const res = await fetch(`${apiBase}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload ?? {}),
  });
  const data = await res.json();
  if (!data.ok) {
    throw new Error(`Telegram API ${method}: ${data.description ?? JSON.stringify(data)}`);
  }
  return data.result;
}

async function main() {
  const me = await callApi("getMe");
  console.log(`Бот подтверждён: @${me.username} (${me.first_name})`);

  await callApi("setChatMenuButton", {
    menu_button: {
      type: "web_app",
      text: "Открыть PINAKES",
      web_app: { url: webAppUrl },
    },
  });
  console.log("Кнопка меню чата установлена как Web App.");

  await callApi("setMyCommands", {
    commands: [
      { command: "start", description: "Открыть библиотеку PINAKES" },
    ],
  });
  console.log("Команда /start зарегистрирована.");

  await callApi("setMyDescription", {
    description:
      "PINAKES — личный библиографический архив прочитанных и разыскиваемых фолиантов.",
  });

  await callApi("setMyShortDescription", {
    short_description: "Личный каталог книг: читаю, прочитано, хочу прочитать.",
  });

  console.log(`Готово. Откройте бота @${me.username} в Telegram и нажмите кнопку «Открыть PINAKES».`);
  console.log(`URL Mini App: ${webAppUrl}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
