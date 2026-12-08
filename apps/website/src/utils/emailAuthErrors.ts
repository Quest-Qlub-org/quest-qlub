import type { AuthError } from "@supabase/supabase-js";

type EmailChangeRedirectNotice = {
  type: "partial_confirmed" | "error" | "completed";
  message: string;
};

export function getEmailChangeAuthErrorMessage(error: AuthError, fallback: string): string {
  const message = error.message ?? "";
  const lowerMessage = message.toLowerCase();

  if (
    error.code === "email_exists" ||
    lowerMessage.includes("already been registered") ||
    lowerMessage.includes("already registered")
  ) {
    return "このメールアドレスはすでに使用されています";
  }
  if (
    error.code === "over_email_send_rate_limit" ||
    error.status === 429 ||
    lowerMessage.includes("rate limit") ||
    message.includes("For security purposes")
  ) {
    return "短時間に複数回送信されたため一時的に制限されています。しばらくしてから再度お試しください";
  }
  if (error.code === "same_email") {
    return "現在登録されているメールアドレスと同じです";
  }
  if (error.code === "email_address_invalid") {
    return "有効なメールアドレスを入力してください";
  }
  return message || fallback;
}

export function parseEmailChangeRedirectParams(
  hash: string,
  search: string,
): EmailChangeRedirectNotice | null {
  const hashParams = new URLSearchParams(hash.replace(/^#/, ""));
  const searchParams = new URLSearchParams(search);

  if ((hashParams.get("message") ?? "").includes("Confirmation link accepted")) {
    return {
      type: "partial_confirmed",
      message:
        "確認を受け付けました。もう一方のメールアドレスに届いた確認リンクもクリックすると変更が完了します。",
    };
  }

  const hasError =
    Boolean(hashParams.get("error")) ||
    Boolean(hashParams.get("error_code")) ||
    Boolean(hashParams.get("error_description")) ||
    Boolean(searchParams.get("error")) ||
    Boolean(searchParams.get("error_code")) ||
    Boolean(searchParams.get("error_description"));
  if (hasError) {
    return {
      type: "error",
      message:
        "確認リンクの有効期限が切れているか無効です。再度メールアドレス変更をお試しください。",
    };
  }

  if (hashParams.get("type") === "email_change" || searchParams.get("type") === "email_change") {
    return { type: "completed", message: "メールアドレスの変更が完了しました。" };
  }

  return null;
}
