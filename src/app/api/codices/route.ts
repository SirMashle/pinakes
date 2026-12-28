import { NextRequest, NextResponse } from "next/server";
import { toProblemResponse, ValidationDomainError } from "@/domain/errors/problem-details";
import { createCodexSchema } from "@/application/schemas/book.schema";
import { createCodex, deleteCodex, listLibrary } from "@/application/services/library.service";
import { resolveCustodian } from "@/infrastructure/auth/telegram-auth";

export async function GET(req: NextRequest) {
  try {
    const custodian = resolveCustodian(req);
    const { codices } = await listLibrary(custodian.ownerId);
    return NextResponse.json({ codices });
  } catch (err) {
    return toProblemResponse(err, req.nextUrl.pathname);
  }
}

export async function POST(req: NextRequest) {
  try {
    const custodian = resolveCustodian(req);
    const body = await req.json();
    const validated = createCodexSchema.parse(body);
    const codex = await createCodex(custodian.ownerId, validated);
    return NextResponse.json({ codex }, { status: 201 });
  } catch (err) {
    return toProblemResponse(err, req.nextUrl.pathname);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const custodian = resolveCustodian(req);
    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      throw new ValidationDomainError("Не указан идентификатор свода");
    }
    await deleteCodex(custodian.ownerId, id);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return toProblemResponse(err, req.nextUrl.pathname);
  }
}
