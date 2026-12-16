import { describe, expect, it } from "vitest";
import { describeAuthError } from "@/lib/auth-errors";

describe("describeAuthError", () => {
  it("names a missing login configuration instead of blaming the password", () => {
    const text = describeAuthError(new Error("Missing Supabase environment variable(s): SUPABASE_URL"), "entrar");
    expect(text).toContain("indisponível");
    expect(text).not.toContain("SUPABASE");
  });
  it("distinguishes wrong credentials, unconfirmed e-mail and rate limits", () => {
    expect(describeAuthError({ code: "invalid_credentials" }, "entrar")).toContain("incorretos");
    expect(describeAuthError({ code: "email_not_confirmed" }, "entrar")).toContain("Confirme seu e-mail");
    expect(describeAuthError({ status: 429 }, "entrar")).toContain("Muitas tentativas");
  });
  it("reports connection failures", () => {
    expect(describeAuthError(new TypeError("Failed to fetch"), "entrar")).toContain("conectar");
  });
});
