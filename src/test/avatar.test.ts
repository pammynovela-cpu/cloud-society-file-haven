import { describe, expect, it } from "vitest";
import { AVATAR_MAX_BYTES, describeAvatarUploadError, isOwnAvatarPath, validateAvatarFile } from "@/lib/files/avatar";

const ME = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";

describe("foto de perfil", () => {
  it("só aceita a foto guardada na pasta de fotos da própria pessoa", () => {
    expect(isOwnAvatarPath(ME, `${ME}/profile-avatar/a.jpg`)).toBe(true);
    expect(isOwnAvatarPath(ME, `${OTHER}/profile-avatar/a.jpg`)).toBe(false);
    expect(isOwnAvatarPath(ME, `${ME}/a.jpg`)).toBe(false);
    expect(isOwnAvatarPath(ME, `${ME}/profile-avatar/../../${OTHER}/a.jpg`)).toBe(false);
    expect(isOwnAvatarPath(ME, `${ME}/profile-avatar/`)).toBe(false);
    expect(isOwnAvatarPath(ME, null)).toBe(false);
  });
  it("aceita JPG, PNG e WebP de até 5 MB e recusa o resto", () => {
    expect(validateAvatarFile({ type: "image/jpeg", size: 1000 })).toEqual({ ok: true, extension: "jpg" });
    expect(validateAvatarFile({ type: "image/png", size: AVATAR_MAX_BYTES })).toEqual({ ok: true, extension: "png" });
    expect(validateAvatarFile({ type: "image/webp", size: 1000 })).toEqual({ ok: true, extension: "webp" });
    expect(validateAvatarFile({ type: "image/gif", size: 1000 }).ok).toBe(false);
    expect(validateAvatarFile({ type: "image/png", size: AVATAR_MAX_BYTES + 1 }).ok).toBe(false);
    expect(validateAvatarFile({ type: "image/png", size: 0 }).ok).toBe(false);
  });
  it("explica o motivo real quando o envio falha", () => {
    expect(describeAvatarUploadError({ message: "new row violates row-level security policy", statusCode: "403" })).toMatch(/recusou/);
    expect(describeAvatarUploadError({ message: "The object exceeded the maximum allowed size", statusCode: "413" })).toMatch(/maior/);
    expect(describeAvatarUploadError(new TypeError("Failed to fetch"))).toMatch(/conexão/);
  });
});
