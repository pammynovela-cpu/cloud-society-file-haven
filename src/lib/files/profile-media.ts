import { supabase } from "@/integrations/supabase/client";
import { storage } from "@/lib/storage";

// The profile photo and the profile cover live in the private "files" bucket, each inside a
// folder of the person's own area. profiles.avatar_path / profiles.banner_path are the single
// source of truth for where they are.
const BUCKET = "files";
export type ProfileMediaKind = "avatar" | "banner";
const FOLDER: Record<ProfileMediaKind, string> = { avatar: "profile-avatar", banner: "profile-banner" };
const NOUN: Record<ProfileMediaKind, { the: string; previous: string }> = {
  avatar: { the: "A foto", previous: "Sua foto anterior foi mantida." },
  banner: { the: "A capa", previous: "Sua capa anterior foi mantida." },
};

export const PROFILE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const EXTENSION_BY_TYPE: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
export const PROFILE_IMAGE_ACCEPT = Object.keys(EXTENSION_BY_TYPE).join(",");

export function profileMediaFolder(kind: ProfileMediaKind, userId: string): string {
  return `${userId}/${FOLDER[kind]}/`;
}

/** True only for a file stored directly inside this person's own folder for that kind. */
export function isOwnMediaPath(
  kind: ProfileMediaKind,
  userId: string,
  path: string | null | undefined,
): path is string {
  if (!userId || !path) return false;
  const folder = profileMediaFolder(kind, userId);
  const rest = path.slice(folder.length);
  return path.startsWith(folder) && rest.length > 0 && !rest.includes("/") && !rest.includes("..");
}

export type ImageValidation = { ok: true; extension: string } | { ok: false; error: string };

export function validateProfileImage(file: { type: string; size: number }): ImageValidation {
  const extension = EXTENSION_BY_TYPE[file.type];
  if (!extension) return { ok: false, error: "Escolha uma imagem JPG, PNG ou WebP." };
  if (file.size === 0) return { ok: false, error: "Esta imagem está vazia. Escolha outra." };
  if (file.size > PROFILE_IMAGE_MAX_BYTES) return { ok: false, error: "A imagem deve ter no máximo 5 MB." };
  return { ok: true, extension };
}

/** Turns a storage failure into a message that says what actually went wrong. */
export function describeUploadError(error: unknown): string {
  const raw = error as { message?: unknown; status?: unknown; statusCode?: unknown } | null;
  const message = typeof raw?.message === "string" ? raw.message.toLowerCase() : "";
  const status = Number(raw?.status ?? raw?.statusCode ?? 0);
  if (message.includes("failed to fetch") || message.includes("network") || message.includes("load failed")) {
    return "Sem conexão com o armazenamento. Verifique sua internet e tente de novo.";
  }
  if (status === 413 || message.includes("exceeded the maximum") || message.includes("too large")) {
    return "A imagem é maior do que o armazenamento aceita. Escolha uma imagem menor.";
  }
  if (status === 415 || message.includes("mime type")) {
    return "O armazenamento não aceitou este tipo de imagem. Use JPG, PNG ou WebP.";
  }
  if (status === 401 || message.includes("jwt") || message.includes("unauthorized")) {
    return "Sua sessão expirou. Entre novamente e tente enviar a imagem.";
  }
  if (status === 403 || message.includes("row-level security") || message.includes("not authorized")) {
    return "O armazenamento recusou o envio para a sua pasta. Saia, entre novamente e tente de novo.";
  }
  return "Não foi possível enviar a imagem. Tente novamente em instantes.";
}

const urls = new Map<string, string>();

/** Forget every loaded photo and cover (sign-out). */
export function clearProfileMedia() {
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
}

/**
 * Local URL of the image, read through the signed-in person's own access to the private
 * bucket (checked on every request). No shareable or signed link is created.
 */
export async function loadProfileMediaUrl(path: string): Promise<string> {
  const cached = urls.get(path);
  if (cached) return cached;
  const url = URL.createObjectURL(await storage.download(path));
  urls.set(path, url);
  return url;
}

/**
 * Uploads the new image, records it on the profile and only then removes the previous one,
 * so a failure at any step leaves the image that was already there untouched.
 */
export async function saveProfileMedia(
  kind: ProfileMediaKind,
  userId: string,
  file: Blob,
  previousPath: string | null,
): Promise<string> {
  const valid = validateProfileImage(file);
  if (!valid.ok) throw new Error(valid.error);
  const path = `${profileMediaFolder(kind, userId)}${crypto.randomUUID()}.${valid.extension}`;

  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, {
    contentType: file.type,
    cacheControl: "3600",
    upsert: false,
  });
  if (uploadError) {
    console.error(`Falha ao enviar (${kind}):`, uploadError.message);
    throw new Error(`${describeUploadError(uploadError)} ${NOUN[kind].previous}`);
  }

  const { data, error } = await supabase
    .from("profiles")
    .update(kind === "avatar" ? { avatar_path: path } : { banner_path: path })
    .eq("id", userId)
    .select("id");
  if (error || data.length === 0) {
    if (error) console.error(`Falha ao gravar no perfil (${kind}):`, error.code, error.message);
    await supabase.storage.from(BUCKET).remove([path]).catch(() => undefined);
    throw new Error(
      error
        ? `${NOUN[kind].the} foi enviada, mas não foi possível gravá-la no seu perfil. ${NOUN[kind].previous}`
        : "Seu perfil não foi encontrado para gravar a imagem. Saia e entre novamente.",
    );
  }

  urls.set(path, URL.createObjectURL(file));
  if (previousPath && previousPath !== path && isOwnMediaPath(kind, userId, previousPath)) {
    // Best effort: the new image is already saved, so a leftover old file is not an error.
    const { error: removeError } = await supabase.storage.from(BUCKET).remove([previousPath]);
    if (removeError) console.warn("A imagem anterior não pôde ser removida:", removeError.message);
    const old = urls.get(previousPath);
    if (old) {
      URL.revokeObjectURL(old);
      urls.delete(previousPath);
    }
  }
  return path;
}
