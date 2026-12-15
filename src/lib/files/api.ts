import type { PostgrestError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { storage } from "@/lib/storage";
import { validateFileName, validateItemName, validateUpload } from "./validation";

export type Item = Tables<"items">;
export type Share = Tables<"shares">;
export type Profile = Tables<"profiles">;
export type SortKey = "name" | "date" | "size";
export type SortDir = "asc" | "desc";
export type ViewMode = "list" | "grid";
export type Permission = "view" | "edit";

const SORT_COLUMN = { name: "name", date: "updated_at", size: "size_bytes" } as const;

/** Database guards raise their own Portuguese messages (P0001); anything else gets a generic one. */
function toError(error: PostgrestError, fallback: string): Error {
  if (error.code === "P0001" && error.message) return new Error(error.message);
  if (error.code === "23505") return new Error("Este item já está compartilhado com esse e-mail.");
  if (error.code === "23514") return new Error("O nome informado não é permitido.");
  return new Error(fallback);
}

const NO_ACCESS = "Você não tem permissão para alterar este item.";

// ---------- Listing ----------

export async function listFolder(args: {
  userId: string;
  folderId: string | null;
  sort: SortKey;
  dir: SortDir;
}): Promise<Item[]> {
  let query = supabase.from("items").select("*").is("trashed_at", null);
  query = args.folderId
    ? query.eq("parent_id", args.folderId)
    : query.eq("owner_id", args.userId).is("parent_id", null);
  const { data, error } = await query
    .order("kind", { ascending: false })
    .order(SORT_COLUMN[args.sort], { ascending: args.dir === "asc" })
    .order("id");
  if (error) throw toError(error, "Não foi possível carregar os itens.");
  return data;
}

export async function searchItems(args: {
  userId: string;
  term: string;
  sort: SortKey;
  dir: SortDir;
}): Promise<Item[]> {
  const pattern = `%${args.term.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
  const { data, error } = await supabase
    .from("items")
    .select("*")
    .eq("owner_id", args.userId)
    .is("trashed_at", null)
    .ilike("name", pattern)
    .order("kind", { ascending: false })
    .order(SORT_COLUMN[args.sort], { ascending: args.dir === "asc" })
    .order("id")
    .limit(200);
  if (error) throw toError(error, "Não foi possível realizar a busca.");
  return data;
}

export async function listRecents(userId: string, limit = 50): Promise<Item[]> {
  const { data, error } = await supabase
    .from("items")
    .select("*")
    .eq("owner_id", userId)
    .eq("kind", "file")
    .is("trashed_at", null)
    .order("updated_at", { ascending: false })
    .order("id")
    .limit(limit);
  if (error) throw toError(error, "Não foi possível carregar os arquivos recentes.");
  return data;
}

export async function listFavorites(userId: string): Promise<Item[]> {
  const { data, error } = await supabase
    .from("items")
    .select("*")
    .eq("owner_id", userId)
    .eq("is_favorite", true)
    .is("trashed_at", null)
    .order("kind", { ascending: false })
    .order("name")
    .order("id");
  if (error) throw toError(error, "Não foi possível carregar os favoritos.");
  return data;
}

export async function listTrash(): Promise<Item[]> {
  const { data, error } = await supabase.rpc("my_trash");
  if (error) throw toError(error, "Não foi possível carregar a lixeira.");
  return data;
}

export async function listOwnFolders(userId: string, parentId: string | null): Promise<Item[]> {
  let query = supabase
    .from("items")
    .select("*")
    .eq("owner_id", userId)
    .eq("kind", "folder")
    .is("trashed_at", null);
  query = parentId ? query.eq("parent_id", parentId) : query.is("parent_id", null);
  const { data, error } = await query.order("name").order("id");
  if (error) throw toError(error, "Não foi possível carregar as pastas.");
  return data;
}

export interface Ancestor {
  id: string;
  name: string;
  owner_id: string;
}

export async function getAncestors(folderId: string): Promise<Ancestor[]> {
  const { data, error } = await supabase.rpc("item_ancestors", { _id: folderId });
  if (error) throw toError(error, "Não foi possível carregar esta pasta.");
  return data.map(({ id, name, owner_id }) => ({ id, name, owner_id }));
}

export async function getSharedAccess(itemId: string): Promise<Permission | null> {
  const { data, error } = await supabase.rpc("shared_access", { _item: itemId });
  if (error) throw toError(error, "Não foi possível verificar o acesso.");
  return data === "edit" || data === "view" ? data : null;
}

// ---------- Sharing ----------

export interface SharedWithMeRow {
  shareId: string;
  permission: Permission;
  ownerEmail: string | null;
  item: Item;
}

export async function listSharedWithMe(email: string): Promise<SharedWithMeRow[]> {
  const { data, error } = await supabase
    .from("shares")
    .select("id, permission, owner_email, item:items(*)")
    .eq("shared_with_email", email.toLowerCase())
    .order("created_at", { ascending: false })
    .order("id");
  if (error) throw toError(error, "Não foi possível carregar os itens compartilhados com você.");
  return data.flatMap((row) =>
    row.item
      ? [{
          shareId: row.id,
          permission: row.permission === "edit" ? ("edit" as const) : ("view" as const),
          ownerEmail: row.owner_email,
          item: row.item,
        }]
      : [],
  );
}

export interface SharedByMeRow {
  item: Item;
  recipients: string[];
}

export async function listSharedByMe(userId: string): Promise<SharedByMeRow[]> {
  const { data, error } = await supabase
    .from("shares")
    .select("id, shared_with_email, item:items(*)")
    .eq("owner_id", userId)
    .order("created_at", { ascending: false })
    .order("id");
  if (error) throw toError(error, "Não foi possível carregar os itens que você compartilhou.");
  const byItem = new Map<string, SharedByMeRow>();
  for (const row of data) {
    if (!row.item) continue;
    const existing = byItem.get(row.item.id);
    if (existing) existing.recipients.push(row.shared_with_email);
    else byItem.set(row.item.id, { item: row.item, recipients: [row.shared_with_email] });
  }
  return [...byItem.values()];
}

export async function listShares(itemId: string): Promise<Share[]> {
  const { data, error } = await supabase
    .from("shares")
    .select("*")
    .eq("item_id", itemId)
    .order("created_at")
    .order("id");
  if (error) throw toError(error, "Não foi possível carregar os compartilhamentos.");
  return data;
}

export async function addShare(itemId: string, email: string, permission: Permission) {
  const { error } = await supabase
    .from("shares")
    .insert({ item_id: itemId, shared_with_email: email.trim().toLowerCase(), permission });
  if (error) throw toError(error, "Não foi possível compartilhar este item.");
}

export async function updateSharePermission(shareId: string, permission: Permission) {
  const { data, error } = await supabase
    .from("shares")
    .update({ permission })
    .eq("id", shareId)
    .select("id");
  if (error) throw toError(error, "Não foi possível alterar a permissão.");
  if (data.length === 0) throw new Error(NO_ACCESS);
}

export async function revokeShare(shareId: string) {
  const { data, error } = await supabase.from("shares").delete().eq("id", shareId).select("id");
  if (error) throw toError(error, "Não foi possível revogar o compartilhamento.");
  if (data.length === 0) throw new Error(NO_ACCESS);
}

// ---------- Mutations ----------

export async function createFolder(name: string, parentId: string | null) {
  const valid = validateItemName(name);
  if (!valid.ok) throw new Error(valid.error);
  const { error } = await supabase
    .from("items")
    .insert({ kind: "folder", name: valid.name, parent_id: parentId });
  if (error) throw toError(error, "Não foi possível criar a pasta.");
}

export async function renameItem(item: Pick<Item, "id" | "kind">, name: string) {
  const valid = item.kind === "file" ? validateFileName(name) : validateItemName(name);
  if (!valid.ok) throw new Error(valid.error);
  const { data, error } = await supabase
    .from("items")
    .update({ name: valid.name })
    .eq("id", item.id)
    .select("id");
  if (error) throw toError(error, "Não foi possível renomear.");
  if (data.length === 0) throw new Error(NO_ACCESS);
}

export async function moveItem(itemId: string, parentId: string | null) {
  const { data, error } = await supabase
    .from("items")
    .update({ parent_id: parentId })
    .eq("id", itemId)
    .select("id");
  if (error) throw toError(error, "Não foi possível mover o item.");
  if (data.length === 0) throw new Error(NO_ACCESS);
}

export async function setFavorite(itemId: string, favorite: boolean) {
  const { data, error } = await supabase
    .from("items")
    .update({ is_favorite: favorite })
    .eq("id", itemId)
    .select("id");
  if (error) throw toError(error, "Não foi possível atualizar os favoritos.");
  if (data.length === 0) throw new Error(NO_ACCESS);
}

export async function trashItem(itemId: string) {
  const { error } = await supabase.rpc("trash_item", { _id: itemId });
  if (error) throw toError(error, "Não foi possível mover para a lixeira.");
}

export async function restoreItem(itemId: string) {
  const { error } = await supabase.rpc("restore_item", { _id: itemId });
  if (error) throw toError(error, "Não foi possível restaurar o item.");
}

/** Permanent deletion: only accepted by the database for items already in the trash. */
export async function deleteForever(itemId: string) {
  const { data: paths, error: pathsError } = await supabase.rpc("subtree_storage_paths", {
    _id: itemId,
  });
  if (pathsError) throw toError(pathsError, "Não foi possível excluir o item.");
  if (paths.length > 0) await storage.remove(paths);
  const { data, error } = await supabase.from("items").delete().eq("id", itemId).select("id");
  if (error) throw toError(error, "Não foi possível excluir o item.");
  if (data.length === 0) throw new Error("O item precisa estar na lixeira para ser excluído.");
}

export async function uploadFile(file: File, parentId: string | null, userId: string) {
  const valid = validateUpload(file, storage.maxFileBytes);
  if (!valid.ok) throw new Error(`${file.name}: ${valid.error}`);
  const path = `${userId}/${crypto.randomUUID()}`;
  await storage.upload(path, file);
  const { error } = await supabase.from("items").insert({
    kind: "file",
    name: valid.name,
    parent_id: parentId,
    storage_path: path,
    size_bytes: file.size,
    mime_type: file.type || null,
  });
  if (error) {
    // Never leave an object behind without its record.
    await storage.remove([path]).catch(() => undefined);
    throw toError(error, `Não foi possível salvar "${file.name}".`);
  }
}

export async function getFileUrl(item: Pick<Item, "storage_path" | "name">, download = false) {
  if (!item.storage_path) throw new Error("Este item não possui um arquivo.");
  return storage.createSignedUrl(item.storage_path, {
    expiresInSeconds: 300,
    ...(download ? { downloadName: item.name } : {}),
  });
}

// ---------- Usage & profile ----------

export interface Usage {
  usedBytes: number;
  fileCount: number;
}

export async function getUsage(): Promise<Usage> {
  const { data, error } = await supabase.rpc("my_storage_usage");
  if (error) throw toError(error, "Não foi possível calcular o uso do armazenamento.");
  const row = data[0];
  return { usedBytes: Number(row?.total_bytes ?? 0), fileCount: Number(row?.file_count ?? 0) };
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw toError(error, "Não foi possível carregar o perfil.");
  return data;
}

export async function updateProfile(
  userId: string,
  patch: { display_name?: string; default_view?: ViewMode; default_sort?: SortKey },
) {
  const { data, error } = await supabase.from("profiles").update(patch).eq("id", userId).select("id");
  if (error) throw toError(error, "Não foi possível salvar as alterações.");
  if (data.length === 0) throw new Error("Perfil não encontrado.");
}
