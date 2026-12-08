// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vite-plus/test";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import RichTextEditor from "./RichTextEditor";

describe("RichTextEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (!Range.prototype.getClientRects) {
      Range.prototype.getClientRects = (() => []) as unknown as Range["getClientRects"];
    }
    if (!Range.prototype.getBoundingClientRect) {
      Range.prototype.getBoundingClientRect = (() =>
        new DOMRect()) as unknown as Range["getBoundingClientRect"];
    }
    if (!HTMLElement.prototype.getClientRects) {
      HTMLElement.prototype.getClientRects = (() => []) as unknown as HTMLElement["getClientRects"];
    }
  });

  afterEach(() => {
    cleanup();
  });

  it("opens image modal with dialog accessibility attributes and inserts image with alt text via URL (#108, #111)", async () => {
    const onChange = vi.fn();
    render(<RichTextEditor content="<p>初期テキスト</p>" onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: "画像を挿入" }));

    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.getAttribute("aria-labelledby")).toBe("rte-image-modal-title");
    expect(screen.getByRole("button", { name: "閉じる" })).toBeTruthy();

    const altInput = screen.getByLabelText("代替テキスト（alt・任意）");
    const urlInput = screen.getByLabelText("画像URL");

    fireEvent.change(altInput, { target: { value: "サンプル画像の説明" } });
    fireEvent.change(urlInput, { target: { value: "https://example.com/photo.png" } });
    fireEvent.click(screen.getByRole("button", { name: "URLから挿入" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    await waitFor(() => {
      const lastHtml = onChange.mock.calls.at(-1)?.[0] as string | undefined;
      expect(lastHtml).toContain('src="https://example.com/photo.png"');
      expect(lastHtml).toContain('alt="サンプル画像の説明"');
    });
  });

  it("inserts uploaded image with alt text and closes modal on Escape (#108, #111)", async () => {
    const onChange = vi.fn();
    const onUploadImage = vi.fn().mockResolvedValue("https://cdn.example.com/uploaded.webp");

    render(
      <RichTextEditor
        content="<p>初期テキスト</p>"
        onChange={onChange}
        onUploadImage={onUploadImage}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "画像を挿入" }));
    expect(screen.getByRole("dialog")).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    fireEvent.click(screen.getByRole("button", { name: "画像を挿入" }));
    fireEvent.change(screen.getByLabelText("代替テキスト（alt・任意）"), {
      target: { value: "アップロード画像" },
    });

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["dummy"], "test.webp", { type: "image/webp" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(onUploadImage).toHaveBeenCalledWith(file);
    });

    await waitFor(() => {
      const lastHtml = onChange.mock.calls.at(-1)?.[0] as string | undefined;
      expect(lastHtml).toContain('src="https://cdn.example.com/uploaded.webp"');
      expect(lastHtml).toContain('alt="アップロード画像"');
    });
  });

  it("renders color picker as radiogroup with radio states (#110)", () => {
    render(<RichTextEditor content="<p>テキスト</p>" onChange={vi.fn()} />);

    const colorBtn = screen.getByRole("button", { name: "文字色" });
    expect(colorBtn.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(colorBtn);
    expect(colorBtn.getAttribute("aria-expanded")).toBe("true");

    const radiogroup = screen.getByRole("radiogroup");
    expect(radiogroup).toBeTruthy();
    const radios = screen.getAllByRole("radio");
    expect(radios.length).toBeGreaterThan(0);
    expect(radios[0].getAttribute("aria-checked")).not.toBeNull();
  });

  it("applies focus-visible:ring-2 to editor content area (#113)", () => {
    const { container } = render(<RichTextEditor content="<p>テキスト</p>" onChange={vi.fn()} />);
    const proseMirror = container.querySelector(".ProseMirror");
    expect(proseMirror).toBeTruthy();
    expect(proseMirror?.className).toContain("focus-visible:ring-2");
  });

  it("inserts a plain frame without a title row", async () => {
    const onChange = vi.fn();
    const { container } = render(<RichTextEditor content="<p>本文</p>" onChange={onChange} />);

    fireEvent.change(screen.getByLabelText("コールアウト枠"), { target: { value: "plain" } });

    await waitFor(() => {
      const lastHtml = onChange.mock.calls.at(-1)?.[0] as string | undefined;
      expect(lastHtml).toContain("custom-frame-plain");
      expect(lastHtml).not.toContain("custom-frame-title");
    });
    expect(container.querySelector(".custom-frame-plain")).toBeTruthy();
  });

  it("inserts a speech bubble for a Quest Qlub member with avatar, name and left position", async () => {
    const onChange = vi.fn();
    const speakers = [
      {
        id: "user-1",
        name: "たろう",
        avatarUrl: "https://cdn.example.com/taro.png",
        roleLabel: "ライター",
      },
    ];
    render(<RichTextEditor content="<p>本文</p>" onChange={onChange} speakers={speakers} />);

    fireEvent.click(screen.getByRole("button", { name: "吹き出しを挿入" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("aria-modal")).toBe("true");

    fireEvent.click(within(dialog).getByRole("button", { name: /たろう/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "吹き出しを挿入" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await waitFor(() => {
      const lastHtml = onChange.mock.calls.at(-1)?.[0] as string | undefined;
      expect(lastHtml).toContain('data-type="speech-bubble"');
      expect(lastHtml).toContain('data-speaker-id="user-1"');
      expect(lastHtml).toContain('data-speaker-name="たろう"');
      expect(lastHtml).toContain("speech-bubble-left");
      expect(lastHtml).toContain('src="https://cdn.example.com/taro.png"');
      expect(lastHtml).toContain("speech-bubble-name");
    });
  });

  it("supports custom name, custom avatar url, right position and rejects unsafe urls", async () => {
    const onChange = vi.fn();
    render(<RichTextEditor content="<p>本文</p>" onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: "吹き出しを挿入" }));
    const dialog = screen.getByRole("dialog");

    fireEvent.click(within(dialog).getByRole("tab", { name: "自由入力（カスタム）" }));
    fireEvent.change(screen.getByLabelText("表示名（任意）"), { target: { value: "ゲスト" } });

    fireEvent.change(screen.getByLabelText("アイコン画像URL（任意）"), {
      target: { value: "javascript:alert(1)" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "吹き出しを挿入" }));
    expect(within(dialog).getByRole("alert").textContent).toContain("安全な画像URL");

    fireEvent.change(screen.getByLabelText("アイコン画像URL（任意）"), {
      target: { value: "https://cdn.example.com/custom.png" },
    });
    fireEvent.click(within(dialog).getByRole("radio", { name: "右アイコン" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "吹き出しを挿入" }));

    await waitFor(() => {
      const lastHtml = onChange.mock.calls.at(-1)?.[0] as string | undefined;
      expect(lastHtml).toContain('data-position="right"');
      expect(lastHtml).toContain("speech-bubble-right");
      expect(lastHtml).toContain('src="https://cdn.example.com/custom.png"');
      expect(lastHtml).toContain("ゲスト");
    });
  });

  it("toggles position, exits and lifts a speech bubble from the toolbar", async () => {
    const onChange = vi.fn();
    render(
      <RichTextEditor
        content="<p>本文</p>"
        onChange={onChange}
        speakers={[{ id: "user-1", name: "たろう" }]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "吹き出しを挿入" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /たろう/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "吹き出しを挿入" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "左右切替" })).toBeTruthy();
    });

    // 未設定の場合はイニシャルのフォールバックアイコンが出力される
    expect(onChange.mock.calls.at(-1)?.[0] as string).toContain("speech-bubble-avatar-fallback");

    fireEvent.click(screen.getByRole("button", { name: "左右切替" }));
    await waitFor(() => {
      expect(onChange.mock.calls.at(-1)?.[0] as string).toContain('data-position="right"');
    });

    fireEvent.click(screen.getByRole("button", { name: "枠外へ改行" }));
    await waitFor(() => {
      const afterExit = onChange.mock.calls.at(-1)?.[0] as string;
      expect(afterExit).toContain('data-type="speech-bubble"');
      expect((afterExit.match(/<p>/g) ?? []).length).toBeGreaterThanOrEqual(2);
    });
    // 吹き出しの外に出たのでコンテキスト操作ボタンは消える
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "吹き出し解除" })).toBeNull();
      expect(screen.queryByRole("button", { name: "左右切替" })).toBeNull();
    });
  });

  it("lifts a speech bubble back to a normal paragraph", async () => {
    const onChange = vi.fn();
    render(
      <RichTextEditor
        content="<p>本文</p>"
        onChange={onChange}
        speakers={[{ id: "user-1", name: "たろう" }]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "吹き出しを挿入" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /たろう/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: "吹き出しを挿入" }));

    const liftButton = await screen.findByRole("button", { name: "吹き出し解除" });
    // 吹き出し本文にカーソルを置いてから解除
    const bubblePara = document.querySelector(".speech-bubble-body p") as HTMLElement;
    expect(bubblePara).toBeTruthy();
    fireEvent.click(bubblePara);

    fireEvent.click(liftButton);

    await waitFor(() => {
      const html = onChange.mock.calls.at(-1)?.[0] as string;
      expect(html).not.toContain('data-type="speech-bubble"');
      expect(html).toContain("<p>");
    });
    expect(document.querySelector(".speech-bubble")).toBeNull();
  });

  it("keeps speakerId when editing a member bubble and switching position", async () => {
    const onChange = vi.fn();
    const saved =
      '<div data-type="speech-bubble" data-speaker-id="user-1" data-speaker-name="たろう" data-position="left" class="speech-bubble speech-bubble-left">' +
      '<div class="speech-bubble-avatar" contenteditable="false">' +
      '<span class="speech-bubble-avatar-fallback" aria-hidden="true">た</span>' +
      '<span class="speech-bubble-name">たろう</span></div>' +
      '<div class="speech-bubble-body"><p>こんにちは</p></div></div>';

    render(
      <RichTextEditor
        content={saved}
        onChange={onChange}
        speakers={[{ id: "user-1", name: "たろう", roleLabel: "ライター" }]}
      />,
    );

    const bubblePara = document.querySelector(".speech-bubble-body p") as HTMLElement;
    fireEvent.click(bubblePara);

    fireEvent.click(await screen.findByRole("button", { name: "吹き出しを編集" }));
    const dialog = screen.getByRole("dialog");

    // メンバー選択済みならメンバータブが開き、選択状態が保持される
    const memberTab = within(dialog).getByRole("tab", { name: "Quest Qlub メンバー" });
    expect(memberTab.getAttribute("aria-selected")).toBe("true");
    expect(
      within(dialog)
        .getByRole("button", { name: /たろう/ })
        .getAttribute("aria-pressed"),
    ).toBe("true");

    fireEvent.click(within(dialog).getByRole("radio", { name: "右アイコン" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "吹き出しを更新" }));

    await waitFor(() => {
      const html = onChange.mock.calls.at(-1)?.[0] as string;
      expect(html).toContain('data-speaker-id="user-1"');
      expect(html).toContain('data-position="right"');
      expect(html).toContain("speech-bubble-right");
    });
  });

  it("round-trips saved speech-bubble and plain frame HTML", () => {
    const saved =
      '<div data-type="plain" class="custom-frame custom-frame-plain"><div class="custom-frame-body"><p>枠本文</p></div></div>' +
      '<div data-type="speech-bubble" data-speaker-id="user-9" data-speaker-name="はなこ" data-position="right" class="speech-bubble speech-bubble-right">' +
      '<div class="speech-bubble-avatar" contenteditable="false">' +
      '<img src="https://cdn.example.com/hanako.png" alt="はなこ" class="speech-bubble-avatar-img">' +
      '<span class="speech-bubble-name">はなこ</span></div>' +
      '<div class="speech-bubble-body"><p>再読み込み本文</p></div></div>';

    const { container } = render(<RichTextEditor content={saved} onChange={vi.fn()} />);

    const plain = container.querySelector(".custom-frame-plain");
    expect(plain).toBeTruthy();
    expect(plain?.querySelector(".custom-frame-title")).toBeNull();

    const bubble = container.querySelector(".speech-bubble-right");
    expect(bubble).toBeTruthy();
    expect(bubble?.getAttribute("data-speaker-name")).toBe("はなこ");
    expect(bubble?.querySelector(".speech-bubble-avatar-img")?.getAttribute("src")).toBe(
      "https://cdn.example.com/hanako.png",
    );
    expect(bubble?.textContent).toContain("再読み込み本文");
  });

  it("resets file input value after upload and displays error when image upload fails or returns null", async () => {
    const onUploadImage = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error("Upload network failure"));

    render(
      <RichTextEditor
        content="<p>初期テキスト</p>"
        onChange={vi.fn()}
        onUploadImage={onUploadImage}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "画像を挿入" }));
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["dummy"], "test.png", { type: "image/png" });

    // 1. null 返却時にエラー表示され、fileInput.value がリセットされること
    fireEvent.change(fileInput, { target: { files: [file] } });
    await waitFor(() => {
      expect(screen.getByText("画像のアップロードに失敗しました")).toBeTruthy();
    });
    expect(fileInput.value).toBe("");

    // 2. 例外スロー時にエラーメッセージが表示されること
    fireEvent.change(fileInput, { target: { files: [file] } });
    await waitFor(() => {
      expect(screen.getByText("Upload network failure")).toBeTruthy();
    });
    expect(fileInput.value).toBe("");
  });
});
