import { useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { Mail, Loader2 } from "lucide-react";
import { supabase } from "../../../supabase";
import { validateEmailChange } from "../../../utils/validation";
import {
  getEmailChangeAuthErrorMessage,
  parseEmailChangeRedirectParams,
} from "../../../utils/emailAuthErrors";

type EmailChangeRedirectNotice = ReturnType<typeof parseEmailChangeRedirectParams>;

function isGoogleOnlyAccount(user: User | null | undefined): boolean {
  if (!user) return false;

  if (user.identities && user.identities.length > 0) {
    return (
      user.identities.some((identity) => identity.provider === "google") &&
      !user.identities.some((identity) => identity.provider === "email")
    );
  }

  const providers = (user.app_metadata?.providers ?? []) as string[];
  return user.app_metadata?.provider === "google" && !providers.includes("email");
}

function clearEmailChangeParamsFromUrl() {
  const url = new URL(window.location.href);
  for (const key of ["error", "error_code", "error_description", "type", "message"]) {
    url.searchParams.delete(key);
  }
  const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
  const preserveHash =
    hashParams.has("access_token") || hashParams.has("refresh_token") ? url.hash : "";
  window.history.replaceState(null, "", `${url.pathname}${url.search}${preserveHash}`);
}

export function EmailChangeCard({
  user,
  currentEmail,
  showToast,
}: {
  user?: User | null;
  currentEmail?: string;
  showToast: (msg: string) => void;
}) {
  const [newEmail, setNewEmail] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [pendingEmail, setPendingEmail] = useState<string | null>(user?.new_email ?? null);
  const [redirectNotice, setRedirectNotice] = useState<EmailChangeRedirectNotice>(null);
  const redirectHandledRef = useRef(false);

  const resolvedCurrentEmail = user?.email ?? currentEmail ?? "";

  useEffect(() => {
    if (redirectHandledRef.current) return;
    redirectHandledRef.current = true;

    const notice = parseEmailChangeRedirectParams(window.location.hash, window.location.search);
    if (!notice) return;

    setRedirectNotice(notice);
    showToast(notice.message);
    clearEmailChangeParamsFromUrl();
  }, [showToast]);

  useEffect(() => {
    if (user?.new_email) {
      setPendingEmail(user.new_email);
    } else if (
      pendingEmail &&
      user?.email &&
      user.email.toLowerCase() === pendingEmail.toLowerCase()
    ) {
      setPendingEmail(null);
    }
  }, [pendingEmail, user?.email, user?.new_email]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const validation = validateEmailChange(newEmail, resolvedCurrentEmail);
    if (!validation.isValid || !validation.normalizedEmail) {
      setError(validation.error ?? "有効なメールアドレスを入力してください");
      return;
    }

    const normalizedEmail = validation.normalizedEmail;
    setIsSubmitting(true);
    try {
      const { data, error: authError } = await supabase.auth.updateUser(
        { email: normalizedEmail },
        { emailRedirectTo: `${window.location.origin}/settings` },
      );
      if (authError) {
        const message = getEmailChangeAuthErrorMessage(
          authError,
          "メールアドレスの変更に失敗しました",
        );
        setError(message);
        showToast(message);
      } else {
        setPendingEmail(data?.user?.new_email ?? normalizedEmail);
        setNewEmail("");
        showToast("確認メールを送信しました。メール内のリンクをクリックして変更を完了してください");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "エラーが発生しました";
      setError(message);
      showToast("メールアドレスの変更に失敗しました: " + message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      data-testid="email-change-card"
      className="border border-gray-100 dark:border-gray-700 rounded-xl p-4 bg-gray-50/50 dark:bg-gray-800/50"
    >
      <div className="space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Mail className="w-4 h-4 text-gray-600 dark:text-gray-300" />
          <span className="font-bold text-sm text-gray-800 dark:text-gray-200">
            メールアドレス変更
          </span>
          <span className="px-2 py-0.5 rounded-full bg-gray-200 dark:bg-gray-700 text-[10px] font-bold text-gray-600 dark:text-gray-300">
            非公開
          </span>
        </div>

        <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
          ログインと通知に使用するメールアドレスを変更します。このメールアドレスは公開プロフィールには表示されません。
        </p>

        <p className="text-xs text-gray-500 dark:text-gray-400">
          現在のメールアドレス:{" "}
          <span data-testid="current-email" className="font-bold text-gray-700 dark:text-gray-300">
            {resolvedCurrentEmail || "（未設定）"}
          </span>
        </p>

        {isGoogleOnlyAccount(user) && (
          <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg px-3 py-2 leading-relaxed">
            Googleログインで連携中のアカウントです。ここでメールアドレスを変更しても Google
            アカウント側のメールアドレスは変更されません（Googleログインは引き続き利用できます）。
          </p>
        )}

        {pendingEmail && (
          <div
            role="status"
            data-testid="email-change-pending"
            className="text-xs text-blue-800 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 rounded-lg px-3 py-2 leading-relaxed"
          >
            <span className="font-bold">{pendingEmail}</span>{" "}
            への変更を確認待ちです。確認メール内のリンクをクリックすると変更が完了します。
          </div>
        )}

        {redirectNotice && (
          <div
            role={redirectNotice.type === "error" ? "alert" : "status"}
            data-testid="email-change-redirect-notice"
            className={`text-xs rounded-lg px-3 py-2 leading-relaxed border ${
              redirectNotice.type === "error"
                ? "text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900"
                : "text-green-800 dark:text-green-300 bg-green-50 dark:bg-green-950/40 border-green-200 dark:border-green-900"
            }`}
          >
            {redirectNotice.message}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 pt-1 max-w-sm">
          <div>
            <label
              htmlFor="security-new-email-input"
              className="block text-xs font-bold text-gray-600 dark:text-gray-400 mb-1"
            >
              新しいメールアドレス
            </label>
            <input
              id="security-new-email-input"
              type="email"
              autoComplete="email"
              required
              aria-required="true"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "email-change-error" : undefined}
              data-testid="new-email-input"
              value={newEmail}
              onChange={(e) => {
                setNewEmail(e.target.value);
                setError("");
              }}
              placeholder="新しいメールアドレス"
              className="w-full border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
          </div>

          {error && (
            <p
              id="email-change-error"
              role="alert"
              data-testid="email-error-message"
              className="text-xs text-red-500 font-bold"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting || !newEmail.trim()}
            className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
            {isSubmitting ? "送信中..." : "確認メールを送信"}
          </button>
        </form>
      </div>
    </div>
  );
}
