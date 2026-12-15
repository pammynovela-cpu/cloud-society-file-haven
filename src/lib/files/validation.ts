// Mirrors the rules enforced in the database (items_guard) and in the storage bucket limit.
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_NAME_LENGTH = 200;
export const BLOCKED_EXTENSIONS = [
  "exe", "msi", "bat", "cmd", "com", "scr", "pif", "cpl", "dll",
  "vbs", "vbe", "jse", "wsf", "wsh", "ps1", "lnk", "hta", "reg",
] as const;

export type Validation = { ok: true; name: string } | { ok: false; error: string };

export function fileExtension(name: string): string {
  const match = /\.([^.]+)$/.exec(name);
  return match?.[1]?.toLowerCase() ?? "";
}

export function validateItemName(raw: string): Validation {
  const name = raw.trim();
  if (name.length === 0) return { ok: false, error: "Informe um nome." };
  if (name.length > MAX_NAME_LENGTH) {
    return { ok: false, error: `O nome pode ter no máximo ${MAX_NAME_LENGTH} caracteres.` };
  }
  if (name === "." || name === "..") return { ok: false, error: "Este nome não é permitido." };
  // eslint-disable-next-line no-control-regex
  if (/[/\\\u0000-\u001f\u007f]/.test(name)) {
    return { ok: false, error: "O nome não pode conter barras nem caracteres de controle." };
  }
  return { ok: true, name };
}

export function validateFileName(raw: string): Validation {
  const result = validateItemName(raw);
  if (!result.ok) return result;
  if ((BLOCKED_EXTENSIONS as readonly string[]).includes(fileExtension(result.name))) {
    return { ok: false, error: "Este tipo de arquivo não é permitido." };
  }
  return result;
}

export function validateUpload(
  file: { name: string; size: number },
  maxBytes: number = MAX_FILE_BYTES,
): Validation {
  const result = validateFileName(file.name);
  if (!result.ok) return result;
  if (file.size > maxBytes) {
    const mb = Math.floor(maxBytes / (1024 * 1024));
    return { ok: false, error: `O arquivo ultrapassa o limite de ${mb} MB por arquivo.` };
  }
  return result;
}
