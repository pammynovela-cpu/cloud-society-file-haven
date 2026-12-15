import { supabase } from "@/integrations/supabase/client";
import { MAX_FILE_BYTES } from "@/lib/files/validation";
import type { StorageProvider } from "./types";

const BUCKET = "files";

export const cloudStorageProvider: StorageProvider = {
  id: "lovable-cloud",
  label: "Lovable Cloud",
  maxFileBytes: MAX_FILE_BYTES,

  async upload(path, file) {
    const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });
    if (error) throw new Error("Não foi possível enviar o arquivo. Tente novamente.");
  },

  async remove(paths) {
    for (let i = 0; i < paths.length; i += 100) {
      const { error } = await supabase.storage.from(BUCKET).remove(paths.slice(i, i + 100));
      if (error) throw new Error("Não foi possível remover os arquivos do armazenamento.");
    }
  },

  async createSignedUrl(path, options) {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(
        path,
        options.expiresInSeconds,
        options.downloadName ? { download: options.downloadName } : undefined,
      );
    if (error || !data?.signedUrl) {
      throw new Error("Não foi possível abrir este arquivo. Verifique se você ainda tem acesso.");
    }
    return data.signedUrl;
  },

  // This provider does not expose total capacity to the app, so nothing is reported.
  async getCapacity() {
    return null;
  },
};
