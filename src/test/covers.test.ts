import { describe, expect, it } from "vitest";
import { coverKind, coverSource } from "@/lib/files/covers";

const file = (name: string, mime: string | null, size = 1000, path: string | null = "u/f") => ({
  owner_id: "u", kind: "file", name, mime_type: mime, size_bytes: size, storage_path: path,
});

describe("file covers", () => {
  it("builds real covers only for images, PDFs and videos", () => {
    expect(coverSource(file("foto.JPG", "image/jpeg"))).toBe("image");
    expect(coverSource(file("contrato.pdf", "application/pdf"))).toBe("pdf");
    expect(coverSource(file("clipe.mp4", "video/mp4"))).toBe("video");
    expect(coverSource(file("musica.mp3", "audio/mpeg"))).toBeNull();
    expect(coverSource(file("relatorio.docx", null))).toBeNull();
  });
  it("never invents a cover for folders, missing files or files too large to read", () => {
    expect(coverSource({ ...file("Pasta", null), kind: "folder" })).toBeNull();
    expect(coverSource(file("foto.png", "image/png", 1000, null))).toBeNull();
    expect(coverSource(file("filme.mp4", "video/mp4", 40 * 1024 * 1024))).toBeNull();
  });
  it("gives office and other formats their own card type", () => {
    expect(coverKind(file("a.docx", null))).toBe("doc");
    expect(coverKind(file("a.xlsx", null))).toBe("sheet");
    expect(coverKind(file("a.pptx", null))).toBe("slides");
    expect(coverKind(file("a.zip", null))).toBe("archive");
    expect(coverKind(file("a.bin", null))).toBe("other");
  });
});
