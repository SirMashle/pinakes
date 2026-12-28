import crypto from "node:crypto";
import type { NextRequest } from "next/server";

export interface CustodianIdentity {
  ownerId: string;
  displayName: string;
  mode: "telegram_verified" | "telegram_unverified_dev" | "standalone_pwa";
  telegramUserId?: number;
}

interface TelegramInitUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
}

/**
 * Validates Telegram WebApp initData using HMAC-SHA256 per Telegram Bot API spec.
 */
export function verifyTelegramInitData(initDataRaw: string, botToken: string): TelegramInitUser | null {
  const params = new URLSearchParams(initDataRaw);
  const hash = params.get("hash");
  if (!hash) return null;

  const pairs: string[] = [];
  params.forEach((value, key) => {
    if (key !== "hash") {
      pairs.push(`${key}=${value}`);
    }
  });
  pairs.sort();
  const dataCheckString = pairs.join("\n");

  const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const computedHash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

  const hashBuf = Buffer.from(hash, "hex");
  const computedBuf = Buffer.from(computedHash, "hex");
  if (hashBuf.length !== computedBuf.length || !crypto.timingSafeEqual(hashBuf, computedBuf)) {
    return null;
  }

  const userRaw = params.get("user");
  if (!userRaw) return null;
  try {
    const parsed = JSON.parse(userRaw) as TelegramInitUser;
    return typeof parsed?.id === "number" ? parsed : null;
  } catch {
    return null;
  }
}

export function extractUnverifiedTelegramUser(initDataRaw: string): TelegramInitUser | null {
  try {
    const params = new URLSearchParams(initDataRaw);
    const userRaw = params.get("user");
    if (!userRaw) return null;
    const parsed = JSON.parse(userRaw) as TelegramInitUser;
    return typeof parsed?.id === "number" ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Resolves the active custodian identity across Telegram Mini App & Standalone PWA modes.
 */
export function resolveCustodian(req: NextRequest): CustodianIdentity {
  const initData = req.headers.get("x-telegram-init-data")?.trim();
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();

  if (initData && initData.length > 0) {
    if (botToken) {
      const verified = verifyTelegramInitData(initData, botToken);
      if (verified) {
        const name = [verified.first_name, verified.last_name].filter(Boolean).join(" ") || verified.username || `Хранитель #${verified.id}`;
        return {
          ownerId: `tg:${verified.id}`,
          displayName: name,
          mode: "telegram_verified",
          telegramUserId: verified.id,
        };
      }
    } else {
      const unverified = extractUnverifiedTelegramUser(initData);
      if (unverified) {
        const name = [unverified.first_name, unverified.last_name].filter(Boolean).join(" ") || unverified.username || `Хранитель #${unverified.id}`;
        return {
          ownerId: `tg:${unverified.id}`,
          displayName: name,
          mode: "telegram_unverified_dev",
          telegramUserId: unverified.id,
        };
      }
    }
  }

  return {
    ownerId: "local:custodian",
    displayName: "Хранитель Архива",
    mode: "standalone_pwa",
  };
}
