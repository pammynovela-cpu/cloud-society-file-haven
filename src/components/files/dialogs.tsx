import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Download, FileQuestion, Folder, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getFileUrl,
  listOwnFolders,
  revokeShare,
  type Item,
} from "@/lib/files/api";
import { formatBytes, previewKind } from "@/lib/files/format";
import { validateFileName, validateItemName } from "@/lib/files/validation";
import { useCurrentUser } from "@/hooks/use-current-user";
import { supabase } from "@/integrations/supabase/client";

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : "Ocorreu um erro inesperado.";
}

export async function downloadItem(item: Item) {
  try {
    const url = await getFileUrl(item, true);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = item.name;
    anchor.rel = "noopener";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    toast.error(messageOf(error));
  }
}

// ---------- Name (create folder / rename) ----------

export function NameDialog({
  open,
  title,
  description,
  initialName,
  submitLabel,
  kind,
  pending,
  onSubmit,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  initialName: string;
  submitLabel: string;
  kind: "file" | "folder";
  pending: boolean;
  onSubmit: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setError(null);
    }
  }, [open, initialName]);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const result = kind === "file" ? validateFileName(name) : validateItemName(name);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSubmit(result.name);
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="item-name">Nome</Label>
            <Input
              id="item-name"
              value={name}
              maxLength={200}
              autoFocus
              autoComplete="off"
              aria-invalid={error ? true : undefined}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
            />
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : null}
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Confirm ----------

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className={
              destructive
                ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                : undefined
            }
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ---------- Move ----------

export function MoveDialog({
  item,
  pending,
  onMove,
  onClose,
}: {
  item: Item;
  pending: boolean;
  onMove: (parentId: string | null) => void;
  onClose: () => void;
}) {
  const user = useCurrentUser();
  const [trail, setTrail] = useState<{ id: string; name: string }[]>([]);
  const currentId = trail.at(-1)?.id ?? null;
  const folders = useQuery({
    queryKey: ["items", "folders", user.id, currentId],
    queryFn: () => listOwnFolders(user.id, currentId),
  });
  const options = (folders.data ?? []).filter((folder) => folder.id !== item.id);
  const sameFolder = currentId === item.parent_id;

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Mover “{item.name}”</DialogTitle>
          <DialogDescription>Escolha a pasta de destino.</DialogDescription>
        </DialogHeader>

        <nav aria-label="Pasta de destino" className="flex flex-wrap items-center gap-1 text-sm">
          <button
            type="button"
            className="cursor-pointer rounded px-1 font-medium text-foreground hover:underline"
            onClick={() => setTrail([])}
          >
            Meu espaço
          </button>
          {trail.map((crumb, index) => (
            <span key={crumb.id} className="flex min-w-0 items-center gap-1">
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
              <button
                type="button"
                className="max-w-40 cursor-pointer truncate rounded px-1 font-medium text-foreground hover:underline"
                onClick={() => setTrail(trail.slice(0, index + 1))}
              >
                {crumb.name}
              </button>
            </span>
          ))}
        </nav>

        <div className="max-h-64 min-h-32 overflow-y-auto rounded-xl border border-border bg-background p-1">
          {folders.isPending ? (
            <div className="flex flex-col gap-1 p-1">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          ) : folders.isError ? (
            <p className="p-4 text-center text-sm text-destructive">{messageOf(folders.error)}</p>
          ) : options.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Nenhuma pasta aqui.</p>
          ) : (
            <ul>
              {options.map((folder) => (
                <li key={folder.id}>
                  <button
                    type="button"
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent"
                    onClick={() => setTrail([...trail, { id: folder.id, name: folder.name }])}
                  >
                    <Folder className="size-4 shrink-0 text-gold" />
                    <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={pending || sameFolder} onClick={() => onMove(currentId)}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Mover para cá
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Share ----------

type FriendShare = { share_id: string; friend_id: string; username: string | null; display_name: string | null };
type FriendOption = { friend_id: string; username: string | null; display_name: string | null; friendship_status: string; file_access_enabled: boolean };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- RPCs are added by SQL migrations; generated Supabase types lag behind.
const db = supabase as any;

export function ShareDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [friendId, setFriendId] = useState("");
  const friendships = useQuery({
    queryKey: ["friendships", "share-dialog"],
    queryFn: async () => {
      const { data, error } = await db.rpc("my_friendships");
      if (error) throw error;
      return (data ?? []) as FriendOption[];
    },
  });
  const shares = useQuery({
    queryKey: ["shares", "item", item.id],
    queryFn: async () => {
      const { data, error } = await db.rpc("list_item_friend_shares", { _item: item.id });
      if (error) throw error;
      return (data ?? []) as FriendShare[];
    },
  });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["shares", "item", item.id] });
    void queryClient.invalidateQueries({ queryKey: ["items"] });
  };
  const share = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.rpc("share_item_with_friend", { _item: item.id, _friend_id: id });
      if (error) throw error;
    },
    onSuccess: () => { setFriendId(""); toast.success("Arquivo compartilhado somente para visualizar e baixar."); refresh(); },
    onError: (error: unknown) => toast.error(messageOf(error)),
  });
  const revoke = useMutation({
    mutationFn: revokeShare,
    onSuccess: () => { toast.success("Compartilhamento revogado."); refresh(); },
    onError: (error: unknown) => toast.error(messageOf(error)),
  });

  const eligible = (friendships.data ?? []).filter((f) => f.friendship_status === "accepted" && f.file_access_enabled);
  const sharedIds = new Set((shares.data ?? []).map((s) => s.friend_id));
  const available = eligible.filter((f) => !sharedIds.has(f.friend_id));

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Compartilhar “{item.name}”</DialogTitle>
          <DialogDescription>
            Escolha uma amizade que já autorizou o acesso com SIM. A pessoa poderá somente visualizar e baixar.
            {item.kind === "folder" ? " A autorização vale para o conteúdo desta pasta." : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-2">
          <Label htmlFor="share-friend">Amigo autorizado</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select value={friendId} onValueChange={setFriendId}>
              <SelectTrigger id="share-friend"><SelectValue placeholder="Escolha um amigo" /></SelectTrigger>
              <SelectContent>
                {available.map((f) => <SelectItem key={f.friend_id} value={f.friend_id}>@{f.username ?? f.display_name ?? "usuário"}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button type="button" disabled={!friendId || share.isPending} onClick={() => share.mutate(friendId)} className="shrink-0">
              {share.isPending ? <Loader2 className="animate-spin" /> : null}
              Compartilhar
            </Button>
          </div>
          {friendships.isError ? <p className="text-sm text-destructive">{messageOf(friendships.error)}</p> : null}
          {!friendships.isPending && eligible.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum amigo autorizou o acesso ainda. Peça que a pessoa marque SIM na página Amigos.</p> : null}
        </div>

        <div>
          <h3 className="mb-2 font-sans text-sm font-semibold text-foreground">Pessoas com acesso</h3>
          {shares.isPending ? <Skeleton className="h-12 w-full" /> : shares.isError ? (
            <p className="text-sm text-destructive">{messageOf(shares.error)}</p>
          ) : shares.data.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">Este item ainda não foi compartilhado com ninguém.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
              {shares.data.map((entry) => (
                <li key={entry.share_id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="truncate text-sm">@{entry.username ?? entry.display_name ?? "usuário"}</span>
                  <Button variant="ghost" size="icon" aria-label={`Revogar acesso de @${entry.username ?? "usuário"}`} disabled={revoke.isPending} onClick={() => revoke.mutate(entry.share_id)}>
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Preview ----------

export function PreviewDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const kind = previewKind(item);
  const url = useQuery({
    queryKey: ["file-url", item.id],
    queryFn: () => getFileUrl(item),
    enabled: kind !== null,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  useEffect(() => {
    const objectUrl = url.data;
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url.data]);

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-6">{item.name}</DialogTitle>
          <DialogDescription>{formatBytes(item.size_bytes)}</DialogDescription>
        </DialogHeader>

        <div className="grid min-h-48 place-items-center overflow-hidden rounded-xl bg-secondary">
          {kind === null ? (
            <div className="flex flex-col items-center px-6 py-10 text-center">
              <FileQuestion className="size-10 text-muted-foreground" />
              <p className="mt-3 text-sm text-muted-foreground">
                Não há pré-visualização para este tipo de arquivo. Baixe para abrir no seu dispositivo.
              </p>
            </div>
          ) : url.isPending ? (
            <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Carregando" />
          ) : url.isError ? (
            <p role="alert" className="px-6 py-10 text-center text-sm text-destructive">
              {messageOf(url.error)}
            </p>
          ) : kind === "image" ? (
            <img src={url.data} alt={item.name} className="max-h-[65vh] w-auto object-contain" />
          ) : kind === "pdf" ? (
            <iframe src={url.data} title={item.name} className="h-[65vh] w-full bg-card" />
          ) : kind === "audio" ? (
            <audio controls src={url.data} className="my-10 w-full max-w-md px-4">
              Seu navegador não reproduz este áudio.
            </audio>
          ) : (
            <video controls src={url.data} className="max-h-[65vh] w-full">
              Seu navegador não reproduz este vídeo.
            </video>
          )}
        </div>

        <DialogFooter>
          <Button onClick={() => void downloadItem(item)}>
            <Download /> Baixar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
