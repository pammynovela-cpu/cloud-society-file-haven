import { describe, expect, it } from "vitest";
import { BANNER_CENTER, clampCenter, dragCenter, sourceRect, visibleFraction } from "@/lib/files/banner-frame";
import { PROFILE_IMAGE_MAX_BYTES, describeUploadError, isOwnMediaPath, validateProfileImage } from "@/lib/files/profile-media";

const ME = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";

describe("foto e capa do perfil", () => {
  it("só aceita a foto guardada na pasta de fotos da própria pessoa", () => {
    expect(isOwnMediaPath("avatar", ME, `${ME}/profile-avatar/a.jpg`)).toBe(true);
    expect(isOwnMediaPath("avatar", ME, `${OTHER}/profile-avatar/a.jpg`)).toBe(false);
    expect(isOwnMediaPath("avatar", ME, `${ME}/a.jpg`)).toBe(false);
    expect(isOwnMediaPath("avatar", ME, `${ME}/profile-avatar/../../${OTHER}/a.jpg`)).toBe(false);
    expect(isOwnMediaPath("avatar", ME, `${ME}/profile-avatar/`)).toBe(false);
    expect(isOwnMediaPath("avatar", ME, null)).toBe(false);
  });
  it("só aceita a capa guardada na pasta de capas da própria pessoa", () => {
    expect(isOwnMediaPath("banner", ME, `${ME}/profile-banner/c.webp`)).toBe(true);
    expect(isOwnMediaPath("banner", ME, `${OTHER}/profile-banner/c.webp`)).toBe(false);
    expect(isOwnMediaPath("banner", ME, `${ME}/profile-avatar/c.webp`)).toBe(false);
    expect(isOwnMediaPath("banner", ME, `${ME}/profile-banner/x/c.webp`)).toBe(false);
    expect(isOwnMediaPath("banner", ME, undefined)).toBe(false);
  });
  it("aceita JPG, PNG e WebP de até 5 MB e recusa o resto", () => {
    expect(validateProfileImage({ type: "image/jpeg", size: 1000 })).toEqual({ ok: true, extension: "jpg" });
    expect(validateProfileImage({ type: "image/png", size: PROFILE_IMAGE_MAX_BYTES })).toEqual({ ok: true, extension: "png" });
    expect(validateProfileImage({ type: "image/webp", size: 1000 })).toEqual({ ok: true, extension: "webp" });
    expect(validateProfileImage({ type: "image/gif", size: 1000 }).ok).toBe(false);
    expect(validateProfileImage({ type: "image/png", size: PROFILE_IMAGE_MAX_BYTES + 1 }).ok).toBe(false);
    expect(validateProfileImage({ type: "image/png", size: 0 }).ok).toBe(false);
  });
  it("explica o motivo real quando o envio falha", () => {
    expect(describeUploadError({ message: "new row violates row-level security policy", statusCode: "403" })).toMatch(/recusou/);
    expect(describeUploadError({ message: "The object exceeded the maximum allowed size", statusCode: "413" })).toMatch(/maior/);
    expect(describeUploadError(new TypeError("Failed to fetch"))).toMatch(/conexão/);
  });
});

describe("enquadramento da capa", () => {
  const square = { width: 1200, height: 1200 };
  it("centralizado, recorta a faixa do meio na proporção 3:1", () => {
    const rect = sourceRect(square, 1, BANNER_CENTER);
    expect(rect.x).toBeCloseTo(0);
    expect(rect.y).toBeCloseTo(400);
    expect(rect.width).toBeCloseTo(1200);
    expect(rect.height).toBeCloseTo(400);
  });
  it("o zoom reduz a área recortada mantendo a proporção", () => {
    const rect = sourceRect(square, 2, BANNER_CENTER);
    expect(rect.x).toBeCloseTo(300);
    expect(rect.y).toBeCloseTo(500);
    expect(rect.width).toBeCloseTo(600);
    expect(rect.height).toBeCloseTo(200);
  });
  it("nunca deixa o enquadramento sair da imagem ao arrastar", () => {
    const visible = visibleFraction(square, 1);
    const dragged = dragCenter(BANNER_CENTER, { x: 0, y: 100000 }, { width: 600, height: 200 }, visible);
    expect(dragged.y).toBeCloseTo(1 / 6);
    expect(sourceRect(square, 1, dragged).y).toBeCloseTo(0);
    const clamped = clampCenter({ x: 5, y: -5 }, visible);
    expect(clamped.x).toBeCloseTo(0.5);
    expect(clamped.y).toBeCloseTo(1 / 6);
  });
});
