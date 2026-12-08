import { Node as TipTapNode, mergeAttributes } from "@tiptap/core";

/**
 * 記事エディタ用のカスタムノード定義。
 * RichTextEditor.tsx の肥大化を避けるため、本文ブロック系の拡張はここに集約する。
 */

export type SpeechBubblePosition = "left" | "right";

/** 吹き出しの話者（Quest Qlub メンバー選択用） */
export interface SpeechBubbleSpeaker {
  id: string;
  name: string;
  avatarUrl?: string | null;
  roleLabel?: string | null;
}

export interface SpeechBubbleAttrs {
  speakerId: string;
  speakerName: string;
  avatarUrl: string;
  position: SpeechBubblePosition;
}

/**
 * アバター画像 URL を検証する。
 * https:// / http:// / ルート相対パス（/）のみ許可し、それ以外は空文字にフォールバック。
 */
export function sanitizeAvatarUrl(raw: string | null | undefined): string {
  const url = (raw ?? "").trim();
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  return "";
}

/** 話者名のイニシャル（未設定時はアバター代替表示に使用） */
export function speakerInitial(name: string): string {
  const trimmed = (name ?? "").trim();
  return trimmed ? Array.from(trimmed)[0] : "?";
}

export const CustomFrame = TipTapNode.create({
  name: "customFrame",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      type: {
        default: "theme",
        parseHTML: (element) => element.getAttribute("data-type") || "theme",
        renderHTML: (attributes) => ({ "data-type": attributes.type }),
      },
    };
  },
  parseHTML() {
    return [
      {
        tag: "div[data-type]",
        getAttrs: (element) =>
          (element as HTMLElement).getAttribute("data-type") === "speech-bubble" ? false : null,
        contentElement: (node) => {
          const el = node as HTMLElement;
          return (el.querySelector(".custom-frame-body") as HTMLElement) || el;
        },
      },
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    const type = node.attrs.type;
    const isPlain = type === "plain";

    if (isPlain) {
      return [
        "div",
        mergeAttributes(HTMLAttributes, { class: "custom-frame custom-frame-plain" }),
        ["div", { class: "custom-frame-body" }, 0],
      ];
    }

    let className = "custom-frame rounded-r-xl ";
    let title = "";
    if (type === "theme") {
      className += "custom-frame-theme";
      title = "📌 テーマ";
    } else if (type === "verification") {
      className += "custom-frame-verification";
      title = "🔍 検証";
    } else if (type === "summary") {
      className += "custom-frame-summary";
      title = "💡 まとめ";
    } else if (type === "note") {
      className += "custom-frame-note";
      title = "📝 補足・注意";
    }
    return [
      "div",
      mergeAttributes(HTMLAttributes, { class: className }),
      ["div", { class: "custom-frame-title", contenteditable: "false" }, title],
      ["div", { class: "custom-frame-body" }, 0],
    ];
  },
  addCommands() {
    return {
      setCustomFrame:
        (type: string) =>
        ({ editor, commands }: any) => {
          if (editor.isActive(this.name)) {
            return commands.updateAttributes(this.name, { type });
          }
          return commands.wrapIn(this.name, { type });
        },
      unsetCustomFrame:
        () =>
        ({ commands }: any) => {
          return commands.lift(this.name);
        },
      toggleCustomFrame:
        (type: string) =>
        ({ editor, commands }: any) => {
          if (editor.isActive(this.name, { type })) {
            return commands.lift(this.name);
          }
          if (editor.isActive(this.name)) {
            return commands.updateAttributes(this.name, { type });
          }
          return commands.wrapIn(this.name, { type });
        },
    } as any;
  },
  addKeyboardShortcuts() {
    return {
      "Mod-Enter": () => {
        if (!this.editor.isActive(this.name)) return false;
        return this.editor.chain().focus().exitCode().lift(this.name).run();
      },
    };
  },
});

export const SpeechBubble = TipTapNode.create({
  name: "speechBubble",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      speakerId: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-speaker-id") ?? "",
        renderHTML: (attributes) => ({ "data-speaker-id": attributes.speakerId ?? "" }),
      },
      speakerName: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-speaker-name") ?? "",
        renderHTML: (attributes) => ({ "data-speaker-name": attributes.speakerName ?? "" }),
      },
      avatarUrl: {
        default: "",
        parseHTML: (element) => {
          const avatar = (element as HTMLElement).querySelector(
            ":scope > .speech-bubble-avatar > .speech-bubble-avatar-img",
          );
          if (avatar) return sanitizeAvatarUrl(avatar.getAttribute("src"));
          const nested = (element as HTMLElement).querySelector(".speech-bubble-avatar");
          const fallbackImg = nested?.querySelector(":scope > .speech-bubble-avatar-img");
          return sanitizeAvatarUrl(fallbackImg?.getAttribute("src"));
        },
        renderHTML: () => ({}),
      },
      position: {
        default: "left",
        parseHTML: (element) =>
          element.getAttribute("data-position") === "right" ? "right" : "left",
        renderHTML: (attributes) => ({
          "data-position": attributes.position === "right" ? "right" : "left",
        }),
      },
    };
  },
  parseHTML() {
    return [
      {
        tag: 'div[data-type="speech-bubble"]',
        contentElement: (node) => {
          const el = node as HTMLElement;
          return (el.querySelector(".speech-bubble-body") as HTMLElement) || el;
        },
      },
    ];
  },
  renderHTML({ node, HTMLAttributes }) {
    const position: SpeechBubblePosition = node.attrs.position === "right" ? "right" : "left";
    const name = String(node.attrs.speakerName ?? "").trim();
    const avatarUrl = sanitizeAvatarUrl(node.attrs.avatarUrl);

    const avatarContent: any = avatarUrl
      ? ["img", { src: avatarUrl, alt: name, class: "speech-bubble-avatar-img" }]
      : [
          "span",
          { class: "speech-bubble-avatar-fallback", "aria-hidden": "true" },
          speakerInitial(name),
        ];

    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "speech-bubble",
        class: `speech-bubble speech-bubble-${position}`,
      }),
      [
        "div",
        { class: "speech-bubble-avatar", contenteditable: "false" },
        avatarContent,
        ...(name ? [["span", { class: "speech-bubble-name" }, name]] : []),
      ],
      ["div", { class: "speech-bubble-body" }, 0],
    ];
  },
  addCommands() {
    return {
      setSpeechBubble:
        (attrs: Partial<SpeechBubbleAttrs>) =>
        ({ editor, commands }: any) => {
          if (editor.isActive(this.name)) {
            return commands.updateAttributes(this.name, attrs);
          }
          const wrapped = commands.wrapIn(this.name, attrs);
          if (wrapped) return true;
          return commands.insertContent({
            type: this.name,
            attrs,
            content: [{ type: "paragraph" }],
          });
        },
      updateSpeechBubble:
        (attrs: Partial<SpeechBubbleAttrs>) =>
        ({ commands }: any) => {
          return commands.updateAttributes(this.name, attrs);
        },
      unsetSpeechBubble:
        () =>
        ({ commands }: any) => {
          return commands.lift(this.name);
        },
    } as any;
  },
  addKeyboardShortcuts() {
    return {
      "Mod-Enter": () => {
        if (!this.editor.isActive(this.name)) return false;
        return exitBlockNode(this.editor, this.name);
      },
    };
  },
});

/** 指定ブロックノードの直後に空段落を挿入してカーソルを移動する */
export function exitBlockNode(editor: any, nodeName: string): boolean {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    if ($from.node(depth).type.name === nodeName) {
      const after = $from.after(depth);
      return editor
        .chain()
        .focus()
        .insertContentAt(after, { type: "paragraph" })
        .setTextSelection(after + 1)
        .run();
    }
  }
  return false;
}
