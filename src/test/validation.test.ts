import { describe, expect, it } from "vitest";
import { MAX_FILE_BYTES, validateItemName, validateUpload } from "@/lib/files/validation";

describe("validação de nomes", () => {
  it("recusa nomes vazios, com barras ou longos demais", () => {
    expect(validateItemName("   ").ok).toBe(false);
    expect(validateItemName("a/b").ok).toBe(false);
    expect(validateItemName("a\\b").ok).toBe(false);
    expect(validateItemName("..").ok).toBe(false);
    expect(validateItemName("x".repeat(201)).ok).toBe(false);
  });

  it("aceita e apara um nome comum", () => {
    expect(validateItemName("  Fotos 2026 ")).toEqual({ ok: true, name: "Fotos 2026" });
  });
});

describe("validação de upload", () => {
  it("recusa arquivos acima de 50 MB", () => {
    expect(validateUpload({ name: "video.mp4", size: MAX_FILE_BYTES + 1 }).ok).toBe(false);
    expect(validateUpload({ name: "video.mp4", size: MAX_FILE_BYTES }).ok).toBe(true);
  });

  it("recusa tipos executáveis, sem diferenciar maiúsculas", () => {
    expect(validateUpload({ name: "instalar.EXE", size: 10 }).ok).toBe(false);
    expect(validateUpload({ name: "script.bat", size: 10 }).ok).toBe(false);
    expect(validateUpload({ name: "relatorio.pdf", size: 10 }).ok).toBe(true);
  });
});
