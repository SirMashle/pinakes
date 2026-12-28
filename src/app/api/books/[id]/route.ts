import { NextRequest, NextResponse } from "next/server";
import { toProblemResponse } from "@/domain/errors/problem-details";
import { updateBookSchema } from "@/application/schemas/book.schema";
import {
  deleteBook,
  getBookWithMarginalia,
  updateBook,
} from "@/application/services/library.service";
import { resolveCustodian } from "@/infrastructure/auth/telegram-auth";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const custodian = resolveCustodian(req);
    const { id } = await context.params;
    const detail = await getBookWithMarginalia(custodian.ownerId, id);
    return NextResponse.json(detail);
  } catch (err) {
    return toProblemResponse(err, req.nextUrl.pathname);
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const custodian = resolveCustodian(req);
    const { id } = await context.params;
    const body = await req.json();
    const validated = updateBookSchema.parse(body);
    const updated = await updateBook(custodian.ownerId, id, validated);
    return NextResponse.json({ book: updated });
  } catch (err) {
    return toProblemResponse(err, req.nextUrl.pathname);
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  try {
    const custodian = resolveCustodian(req);
    const { id } = await context.params;
    await deleteBook(custodian.ownerId, id);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    return toProblemResponse(err, req.nextUrl.pathname);
  }
}
