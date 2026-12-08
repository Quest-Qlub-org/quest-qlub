import { describe, it, expect } from "vite-plus/test";
import {
  validateContactForm,
  validateEmailChange,
  validatePassword,
  normalizeHandle,
  normalizeXAccount,
} from "./validation";

describe("validateContactForm", () => {
  const validInput = {
    name: "山田 太郎",
    email: "taro@example.com",
    subject: "サービスについてのお問い合わせ",
    body: "記事の投稿手順について質問があります。",
  };

  it("returns isValid: true for valid input", () => {
    const result = validateContactForm(validInput);
    expect(result.isValid).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it("rejects empty or whitespace-only fields", () => {
    expect(validateContactForm({ ...validInput, name: "" }).isValid).toBe(false);
    expect(validateContactForm({ ...validInput, name: "   " }).isValid).toBe(false);
    expect(validateContactForm({ ...validInput, email: "" }).isValid).toBe(false);
    expect(validateContactForm({ ...validInput, subject: "" }).isValid).toBe(false);
    expect(validateContactForm({ ...validInput, body: "" }).isValid).toBe(false);
  });

  it("rejects invalid email formats", () => {
    expect(validateContactForm({ ...validInput, email: "invalid-email" }).isValid).toBe(false);
    expect(validateContactForm({ ...validInput, email: "@no-user.com" }).isValid).toBe(false);
    expect(validateContactForm({ ...validInput, email: "no-domain@" }).isValid).toBe(false);
    expect(validateContactForm({ ...validInput, email: "spaces in@email.com" }).isValid).toBe(
      false,
    );
  });

  it("rejects fields exceeding character length limits", () => {
    // name > 100
    expect(validateContactForm({ ...validInput, name: "a".repeat(101) }).isValid).toBe(false);
    // subject > 200
    expect(validateContactForm({ ...validInput, subject: "a".repeat(201) }).isValid).toBe(false);
    // body > 5000
    expect(validateContactForm({ ...validInput, body: "a".repeat(5001) }).isValid).toBe(false);
  });

  it("rejects CRLF header injection vectors in name, email, and subject", () => {
    expect(
      validateContactForm({ ...validInput, email: "victim@example.com\r\nBcc: evil@attacker.com" })
        .isValid,
    ).toBe(false);
    expect(validateContactForm({ ...validInput, name: "Taro\nYamada" }).isValid).toBe(false);
    expect(validateContactForm({ ...validInput, subject: "Test\r\nSubject" }).isValid).toBe(false);
  });
});

describe("validateEmailChange", () => {
  it("accepts a valid email and trims surrounding whitespace", () => {
    const result = validateEmailChange("  new-address@example.com  ", "old@example.com");
    expect(result.isValid).toBe(true);
    expect(result.normalizedEmail).toBe("new-address@example.com");
    expect(result.error).toBeUndefined();
  });

  it("rejects empty or whitespace-only input", () => {
    expect(validateEmailChange("").error).toBe("メールアドレスを入力してください");
    expect(validateEmailChange("   ").error).toBe("メールアドレスを入力してください");
    expect(validateEmailChange("", "current@example.com").isValid).toBe(false);
  });

  it("rejects invalid email formats", () => {
    for (const email of ["invalid-email", "@no-user.com", "no-domain@", "spaces in@email.com"]) {
      const result = validateEmailChange(email);
      expect(result.isValid).toBe(false);
      expect(result.error).toBe("有効なメールアドレスを入力してください");
    }
  });

  it("rejects CRLF header injection vectors", () => {
    const result = validateEmailChange("victim@example.com\r\nBcc: evil@attacker.com");
    expect(result.isValid).toBe(false);
    expect(result.error).toBe("有効なメールアドレスを入力してください");
  });

  it("rejects addresses longer than 254 characters", () => {
    const tooLong = `${"a".repeat(246)}@example.com`;
    expect(tooLong.length).toBe(258);
    expect(validateEmailChange(tooLong).isValid).toBe(false);
    expect(validateEmailChange(`${"a".repeat(242)}@example.com`).isValid).toBe(true);
  });

  it("rejects the current email case-insensitively", () => {
    const result = validateEmailChange("Current@Example.com", "current@example.com");
    expect(result.isValid).toBe(false);
    expect(result.error).toBe("現在登録されているメールアドレスと同じです");
  });

  it("accepts any address when no current email is known", () => {
    expect(validateEmailChange("any@example.com", null).isValid).toBe(true);
    expect(validateEmailChange("any@example.com", undefined).isValid).toBe(true);
  });
});

describe("validatePassword", () => {
  it("returns isValid: true for passwords with 8 or more characters", () => {
    expect(validatePassword("password123").isValid).toBe(true);
    expect(validatePassword("12345678").isValid).toBe(true);
  });

  it("rejects passwords shorter than 8 characters", () => {
    const result = validatePassword("1234567");
    expect(result.isValid).toBe(false);
    expect(result.error).toContain("8文字以上");
  });

  it("rejects empty password", () => {
    const result = validatePassword("");
    expect(result.isValid).toBe(false);
    expect(result.error).toBe("パスワードを入力してください");
  });
});

describe("normalizeHandle / normalizeXAccount", () => {
  it("strips leading @, whitespace, URL prefixes, and query/fragment parts", () => {
    expect(normalizeHandle("  @quest_qlub  ")).toBe("quest_qlub");
    expect(normalizeXAccount("https://x.com/quest_qlub?s=20")).toBe("quest_qlub");
    expect(normalizeXAccount("https://twitter.com/@quest_qlub/status/123")).toBe("quest_qlub");
    expect(normalizeHandle(null)).toBe("");
    expect(normalizeHandle(undefined)).toBe("");
  });
});
