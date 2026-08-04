
import { describe, expect, test } from "bun:test";

function escFull(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escPartial(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
}

function escNoApostrophe(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

describe("esc (full, used in views.ts + features.ts)", () => {
  test("escapes all 5 HTML-significant chars", () => {
    expect(escFull(`<script>alert("xss&'")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;xss&amp;&#39;&quot;)&lt;/script&gt;"
    );
  });
  test("escapes & first (so we don't double-escape &lt;)", () => {
    expect(escFull("<")).toBe("&lt;");
    expect(escFull("&lt;")).toBe("&amp;lt;");
  });
  test("leaves safe text alone", () => {
    expect(escFull("hello world 123")).toBe("hello world 123");
  });
  test("handles empty string and unicode", () => {
    expect(escFull("")).toBe("");
    expect(escFull("café 🚀")).toBe("café 🚀");
  });
});

describe("esc (partial, used in auth.ts) — KNOWN INCOMPLETE", () => {
  test("escapes & and <", () => {
    expect(escPartial("a & b < c")).toBe("a &amp; b &lt; c");
  });
  test("does NOT escape >  (BUG: attribute context unsafe)", () => {
    expect(escPartial("a > b")).toBe("a > b");
  });
  test("does NOT escape \"  (BUG: attribute context unsafe)", () => {
    expect(escPartial('a "b" c')).toBe('a "b" c');
  });
  test("does NOT escape '   (BUG: attribute context unsafe)", () => {
    expect(escPartial("a 'b' c")).toBe("a 'b' c");
  });
});

describe("esc (charts.ts) — 4 chars, missing apostrophe", () => {
  test("escapes &, <, >, \"", () => {
    expect(escNoApostrophe(`<a href="x&y">`)).toBe("&lt;a href=&quot;x&amp;y&quot;&gt;");
  });
  test("does NOT escape apostrophe", () => {
    expect(escNoApostrophe("it's")).toBe("it's");
  });
});
