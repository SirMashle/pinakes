import { NextRequest, NextResponse } from "next/server";
import { resolveCustodian } from "@/infrastructure/auth/telegram-auth";
import { ensureDbReady } from "@/infrastructure/db/client";
import { getProvidersHealthSnapshot } from "@/infrastructure/providers/circuit-breaker";

export async function GET(req: NextRequest) {
  const custodian = resolveCustodian(req);
  await ensureDbReady(custodian.ownerId);

  return NextResponse.json({
    service: "PINAKES",
    status: "operational",
    custodian: {
      displayName: custodian.displayName,
      mode: custodian.mode,
    },
    providers: getProvidersHealthSnapshot(),
    timestamp: new Date().toISOString(),
  });
}
