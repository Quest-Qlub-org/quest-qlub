import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Search, Upload, X } from "lucide-react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import type {
  SpeechBubbleAttrs,
  SpeechBubblePosition,
  SpeechBubbleSpeaker,
} from "./editorExtensions";
import { sanitizeAvatarUrl, speakerInitial } from "./editorExtensions";

export interface SpeechBubbleModalProps {
  open: boolean;
  mode: "insert" | "edit";
  initial?: Partial<SpeechBubbleAttrs>;
  speakers?: SpeechBubbleSpeaker[];
  onUploadImage?: (file: File) => Promise<string | null>;
  onClose: () => void;
  onSubmit: (attrs: SpeechBubbleAttrs) => void;
}

type Tab = "member" | "custom";

const MAX_SPEAKERS_RENDER = 60;

export default function SpeechBubbleModal({
  open,
  mode,
  initial,
  speakers,
  onUploadImage,
  onClose,
  onSubmit,
}: SpeechBubbleModalProps) {
  const [tab, setTab] = useState<Tab>("member");
  const [query, setQuery] = useState("");
  const [speakerId, setSpeakerId] = useState("");
  const [name, setName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [position, setPosition] = useState<SpeechBubblePosition>("left");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const dialogRef = useFocusTrap<HTMLDivElement>(open, onClose);

  // 開くたびに現在値（既存の吹き出し）を引き継ぐ
  useEffect(() => {
    if (!open) return;
    const initialId = initial?.speakerId ?? "";
    const initialName = initial?.speakerName ?? "";
    const initialAvatar = initial?.avatarUrl ?? "";
    setSpeakerId(initialId);
    setName(initialName);
    setAvatarUrl(sanitizeAvatarUrl(initialAvatar));
    setPosition(initial?.position === "right" ? "right" : "left");
    setError("");
    setQuery("");
    setTab(!initialId && (initialName || initialAvatar) ? "custom" : "member");
  }, [open, initial?.speakerId, initial?.speakerName, initial?.avatarUrl, initial?.position]);

  const memberList = useMemo(() => (speakers ?? []).filter((s) => Boolean(s.id)), [speakers]);

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? memberList.filter(
          (s) => s.name.toLowerCase().includes(q) || (s.roleLabel ?? "").toLowerCase().includes(q),
        )
      : memberList;
    return list.slice(0, MAX_SPEAKERS_RENDER);
  }, [memberList, query]);

  if (!open) return null;

  const selectMember = (speaker: SpeechBubbleSpeaker) => {
    setSpeakerId(speaker.id);
    setName(speaker.name);
    setAvatarUrl(sanitizeAvatarUrl(speaker.avatarUrl));
    setError("");
  };

  const handleUpload = async (file: File | undefined) => {
    if (!file || !onUploadImage) return;
    setUploading(true);
    setError("");
    try {
      const url = await onUploadImage(file);
      if (url) {
        setAvatarUrl(sanitizeAvatarUrl(url));
      } else {
        setError("画像のアップロードに失敗しました");
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "画像のアップロードに失敗しました");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = () => {
    const trimmedName = name.trim();
    const trimmedAvatar = avatarUrl.trim();

    if (trimmedAvatar && !sanitizeAvatarUrl(trimmedAvatar)) {
      setError("安全な画像URL（https://, http://, または / から始まるパス）を入力してください");
      return;
    }
    if (tab === "member" && !speakerId) {
      setError("Quest Qlub メンバーを選択してください（自由入力も選べます）");
      return;
    }
    if (!trimmedName && !trimmedAvatar) {
      setError("表示名を入力するか、アイコン画像を設定してください");
      return;
    }

    onSubmit({
      speakerId: tab === "member" ? speakerId : "",
      speakerName: trimmedName,
      avatarUrl: sanitizeAvatarUrl(trimmedAvatar),
      position,
    });
  };

  const trimmedPreviewName = name.trim();
  const previewAvatar = sanitizeAvatarUrl(avatarUrl);
  // 実出力（HTML）と一致させる: 名前未入力なら名前行は出さない（名前・画像ともに未設定時のみプレースホルダ）
  const showPreviewName = Boolean(trimmedPreviewName) || !previewAvatar;
  const previewName = trimmedPreviewName || "ゲスト";
  const isEditing = mode === "edit";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="speech-bubble-modal-title"
        className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <p
            id="speech-bubble-modal-title"
            className="text-sm font-bold text-gray-800 dark:text-gray-100"
          >
            {isEditing ? "吹き出しを編集" : "吹き出しを挿入"}
          </p>
          <button
            type="button"
            aria-label="閉じる"
            onClick={onClose}
            className="p-1 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* タブ切替 */}
        <div
          role="tablist"
          aria-label="話者の選択方法"
          className="flex gap-1 p-1 bg-gray-100 dark:bg-gray-700/60 rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "member"}
            onClick={() => setTab("member")}
            className={`flex-1 text-xs font-bold py-2 rounded-lg transition-colors ${
              tab === "member"
                ? "bg-white dark:bg-gray-800 text-blue-700 dark:text-blue-300 shadow-sm"
                : "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white"
            }`}
          >
            Quest Qlub メンバー
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "custom"}
            onClick={() => setTab("custom")}
            className={`flex-1 text-xs font-bold py-2 rounded-lg transition-colors ${
              tab === "custom"
                ? "bg-white dark:bg-gray-800 text-blue-700 dark:text-blue-300 shadow-sm"
                : "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white"
            }`}
          >
            自由入力（カスタム）
          </button>
        </div>

        {tab === "member" && (
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="メンバーを検索"
                aria-label="メンバーを検索"
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 rounded-xl outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>
            <div className="max-h-56 overflow-y-auto border border-gray-200 dark:border-gray-700 rounded-xl divide-y divide-gray-100 dark:divide-gray-700">
              {filteredMembers.length === 0 ? (
                <p className="px-3 py-4 text-xs text-gray-500 dark:text-gray-400">
                  メンバーが見つかりません。自由入力タブで名前を指定できます。
                </p>
              ) : (
                filteredMembers.map((speaker) => {
                  const selected = speakerId === speaker.id;
                  const avatar = sanitizeAvatarUrl(speaker.avatarUrl);
                  return (
                    <button
                      key={speaker.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => selectMember(speaker)}
                      className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors ${
                        selected
                          ? "bg-blue-50 dark:bg-blue-950/40"
                          : "hover:bg-gray-50 dark:hover:bg-gray-700/60"
                      }`}
                    >
                      {avatar ? (
                        <img
                          src={avatar}
                          alt=""
                          className="w-8 h-8 rounded-full object-cover shrink-0"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-100 text-xs font-bold flex items-center justify-center shrink-0"
                        >
                          {speakerInitial(speaker.name)}
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                          {speaker.name}
                        </span>
                        {speaker.roleLabel && (
                          <span className="block text-[11px] text-gray-500 dark:text-gray-400">
                            {speaker.roleLabel}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {tab === "custom" && (
          <div className="space-y-3">
            <div>
              <label
                htmlFor="speech-bubble-name-input"
                className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1"
              >
                表示名（任意）
              </label>
              <input
                id="speech-bubble-name-input"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setError("");
                }}
                placeholder="例: たろう"
                className="w-full border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 rounded-xl px-3.5 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-400"
              />
            </div>

            {onUploadImage && (
              <label className="w-full py-2.5 px-4 border-2 border-dashed border-blue-300 dark:border-blue-700 bg-blue-50/50 dark:bg-blue-950/30 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-blue-700 dark:text-blue-300 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors">
                {uploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>アップロード中...</span>
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    <span>アイコン画像をアップロード</span>
                  </>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => void handleUpload(e.target.files?.[0])}
                  disabled={uploading}
                />
              </label>
            )}

            <div>
              <label
                htmlFor="speech-bubble-avatar-input"
                className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1"
              >
                アイコン画像URL（任意）
              </label>
              <input
                id="speech-bubble-avatar-input"
                type="url"
                value={avatarUrl}
                onChange={(e) => {
                  setAvatarUrl(e.target.value);
                  setError("");
                }}
                placeholder="https://example.com/avatar.png"
                className="w-full border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400 rounded-xl px-3.5 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-400"
              />
              <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                未指定の場合は名前のイニシャルを丸アイコンで表示します。
              </p>
            </div>
          </div>
        )}

        {/* アイコン配置 */}
        <div>
          <p className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
            アイコンの位置
          </p>
          <div className="flex gap-2" role="radiogroup" aria-label="アイコンの位置">
            {(
              [
                { value: "left", label: "左アイコン（標準）" },
                { value: "right", label: "右アイコン" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={position === opt.value}
                onClick={() => setPosition(opt.value)}
                className={`flex-1 text-xs font-bold py-2 rounded-lg border transition-colors ${
                  position === opt.value
                    ? "border-blue-400 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300"
                    : "border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/60"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* プレビュー */}
        <div>
          <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 mb-1">プレビュー</p>
          <div className="article-content rounded-xl bg-gray-50 dark:bg-gray-900/50 p-3">
            <div className={`speech-bubble speech-bubble-${position}`}>
              <div className="speech-bubble-avatar">
                {previewAvatar ? (
                  <img src={previewAvatar} alt="" className="speech-bubble-avatar-img" />
                ) : (
                  <span className="speech-bubble-avatar-fallback" aria-hidden="true">
                    {speakerInitial(previewName)}
                  </span>
                )}
                {showPreviewName && <span className="speech-bubble-name">{previewName}</span>}
              </div>
              <div className="speech-bubble-body">
                <p>ここに本文が入ります</p>
              </div>
            </div>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-medium">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={uploading}
            className="flex-1 bg-blue-600 text-white text-sm rounded-xl py-2.5 font-bold hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {isEditing ? "吹き出しを更新" : "吹き出しを挿入"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 text-sm font-bold rounded-xl py-2.5 hover:bg-gray-50 dark:hover:bg-gray-700/60 transition-colors"
          >
            キャンセル
          </button>
        </div>
      </div>
    </div>
  );
}
