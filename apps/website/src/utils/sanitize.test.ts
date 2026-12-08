// @vitest-environment jsdom
import { describe, it, expect } from "vite-plus/test";
import DOMPurify from "dompurify";
import { sanitizeHtml } from "./sanitize";

describe("sanitizeHtml", () => {
  it("allows safe HTML elements", () => {
    const input = "<p>Hello <strong>world</strong></p>";
    expect(sanitizeHtml(input)).toBe(input);
  });

  it("removes script tags to prevent XSS", () => {
    const input = '<p>Hello</p><script>alert("xss")</script>';
    expect(sanitizeHtml(input)).toBe("<p>Hello</p>");
  });

  it("removes inline event handlers", () => {
    const input = '<img src="valid.png" onerror="alert(1)" alt="test">';
    const output = sanitizeHtml(input);
    expect(output).not.toContain("onerror");
    expect(output).toContain('src="valid.png"');
  });

  it("removes javascript: pseudo-protocol in links", () => {
    const input = '<a href="javascript:alert(1)">Click me</a>';
    const output = sanitizeHtml(input);
    expect(output).not.toContain("javascript:");
  });

  it('adds rel="ugc noopener noreferrer" to external links with target="_blank"', () => {
    const input = '<a href="https://example.com" target="_blank">External Link</a>';
    const output = sanitizeHtml(input);
    expect(output).toContain('rel="ugc noopener noreferrer"');
    expect(output).toContain('target="_blank"');
  });

  it('adds rel="ugc noopener noreferrer" to external links even without target="_blank"', () => {
    const input = '<a href="http://external.example.org/page">External Link</a>';
    const output = sanitizeHtml(input);
    expect(output).toContain('rel="ugc noopener noreferrer"');
  });

  it('does not add rel="ugc" to internal links on quest-qlub.vercel.app or relative links', () => {
    const internalAbs = sanitizeHtml(
      '<a href="https://quest-qlub.vercel.app/articles/1">Internal</a>',
    );
    expect(internalAbs).not.toContain("ugc");
    expect(internalAbs).not.toContain("nofollow");

    const internalBlank = sanitizeHtml(
      '<a href="https://quest-qlub.vercel.app/articles/1" target="_blank">Internal Blank</a>',
    );
    expect(internalBlank).toContain('rel="noopener noreferrer"');
    expect(internalBlank).not.toContain("ugc");

    const relativeLink = sanitizeHtml('<a href="/articles/2">Relative</a>');
    expect(relativeLink).not.toContain("ugc");

    const relativeBlank = sanitizeHtml('<a href="/articles/2" target="_blank">Relative Blank</a>');
    expect(relativeBlank).toContain('rel="noopener noreferrer"');
    expect(relativeBlank).not.toContain("ugc");
  });

  it("preserves TipTap CustomFrame attributes", () => {
    const input =
      '<div data-type="custom-frame" class="custom-frame my-4" style="background-color: #f0fdf4; border: 2px solid #22c55e;">' +
      '<div class="frame-title" contenteditable="false">タイトル</div>' +
      '<div class="frame-content"><p>本文内容</p></div>' +
      "</div>";
    const output = sanitizeHtml(input);
    expect(output).toContain('data-type="custom-frame"');
    expect(output).toContain('contenteditable="false"');
    expect(output).toContain("frame-title");
    expect(output).toContain("frame-content");
    expect(output).toContain("background-color: #f0fdf4");
  });

  it("disallows dangerous tags like iframe and form", () => {
    const input = '<iframe src="https://evil.com"></iframe><form action="/steal"><input /></form>';
    const output = sanitizeHtml(input);
    expect(output).not.toContain("iframe");
    expect(output).not.toContain("form");
  });

  it("filters dangerous CSS properties like position and z-index from style attribute", () => {
    const input =
      '<p style="position: fixed; z-index: 9999; top: 0; left: 0; color: red;">Dangerous overlay</p>';
    const output = sanitizeHtml(input);
    expect(output).not.toContain("position");
    expect(output).not.toContain("z-index");
    expect(output).not.toContain("top");
    expect(output).toContain("color: red");
  });

  it("removes url() and javascript: in style attributes", () => {
    const input =
      '<span style="background-color: url(https://evil.com/bg); color: blue;">Styled</span>';
    const output = sanitizeHtml(input);
    expect(output).not.toContain("url(");
    expect(output).toContain("color: blue");
  });

  it("strips black/dark inline text color and white inline background color for theme adaptability", () => {
    const input =
      '<span style="color: rgb(0, 0, 0)">Quest</span><span style="color: #000000">Qlub</span><span style="color: red; background-color: #ffffff">Alert</span>';
    const output = sanitizeHtml(input);
    // color: rgb(0, 0, 0) や #000000 は除去されて親のテーマカラーに追従
    expect(output).not.toContain("color: rgb(0, 0, 0)");
    expect(output).not.toContain("color: #000000");
    // 赤などのカラーハイライトは保持され、白背景は除去される
    expect(output).toContain("color: red");
    expect(output).not.toContain("background-color");
  });

  it("strips contenteditable attributes from article HTML", () => {
    const input = '<div class="custom-frame-title" contenteditable="true">Editable</div>';
    const output = sanitizeHtml(input);
    expect(output).not.toContain("contenteditable");
    expect(output).toContain("Editable");
  });

  it("strips dangerous overlay utility classes while keeping allowlisted editor classes", () => {
    const input =
      '<div data-type="custom-frame" class="custom-frame custom-frame-theme my-4 fixed inset-0 z-50 bg-black/50">' +
      '<code class="language-typescript absolute top-0">const a = 1;</code>' +
      "</div>";
    const output = sanitizeHtml(input);
    expect(output).toContain("custom-frame");
    expect(output).toContain("custom-frame-theme");
    expect(output).toContain("my-4");
    expect(output).toContain("language-typescript");
    expect(output).not.toContain("fixed");
    expect(output).not.toContain("inset-0");
    expect(output).not.toContain("z-50");
    expect(output).not.toContain("bg-black/50");
    expect(output).not.toContain("absolute");
    expect(output).not.toContain("top-0");
  });

  it("preserves plain frame class and speech bubble structure", () => {
    const plain = sanitizeHtml(
      '<div data-type="plain" class="custom-frame custom-frame-plain"><div class="custom-frame-body"><p>本文</p></div></div>',
    );
    expect(plain).toContain("custom-frame-plain");
    expect(plain).toContain('data-type="plain"');
    expect(plain).not.toContain("custom-frame-title");

    const bubble = sanitizeHtml(
      '<div data-type="speech-bubble" data-speaker-id="user-1" data-speaker-name="たろう" data-position="right" class="speech-bubble speech-bubble-right">' +
        '<div class="speech-bubble-avatar" contenteditable="false">' +
        '<img src="https://cdn.example.com/a.png" alt="たろう" class="speech-bubble-avatar-img">' +
        '<span class="speech-bubble-name">たろう</span>' +
        "</div>" +
        '<div class="speech-bubble-body"><p>こんにちは</p></div>' +
        "</div>",
    );
    expect(bubble).toContain('data-speaker-id="user-1"');
    expect(bubble).toContain('data-speaker-name="たろう"');
    expect(bubble).toContain('data-position="right"');
    expect(bubble).toContain("speech-bubble speech-bubble-right");
    expect(bubble).toContain("speech-bubble-avatar-img");
    expect(bubble).toContain('src="https://cdn.example.com/a.png"');
    expect(bubble).toContain("speech-bubble-name");
    expect(bubble).toContain("speech-bubble-body");
    expect(bubble).toContain("こんにちは");
  });

  it("keeps aria-hidden fallback avatar span but drops unsafe urls and unknown data attributes", () => {
    const bubble = sanitizeHtml(
      '<div data-type="speech-bubble" data-speaker-id="" data-speaker-name="ゲスト" data-position="left" data-evil="x" class="speech-bubble speech-bubble-left overlay">' +
        '<div class="speech-bubble-avatar" contenteditable="false">' +
        '<span class="speech-bubble-avatar-fallback" aria-hidden="true">ゲ</span>' +
        "</div>" +
        '<div class="speech-bubble-body"><p>本文</p></div>' +
        "</div>",
    );
    expect(bubble).toContain('aria-hidden="true"');
    expect(bubble).toContain("speech-bubble-avatar-fallback");
    expect(bubble).not.toContain("data-evil");
    expect(bubble).not.toContain("overlay");
    // 未許可の contenteditable="true" は除去される
    expect(bubble).not.toContain('contenteditable="true"');

    const dangerous = sanitizeHtml(
      '<div data-type="speech-bubble" class="speech-bubble speech-bubble-left">' +
        '<div class="speech-bubble-avatar"><img src="javascript:alert(1)" class="speech-bubble-avatar-img"></div>' +
        '<div class="speech-bubble-body"><p>本文</p></div>' +
        "</div>",
    );
    expect(dangerous).not.toContain("javascript:");
  });

  it("does not mutate hooks on the global DOMPurify singleton", () => {
    const output = DOMPurify.sanitize('<a href="https://example.com">External</a>');
    expect(output).not.toContain("ugc");
  });
});
