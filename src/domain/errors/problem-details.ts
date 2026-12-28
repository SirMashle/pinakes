import { NextResponse } from "next/server";
import { ZodError } from "zod";

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  errors?: Record<string, string[]>;
  timestamp: string;
}

export class DomainError extends Error {
  public readonly status: number;
  public readonly type: string;
  public readonly title: string;

  constructor(opts: { status: number; type: string; title: string; detail: string }) {
    super(opts.detail);
    this.name = "DomainError";
    this.status = opts.status;
    this.type = opts.type;
    this.title = opts.title;
  }
}

export class NotFoundError extends DomainError {
  constructor(detail: string) {
    super({
      status: 404,
      type: "https://pinakes.local/problems/not-found",
      title: "Запись не обнаружена в каталоге",
      detail,
    });
  }
}

export class ConflictError extends DomainError {
  constructor(detail: string) {
    super({
      status: 409,
      type: "https://pinakes.local/problems/conflict",
      title: "Дубликат в архиве",
      detail,
    });
  }
}

export class ValidationDomainError extends DomainError {
  constructor(detail: string) {
    super({
      status: 400,
      type: "https://pinakes.local/problems/validation-error",
      title: "Нарушение библиографического формата",
      detail,
    });
  }
}

export function toProblemResponse(error: unknown, instance?: string): NextResponse<ProblemDetails> {
  const timestamp = new Date().toISOString();

  if (error instanceof DomainError) {
    return NextResponse.json(
      {
        type: error.type,
        title: error.title,
        status: error.status,
        detail: error.message,
        instance,
        timestamp,
      },
      {
        status: error.status,
        headers: { "Content-Type": "application/problem+json" },
      }
    );
  }

  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "_root";
      const list = fieldErrors[key] ?? [];
      list.push(issue.message);
      fieldErrors[key] = list;
    }

    return NextResponse.json(
      {
        type: "https://pinakes.local/problems/schema-validation",
        title: "Ошибка проверки данных формуляра",
        status: 422,
        detail: error.issues.map((i) => i.message).join("; "),
        instance,
        errors: fieldErrors,
        timestamp,
      },
      {
        status: 422,
        headers: { "Content-Type": "application/problem+json" },
      }
    );
  }

  const message = error instanceof Error ? error.message : "Непредвиденный сбой архивной службы";
  return NextResponse.json(
    {
      type: "https://pinakes.local/problems/internal-error",
      title: "Внутренняя ошибка архива",
      status: 500,
      detail: message,
      instance,
      timestamp,
    },
    {
      status: 500,
      headers: { "Content-Type": "application/problem+json" },
    }
  );
}
