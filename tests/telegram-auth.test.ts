import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyTelegramInitData } from "@/infrastructure/auth/telegram-auth";

describe("Telegram Mini App HMAC-SHA256 Auth", () => {
  const botToken = "123456789:ABCDEF_test_secret_token_pinakes";

  function signInitData(userPayload: object): string {
    const params = new URLSearchParams();
    params.set("auth_date", "1760000000");
    params.set("query_id", "AAHdF6IQAAAAAN0XohDhrOrc");
    params.set("user", JSON.stringify(userPayload));

    const pairs: string[] = [];
    params.forEach((v, k) => pairs.push(`${k}=${v}`));
    pairs.sort();
    const checkString = pairs.join("\n");

    const secret = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
    const hash = crypto.createHmac("sha256", secret).update(checkString).digest("hex");
    params.set("hash", hash);
    return params.toString();
  }

  it("verifies authentic Telegram WebApp initData signature", () => {
    const signed = signInitData({ id: 778899, first_name: "Каллимах" });
    const verified = verifyTelegramInitData(signed, botToken);
    expect(verified).not.toBeNull();
    expect(verified?.id).toBe(778899);
    expect(verified?.first_name).toBe("Каллимах");
  });

  it("rejects tampered Telegram WebApp initData", () => {
    const signed = signInitData({ id: 778899, first_name: "Каллимах" });
    const tampered = signed.replace("778899", "111111");
    expect(verifyTelegramInitData(tampered, botToken)).toBeNull();
  });
});
