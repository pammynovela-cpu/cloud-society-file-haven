import { supabase } from "@/integrations/supabase/client";
import { storage } from "@/lib/storage";

// The profile photo lives in the private "files" bucket, inside the person's own folder.
// profiles.avatar_path is the single source of truth for where it is.
const BUCKET = "files";
export const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
const EXTENSION_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
export const AVATAR_ACCEPT = Object.keys(EXTENSION_BY_TYPE).join(",");

export function avatarFolder(userId: string): string {
  return `${userId}/profile-avatar/`;
}

/** True only for a photo stored inside this person's own profile-photo folder. */
export function isOwnAvatarPath(userId: string, path: string | null | undefined): path is string {
  if (!userId || !path) return false;
  const folder = avatarFolder(userId);
  const rest = path.slice(folder.length);
  return path.startsWith(folder) && rest.length > 0 && !rest.includes("/") && !rest.includes("..");
}

export type AvatarValidation = { ok: true; extension: string } | { ok: false; error: string };

export function validateAvatarFile(file: { type: string; size: number }): AvatarValidation {
  const extension = EXTENSION_BY_TYPE[file.type];
  if (!extension) return { ok: false, error: "Escolha uma imagem JPG, PNG ou WebP." };
  if (file.size === 0) return { ok: false, error: "Esta imagem está vazia. Escolha outra foto." };
  if (file.size > AVATAR_MAX_BYTES) return { ok: false, error: "A foto deve ter no máximo 5 MB." };
  return { ok: true, extension };
}

/** Turns a storage failure into a message that says what actually went wrong. */
export function describeAvatarUploadError(error: unknown): string {
  const raw = error as { message?: unknown; status?: unknown; statusCode?: unknown } | null;
  const message = typeof raw?.message === "string" ? raw.message.toLowerCase() : "";
  const status = Number(raw?.status ?? raw?.statusCode ?? 0);
  if (message.includes("failed to fetch") || message.includes("network") || message.includes("load failed")) {
    return "Sem conexão com o armazenamento. Verifique sua internet e tente de novo.";
  }
  if (status === 413 || message.includes("exceeded the maximum") || message.includes("too large")) {
    return "A foto é maior do que o armazenamento aceita. Escolha uma imagem menor.";
  }
  if (status === 415 || message.includes("mime type")) {
    return "O armazenamento não aceitou este tipo de imagem. Use JPG, PNG ou WebP.";
  }
  if (status === 401 || message.includes("jwt") || message.includes("unauthorized")) {
    return "Sua sessão expirou. Entre novamente e tente enviar a foto.";
  }
  if (status === 403 || message.includes("row-level security") || message.includes("not authorized")) {
    return "O armazenamento recusou o envio para a sua pasta. Saia, entre novamente e tente de novo.";
  }
  return "Não foi possível enviar a foto. Tente novamente em instantes.";
}

const urls = new Map<string, string>();

/** Forget every loaded photo (sign-out). */
export function clearAvatars() {
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
}

/**
 * Local URL of the photo, read through the signed-in person's own access to the private
 * bucket (checked on every request). No shareable or signed link is created.
 */
export async function loadAvatarUrl(path: string): Promise<string> {
  const cached = urls.get(path);
  if (cached) return cached;
  const url = URL.createObjectURL(await storage.download(path));
  urls.set(path, url);
  return url;
}

/**
 * Uploads the new photo, records it on the profile and only then removes the previous one,
 * so a failure at any step leaves the photo that was already there untouched.
 */
export async function saveAvatar(userId: string, file: File, previousPath: string | null): Promise<string> {
  const valid = validateAvatarFile(file);
  if (!valid.ok) throw new Error(valid.error);
  const path = `${avatarFolder(userId)}${crypto.randomUUID()}.${valid.extension}`;

  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type,
    cacheControl: "3600",
    upsert: false,
  });
  if (uploadError) {
    console.error("Falha ao enviar a foto de perfil:", uploadError.message);
    throw new Error(describeAvatarUploadError(uploadError));
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({ avatar_path: path })
    .eq("id", userId)
    .select("id");
  if (error || data.length === 0) {
    if (error) console.error("Falha ao gravar a foto no perfil:", error.code, error.message);
    await supabase.storage.from(BUCKET).remove([path]).catch(() => undefined);
    throw new Error(
      error
        ? "A foto foi enviada, mas não foi possível gravá-la no seu perfil. Sua foto anterior foi mantida."
        : "Seu perfil não foi encontrado para gravar a foto. Saia e entre novamente.",
    );
  }

  urls.set(path, URL.createObjectURL(file));
  if (previousPath && previousPath !== path && isOwnAvatarPath(userId, previousPath)) {
    // Best effort: the new photo is already saved, so a leftover old file is not an error.
    const { error: removeError } = await supabase.storage.from(BUCKET).remove([previousPath]);
    if (removeError) console.warn("A foto anterior não pôde ser removida:", removeError.message);
    const old = urls.get(previousPath);
    if (old) {
      URL.revokeObjectURL(old);
      urls.delete(previousPath);
    }
  }
  return path;
}
