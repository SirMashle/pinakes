import { describe, expect, it } from "vitest";
import { cleanFantLabText } from "@/infrastructure/providers/fantlab";
import { decodeHtmlEntities, stripHtmlToText } from "@/infrastructure/providers/text";

describe("FantLab bibliographic markup cleaner", () => {
  it("strips BBCode entity tags and keeps readable author and publisher text", () => {
    expect(cleanFantLabText("[autor=186]Михаил Булгаков[/autor]")).toBe("Михаил Булгаков");
    expect(cleanFantLabText("[pub=33]АСТ[/pub]: [pub=7193]Mainstream[/pub]")).toBe(
      "АСТ: Mainstream"
    );
  });

  it("removes HTML tags and decodes common entities", () => {
    expect(cleanFantLabText("<p>Роман &laquo;Мастер и Маргарита&raquo;</p>")).toBe(
      "Роман «Мастер и Маргарита»"
    );
    expect(cleanFantLabText(null)).toBe("");
  });
});

describe("HTML entity and markup cleaning for external descriptions", () => {
  it("decodes named and numeric entities and removes null separators", () => {
    expect(decodeHtmlEntities("&laquo;Книга&raquo; &#x0; роман &#171;X&#187; &mdash; ок")).toBe(
      "«Книга»  роман «X» — ок"
    );
  });

  it("strips HTML tags and normalizes whitespace", () => {
    expect(stripHtmlToText("<p>Первый<br/>второй &amp; третий</p>")).toBe(
      "Первый второй & третий"
    );
  });
});
