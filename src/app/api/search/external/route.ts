import { NextRequest, NextResponse } from "next/server";
import { toProblemResponse, ValidationDomainError } from "@/domain/errors/problem-details";
import { federatedBookSearch } from "@/infrastructure/providers/federated-search";

export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
    if (q.length < 2) {
      throw new ValidationDomainError("Поисковый запрос должен содержать не менее двух символов");
    }
    const rawLimit = Number(req.nextUrl.searchParams.get("limit") ?? "12");
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 4), 24) : 12;

    const result = await federatedBookSearch(q, limit);
    return NextResponse.json(result);
  } catch (err) {
    return toProblemResponse(err, req.nextUrl.pathname);
  }
}
