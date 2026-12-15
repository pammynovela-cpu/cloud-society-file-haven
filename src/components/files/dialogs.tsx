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
import { useCurrentUser } from "@/hooks/use-current-user";
import {
  addShare,
  getFileUrl,
  listOwnFolders,
  listShares,
  revokeShare,
  updateSharePermission,
  type Item,
  type Permission,
} from "@/lib/files/api";
import { formatBytes, previewKind } from "@/lib/files/format";
import { validateFileName, validateItemName } from "@/lib/files/validation";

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

const emailSchema = z.string().trim().toLowerCase().email().max(255);

const PERMISSION_LABEL: Record<Permission, string> = {
  view: "Pode visualizar",
  edit: "Pode editar",
};

function PermissionSelect({
  value,
  onChange,
  label,
}: {
  value: Permission;
  onChange: (value: Permission) => void;
  label: string;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next === "edit" ? "edit" : "view")}>
      <SelectTrigger aria-label={label} className="w-40 shrink-0">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="view">{PERMISSION_LABEL.view}</SelectItem>
        <SelectItem value="edit">{PERMISSION_LABEL.edit}</SelectItem>
      </SelectContent>
    </Select>
  );
}

export function ShareDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [permission, setPermission] = useState<Permission>("view");
  const [error, setError] = useState<string | null>(null);
  const shares = useQuery({ queryKey: ["shares", "item", item.id], queryFn: () => listShares(item.id) });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["shares"] });
  const onError = (cause: unknown) => toast.error(messageOf(cause));

  const add = useMutation({
    mutationFn: (input: { email: string; permission: Permission }) =>
      addShare(item.id, input.email, input.permission),
    onSuccess: () => {
      setEmail("");
      toast.success("Compartilhamento criado.");
      void refresh();
    },
    onError,
  });
  const change = useMutation({
    mutationFn: (input: { id: string; permission: Permission }) =>
      updateSharePermission(input.id, input.permission),
    onSuccess: () => {
      toast.success("Permissão atualizada.");
      void refresh();
    },
    onError,
  });
  const revoke = useMutation({
    mutationFn: revokeShare,
    onSuccess: () => {
      toast.success("Compartilhamento revogado.");
      void refresh();
    },
    onError,
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError("Informe um e-mail válido.");
      return;
    }
    if (parsed.data === user.email.toLowerCase()) {
      setError("Você não pode compartilhar com o seu próprio e-mail.");
      return;
    }
    setError(null);
    add.mutate({ email: parsed.data, permission });
  }

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Compartilhar “{item.name}”</DialogTitle>
          <DialogDescription>
            Somente pessoas com conta no Cloud Society usando o e-mail informado terão acesso.
            {item.kind === "folder" ? " O acesso vale para todo o conteúdo da pasta." : ""} Com
            permissão de edição a pessoa pode renomear os itens.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-2">
          <Label htmlFor="share-email">E-mail da pessoa</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="share-email"
              type="email"
              value={email}
              maxLength={255}
              autoComplete="off"
              placeholder="nome@exemplo.com"
              aria-invalid={error ? true : undefined}
              onChange={(event) => {
                setEmail(event.target.value);
                setError(null);
              }}
            />
            <PermissionSelect value={permission} onChange={setPermission} label="Permissão" />
            <Button type="submit" disabled={add.isPending} className="shrink-0">
              {add.isPending ? <Loader2 className="animate-spin" /> : null}
              Compartilhar
            </Button>
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </form>

        <div>
          <h3 className="mb-2 font-sans text-sm font-semibold text-foreground">Pessoas com acesso</h3>
          {shares.isPending ? (
            <Skeleton className="h-12 w-full" />
          ) : shares.isError ? (
            <p className="text-sm text-destructive">{messageOf(shares.error)}</p>
          ) : shares.data.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
              Este item ainda não foi compartilhado com ninguém.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
              {shares.data.map((share) => (
                <li
                  key={share.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 px-3 py-2"
                >
                  <span className="truncate text-sm">{share.shared_with_email}</span>
                  <PermissionSelect
                    value={share.permission === "edit" ? "edit" : "view"}
                    onChange={(next) => change.mutate({ id: share.id, permission: next })}
                    label={`Permissão de ${share.shared_with_email}`}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Revogar acesso de ${share.shared_with_email}`}
                    disabled={revoke.isPending}
                    onClick={() => revoke.mutate(share.id)}
                  >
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
    staleTime: 4 * 60 * 1000,
    gcTime: 0,
    retry: false,
  });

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
