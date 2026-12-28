import { NextRequest, NextResponse } from "next/server";
import { READING_STATUSES, type ReadingStatus } from "@/domain/entities/book";
import { toProblemResponse } from "@/domain/errors/problem-details";
import { createBookSchema } from "@/application/schemas/book.schema";
import {
  addBookToLibrary,
  listLibrary,
  type LibrarySortField,
} from "@/application/services/library.service";
import { resolveCustodian } from "@/infrastructure/auth/telegram-auth";

export async function GET(req: NextRequest) {
  try {
    const custodian = resolveCustodian(req);
    const { searchParams } = new URL(req.url);

    const rawStatus = searchParams.get("status");
    const status: ReadingStatus | "ALL" =
      rawStatus && (READING_STATUSES as readonly string[]).includes(rawStatus)
        ? (rawStatus as ReadingStatus)
        : "ALL";

    const codexId = searchParams.get("codexId") || undefined;
    const search = searchParams.get("search") || undefined;
    const sort = (searchParams.get("sort") as LibrarySortField | null) ?? "updated_desc";

    const data = await listLibrary(custodian.ownerId, {
      status,
      codexId,
      search,
      sort,
    });

    return NextResponse.json({
      ...data,
      custodian: {
        displayName: custodian.displayName,
        mode: custodian.mode,
      },
    });
  } catch (err) {
    return toProblemResponse(err, req.nextUrl.pathname);
  }
}

export async function POST(req: NextRequest) {
  try {
    const custodian = resolveCustodian(req);
    const body = await req.json();
    const validated = createBookSchema.parse(body);
    const created = await addBookToLibrary(custodian.ownerId, validated);
    return NextResponse.json({ book: created }, { status: 201 });
  } catch (err) {
    return toProblemResponse(err, req.nextUrl.pathname);
  }
}
