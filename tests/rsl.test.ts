import { describe, expect, it } from "vitest";
import { parseRslSearchHtml } from "@/infrastructure/providers/rsl";

const SAMPLE_RSL_HTML = `
<div class="search-item p10">
  <div class="rsl-search-itemcover-col">
    <div class="doc-cover book-cover text-center cover-container js-cover-container no-cover" data-id="01010558676" data-cat="rsl01">
      <div class="rsl-item-nocover rsl-item-nocover-title">Платон</div>
      <div class="rsl-item-nocover rsl-item-nocover-descr">Государство : [16+]</div>
    </div>
  </div>
  <div class="rsl-search-itemdescr-col">
    <div>
      <b class="js-item-authorinfo" data-id="01010558676">Платон (ок. 427-ок. 347 до н. э.).</b><br/>
      <span class="search-descr">
        <span class="js-item-maininfo" data-id="01010558676">Государство : [16+] / Платон ; [перeвод с древнегреческого А. Н. Егунова]. - Москва : АСТ, cop. 2020. - 445, [2] с.; 18 см. - (Эксклюзивная классика. Книги, изменившие мир. Писатели, объединившие поколения).; ISBN <b>978-5-17-133018-7</b> : 4000 экз.</span>
      </span>
    </div>
  </div>
</div>
`;

describe("RSL (Russian State Library) catalog parser", () => {
  it("extracts bibliographic fields from an ISBN search result", () => {
    const records = parseRslSearchHtml(SAMPLE_RSL_HTML);
    expect(records).toHaveLength(1);

    const rec = records[0]!;
    expect(rec.id).toBe("01010558676");
    expect(rec.title).toBe("Государство");
    expect(rec.authors).toEqual(["Платон"]);
    expect(rec.isbn13).toBe("9785171330187");
    expect(rec.publisher).toBe("АСТ");
    expect(rec.publishedYear).toBe(2020);
    expect(rec.pageCount).toBe(445);
    expect(rec.series).toContain("Эксклюзивная классика");
    expect(rec.coverUrl).toBeNull();
  });

  it("returns an empty list when there are no result cards", () => {
    expect(parseRslSearchHtml("<div>Ничего не найдено</div>")).toEqual([]);
  });
});
