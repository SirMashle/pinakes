import { NextRequest, NextResponse } from "next/server";
import { toProblemResponse } from "@/domain/errors/problem-details";
import { importArchiveSchema } from "@/application/schemas/book.schema";
import {
  exportLibraryArchive,
  importLibraryArchive,
  serializeLibraryToCsv,
} from "@/application/services/library.service";
import { resolveCustodian } from "@/infrastructure/auth/telegram-auth";

export async function GET(req: NextRequest) {
  try {
    const custodian = resolveCustodian(req);
    const format = req.nextUrl.searchParams.get("format") ?? "json";
    const archive = await exportLibraryArchive(custodian.ownerId);
    const dateStamp = new Date().toISOString().slice(0, 10);

    if (format === "csv") {
      const csv = serializeLibraryToCsv(archive.books);
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="pinakes-catalog-${dateStamp}.csv"`,
        },
      });
    }

    return new NextResponse(JSON.stringify(archive, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="pinakes-archive-${dateStamp}.json"`,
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
    const validated = importArchiveSchema.parse(body);
    const outcome = await importLibraryArchive(custodian.ownerId, validated);
    return NextResponse.json(outcome);
  } catch (err) {
    return toProblemResponse(err, req.nextUrl.pathname);
  }
}
