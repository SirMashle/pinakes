import { NextRequest, NextResponse } from "next/server";
import { toProblemResponse, ValidationDomainError } from "@/domain/errors/problem-details";
import { createMarginaliaSchema } from "@/application/schemas/book.schema";
import { addMarginalia, deleteMarginalia } from "@/application/services/library.service";
import { resolveCustodian } from "@/infrastructure/auth/telegram-auth";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
  try {
    const custodian = resolveCustodian(req);
    const { id } = await context.params;
    const body = await req.json();
    const validated = createMarginaliaSchema.parse(body);
    const entry = await addMarginalia(custodian.ownerId, id, validated);
    return NextResponse.json({ marginalia: entry }, { status: 201 });
  } catch (err) {
    return toProblemResponse(err, req.nextUrl.pathname);
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const custodian = resolveCustodian(req);
    const { id } = await context.params;
    const marginaliaId = req.nextUrl.searchParams.get("marginaliaId");
    if (!marginaliaId) {
      throw new ValidationDomainError("Не указан идентификатор маргиналии");
    }
    await deleteMarginalia(custodian.ownerId, id, marginaliaId);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return toProblemResponse(err, req.nextUrl.pathname);
  }
}
