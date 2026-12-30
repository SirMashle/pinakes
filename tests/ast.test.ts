import { describe, expect, it } from "vitest";
import { parseAstBookPage } from "@/infrastructure/providers/ast";

const SAMPLE_AST_HTML = `<!doctype html>
<html lang="ru">
<head>
  <title>«Государство» Платон - описание книги | Эксклюзивная классика | Издательство АСТ</title>
  <meta property="og:image" content="https://cdn.ast.ru/v2/ASE000000000724531/COVER/cover1__w340.jpg" />
  <script type="application/ld+json">
    {"@context":"https://schema.org/","@type":"Product","sku":"ASE000000000724531","image":"https://cdn.ast.ru/v2/ASE000000000724531/COVER/cover1__w340.jpg","name":"Государство","productID":"isbn:978-5-17-098343-8","gtin13":"9785170983438"}
  </script>
</head>
<body>
  <div>Серия: Эксклюзивная классика О книге Отзывы</div>
  <div>Характеристики Страниц: 448 | ISBN 978-5-17-098343-8</div>
  <div>Аннотация Диалог &laquo;Государство&raquo; занимает особое место в творчестве Платона.</div>
</body>
</html>`;

describe("Official АСТ publisher page parser", () => {
  it("extracts title, author, series, ISBN, cover, page count and annotation", () => {
    const parsed = parseAstBookPage(SAMPLE_AST_HTML, "/book/gosudarstvo-724531");

    expect(parsed).not.toBeNull();
    expect(parsed?.title).toBe("Государство");
    expect(parsed?.authors).toEqual(["Платон"]);
    expect(parsed?.series).toBe("Эксклюзивная классика");
    expect(parsed?.isbn13).toBe("9785170983438");
    expect(parsed?.coverUrl).toContain("cdn.ast.ru");
    expect(parsed?.pageCount).toBe(448);
    expect(parsed?.description).toContain("«Государство» занимает особое место");
    expect(parsed?.externalId).toBe("ASE000000000724531");
  });

  it("returns null for non-book pages without any title", () => {
    expect(parseAstBookPage("<html><head></head><body></body></html>")).toBeNull();
  });
});
