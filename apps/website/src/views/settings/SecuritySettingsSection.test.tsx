// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vite-plus/test";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { AuthWeakPasswordError } from "@supabase/supabase-js";
import type { User } from "@supabase/supabase-js";
import { SecuritySettingsSection } from "./SecuritySettingsSection";
import { supabase } from "../../supabase";
import { setNativeValue } from "../../test/test-utils";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("SecuritySettingsSection - Password Change", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot> | null = null;
  const mockShowToast = vi.fn();

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.clearAllMocks();
    window.history.replaceState(null, "", "/");

    vi.spyOn(supabase.auth.mfa, "listFactors").mockResolvedValue({
      data: { all: [], totp: [] },
      error: null,
    } as any);

    vi.spyOn(supabase, "rpc").mockResolvedValue({
      data: null,
      error: null,
    } as any);
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root!.unmount();
      });
      root = null;
    }
    if (container.parentNode) {
      document.body.removeChild(container);
    }
    vi.restoreAllMocks();
  });

  it("renders password change card", async () => {
    await act(async () => {
      root!.render(<SecuritySettingsSection showToast={mockShowToast} />);
    });

    expect(container.querySelector('[data-testid="password-change-card"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="new-password-input"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="confirm-password-input"]')).not.toBeNull();
  });

  it("shows error when password is less than 8 characters or passwords do not match", async () => {
    await act(async () => {
      root!.render(<SecuritySettingsSection showToast={mockShowToast} />);
    });

    const newPasswordInput = container.querySelector(
      '[data-testid="new-password-input"]',
    ) as HTMLInputElement;
    const confirmPasswordInput = container.querySelector(
      '[data-testid="confirm-password-input"]',
    ) as HTMLInputElement;
    const submitBtn = container.querySelector(
      '[data-testid="password-change-card"] button[type="submit"]',
    ) as HTMLButtonElement;

    // 8文字未満
    act(() => {
      setNativeValue(newPasswordInput, "short");
      setNativeValue(confirmPasswordInput, "short");
    });

    await act(async () => {
      submitBtn.click();
    });

    expect(container.textContent).toContain("パスワードは8文字以上で入力してください");
    const errAlert = container.querySelector('[data-testid="password-error-message"]');
    expect(errAlert?.getAttribute("role")).toBe("alert");
    expect(newPasswordInput.getAttribute("aria-invalid")).toBe("true");
    expect(newPasswordInput.getAttribute("aria-describedby")).toBe("password-change-error");

    // 不一致
    act(() => {
      setNativeValue(newPasswordInput, "newPassword123!");
      setNativeValue(confirmPasswordInput, "differentPassword123!");
    });

    await act(async () => {
      submitBtn.click();
    });

    expect(container.textContent).toContain("パスワードが一致しません");
  });

  it("successfully updates password and shows success toast", async () => {
    const updateUserMock = vi.fn().mockResolvedValue({ data: {}, error: null });
    vi.spyOn(supabase.auth, "updateUser").mockImplementation(updateUserMock);

    await act(async () => {
      root!.render(<SecuritySettingsSection showToast={mockShowToast} />);
    });

    const newPasswordInput = container.querySelector(
      '[data-testid="new-password-input"]',
    ) as HTMLInputElement;
    const confirmPasswordInput = container.querySelector(
      '[data-testid="confirm-password-input"]',
    ) as HTMLInputElement;
    const submitBtn = container.querySelector(
      '[data-testid="password-change-card"] button[type="submit"]',
    ) as HTMLButtonElement;

    act(() => {
      setNativeValue(newPasswordInput, "securePassword2026!");
      setNativeValue(confirmPasswordInput, "securePassword2026!");
    });

    await act(async () => {
      submitBtn.click();
    });

    expect(updateUserMock).toHaveBeenCalledWith({ password: "securePassword2026!" });
    expect(mockShowToast).toHaveBeenCalledWith("パスワードを変更しました");
    expect(newPasswordInput.value).toBe("");
    expect(confirmPasswordInput.value).toBe("");
  });

  it("shows Auth's leaked-password rejection during a password change", async () => {
    vi.spyOn(supabase.auth, "updateUser").mockResolvedValue({
      data: { user: null },
      error: new AuthWeakPasswordError("Weak password", 422, ["pwned"]),
    });
    await act(async () => {
      root!.render(<SecuritySettingsSection showToast={mockShowToast} />);
    });

    const newPassword = container.querySelector<HTMLInputElement>(
      '[data-testid="new-password-input"]',
    )!;
    const confirmation = container.querySelector<HTMLInputElement>(
      '[data-testid="confirm-password-input"]',
    )!;
    act(() => {
      setNativeValue(newPassword, "password123");
      setNativeValue(confirmation, "password123");
    });
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>(
          '[data-testid="password-change-card"] button[type="submit"]',
        )!
        .click();
    });

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "漏えいが確認されています",
    );
    expect(mockShowToast).not.toHaveBeenCalledWith("パスワードを変更しました");
    expect(newPassword.value).toBe("password123");
  });

  it("unenrolls all verified TOTP factors and resets loading state on error", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.spyOn(supabase.auth.mfa, "listFactors").mockResolvedValue({
      data: {
        all: [
          { id: "totp-1", factor_type: "totp", status: "verified", created_at: "" },
          { id: "totp-2", factor_type: "totp", status: "verified", created_at: "" },
        ],
        totp: [],
      },
      error: null,
    } as any);
    const unenrollSpy = vi
      .spyOn(supabase.auth.mfa, "unenroll")
      .mockResolvedValueOnce({ data: { id: "totp-1" }, error: null } as any)
      .mockRejectedValueOnce(new Error("Network error"));

    await act(async () => {
      root!.render(<SecuritySettingsSection showToast={mockShowToast} />);
    });

    const disableBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("解除する"),
    ) as HTMLButtonElement;
    expect(disableBtn).toBeDefined();

    await act(async () => {
      disableBtn.click();
    });

    expect(unenrollSpy).toHaveBeenCalledWith({ factorId: "totp-1" });
    expect(unenrollSpy).toHaveBeenCalledWith({ factorId: "totp-2" });
    expect(mockShowToast).toHaveBeenCalledWith("2段階認証の解除中にエラーが発生しました");
    expect(disableBtn.disabled).toBe(false);
  });
});

describe("SecuritySettingsSection - Email Change", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot> | null = null;
  const mockShowToast = vi.fn();

  const currentEmail = "current@example.com";

  const buildUser = (overrides: Partial<User> = {}): User =>
    ({
      id: "user-1",
      email: currentEmail,
      new_email: null,
      identities: [{ provider: "email" }],
      app_metadata: { provider: "email", providers: ["email"] },
      ...overrides,
    }) as unknown as User;

  const submitEmailForm = async () => {
    const form = container.querySelector<HTMLFormElement>(
      '[data-testid="email-change-card"] form',
    )!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
  };

  const setEmailInput = (value: string) => {
    const input = container.querySelector<HTMLInputElement>('[data-testid="new-email-input"]')!;
    act(() => {
      setNativeValue(input, value);
    });
    return input;
  };

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    vi.clearAllMocks();
    window.history.replaceState(null, "", "/");

    vi.spyOn(supabase.auth.mfa, "listFactors").mockResolvedValue({
      data: { all: [], totp: [] },
      error: null,
    } as any);
    vi.spyOn(supabase, "rpc").mockResolvedValue({ data: null, error: null } as any);
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root!.unmount();
      });
      root = null;
    }
    if (container.parentNode) {
      document.body.removeChild(container);
    }
    window.history.replaceState(null, "", "/");
    vi.restoreAllMocks();
  });

  it("renders the email change card above the password change card with the current email", async () => {
    await act(async () => {
      root!.render(
        <SecuritySettingsSection
          user={buildUser()}
          currentEmail={currentEmail}
          showToast={mockShowToast}
        />,
      );
    });

    const cardIds = Array.from(
      container.querySelectorAll(
        '[data-testid="email-change-card"], [data-testid="password-change-card"]',
      ),
    ).map((el) => el.getAttribute("data-testid"));

    expect(cardIds).toEqual(["email-change-card", "password-change-card"]);
    expect(container.textContent).toContain("メールアドレス変更");
    expect(container.textContent).toContain("非公開");
    expect(container.querySelector('[data-testid="current-email"]')?.textContent).toBe(
      currentEmail,
    );
  });

  it("shows validation errors and does not call updateUser", async () => {
    const updateUserSpy = vi.spyOn(supabase.auth, "updateUser");
    await act(async () => {
      root!.render(<SecuritySettingsSection user={buildUser()} showToast={mockShowToast} />);
    });

    // 現在のメールアドレスと同一（大文字小文字を無視）
    const input = setEmailInput("CURRENT@Example.com");
    await submitEmailForm();

    let alert = container.querySelector('[data-testid="email-error-message"]');
    expect(alert?.getAttribute("role")).toBe("alert");
    expect(alert?.textContent).toBe("現在登録されているメールアドレスと同じです");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-describedby")).toBe("email-change-error");

    // 不正な形式
    setEmailInput("invalid-email");
    await submitEmailForm();

    alert = container.querySelector('[data-testid="email-error-message"]');
    expect(alert?.textContent).toBe("有効なメールアドレスを入力してください");
    expect(updateUserSpy).not.toHaveBeenCalled();
  });

  it("sends a confirmation email and shows the pending state", async () => {
    const updateUserMock = vi.fn().mockResolvedValue({
      data: { user: { new_email: "next@example.com" } },
      error: null,
    });
    vi.spyOn(supabase.auth, "updateUser").mockImplementation(updateUserMock);

    await act(async () => {
      root!.render(<SecuritySettingsSection user={buildUser()} showToast={mockShowToast} />);
    });

    const input = setEmailInput("  next@example.com  ");
    await submitEmailForm();

    expect(updateUserMock).toHaveBeenCalledWith(
      { email: "next@example.com" },
      { emailRedirectTo: `${window.location.origin}/settings` },
    );
    expect(container.querySelector('[data-testid="email-change-pending"]')?.textContent).toContain(
      "next@example.com",
    );
    expect(input.value).toBe("");
    expect(mockShowToast).toHaveBeenCalledWith(
      "確認メールを送信しました。メール内のリンクをクリックして変更を完了してください",
    );
  });

  it("localizes duplicate-email and rate-limit Auth errors", async () => {
    await act(async () => {
      root!.render(<SecuritySettingsSection user={buildUser()} showToast={mockShowToast} />);
    });

    vi.spyOn(supabase.auth, "updateUser").mockResolvedValueOnce({
      data: { user: null },
      error: {
        name: "AuthApiError",
        message: "A user with this email address has already been registered",
        code: "email_exists",
        status: 422,
      } as any,
    });
    setEmailInput("taken@example.com");
    await submitEmailForm();

    expect(container.querySelector('[data-testid="email-error-message"]')?.textContent).toBe(
      "このメールアドレスはすでに使用されています",
    );
    expect(mockShowToast).toHaveBeenCalledWith("このメールアドレスはすでに使用されています");

    vi.spyOn(supabase.auth, "updateUser").mockResolvedValueOnce({
      data: { user: null },
      error: {
        name: "AuthApiError",
        message: "For security purposes, you can only request this after 55 seconds.",
        code: "over_email_send_rate_limit",
        status: 429,
      } as any,
    });
    setEmailInput("again@example.com");
    await submitEmailForm();

    expect(container.querySelector('[data-testid="email-error-message"]')?.textContent).toBe(
      "短時間に複数回送信されたため一時的に制限されています。しばらくしてから再度お試しください",
    );
  });

  it("warns Google-only accounts but still allows the change", async () => {
    const googleUser = buildUser({
      email: "google-user@example.com",
      identities: [{ provider: "google" }] as any,
      app_metadata: { provider: "google", providers: ["google"] },
    });
    const updateUserMock = vi
      .fn()
      .mockResolvedValue({ data: { user: { new_email: "another@example.com" } }, error: null });
    vi.spyOn(supabase.auth, "updateUser").mockImplementation(updateUserMock);

    await act(async () => {
      root!.render(<SecuritySettingsSection user={googleUser} showToast={mockShowToast} />);
    });

    expect(container.textContent).toContain(
      "ここでメールアドレスを変更しても Google アカウント側のメールアドレスは変更されません",
    );

    setEmailInput("another@example.com");
    await submitEmailForm();

    expect(updateUserMock).toHaveBeenCalledWith(
      { email: "another@example.com" },
      { emailRedirectTo: `${window.location.origin}/settings` },
    );
  });

  it("reports a partially confirmed email change and cleans up the URL", async () => {
    window.history.replaceState(
      null,
      "",
      "/settings?tab=security#message=Confirmation+link+accepted.+Please+proceed&type=email_change",
    );

    await act(async () => {
      root!.render(<SecuritySettingsSection user={buildUser()} showToast={mockShowToast} />);
    });

    const notice = container.querySelector('[data-testid="email-change-redirect-notice"]');
    expect(notice?.textContent).toContain("もう一方のメールアドレスに届いた確認リンクもクリック");
    expect(notice?.getAttribute("role")).toBe("status");
    expect(mockShowToast).toHaveBeenCalledWith(
      "確認を受け付けました。もう一方のメールアドレスに届いた確認リンクもクリックすると変更が完了します。",
    );
    expect(window.location.hash).toBe("");
    expect(window.location.search).toBe("?tab=security");
  });

  it("reports an expired confirmation link and cleans up the URL", async () => {
    window.history.replaceState(
      null,
      "",
      "/settings#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid",
    );

    await act(async () => {
      root!.render(<SecuritySettingsSection user={buildUser()} showToast={mockShowToast} />);
    });

    const notice = container.querySelector('[data-testid="email-change-redirect-notice"]');
    expect(notice?.textContent).toBe(
      "確認リンクの有効期限が切れているか無効です。再度メールアドレス変更をお試しください。",
    );
    expect(notice?.getAttribute("role")).toBe("alert");
    expect(window.location.hash).toBe("");
    expect(window.location.search).toBe("");
  });

  it("syncs pending email when user.new_email arrives asynchronously and clears it once confirmed", async () => {
    await act(async () => {
      root!.render(<SecuritySettingsSection user={buildUser()} showToast={mockShowToast} />);
    });
    expect(container.querySelector('[data-testid="email-change-pending"]')).toBeNull();

    await act(async () => {
      root!.render(
        <SecuritySettingsSection
          user={buildUser({ new_email: "async-next@example.com" })}
          showToast={mockShowToast}
        />,
      );
    });
    expect(container.querySelector('[data-testid="email-change-pending"]')?.textContent).toContain(
      "async-next@example.com",
    );

    await act(async () => {
      root!.render(
        <SecuritySettingsSection
          user={buildUser({ email: "async-next@example.com", new_email: undefined })}
          showToast={mockShowToast}
        />,
      );
    });
    expect(container.querySelector('[data-testid="email-change-pending"]')).toBeNull();
    expect(container.querySelector('[data-testid="current-email"]')?.textContent).toBe(
      "async-next@example.com",
    );
  });
});
