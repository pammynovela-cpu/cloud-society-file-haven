import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  Eye,
  File,
  FileAudio,
  FileImage,
  FileText,
  FileVideo,
  Folder,
  FolderInput,
  FolderOpen,
  MoreVertical,
  Pencil,
  RotateCcw,
  Share2,
  Star,
  StarOff,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCurrentUser } from "@/hooks/use-current-user";
import {
  deleteForever,
  getFileUrl,
  moveItem,
  renameItem,
  restoreItem,
  setFavorite,
  trashItem,
  type Item,
  type Permission,
  type ViewMode,
} from "@/lib/files/api";
import { formatBytes, formatDate, previewKind } from "@/lib/files/format";
import { cn } from "@/lib/utils";
import {
  ConfirmDialog,
  MoveDialog,
  NameDialog,
  PreviewDialog,
  ShareDialog,
  downloadItem,
} from "./dialogs";

export interface BrowserRow {
  item: Item;
  /** Extra line under the name, e.g. who shared it. */
  note?: string;
  /** Access the signed-in user has to an item they do not own. */
  permission?: Permission;
}

type ActiveDialog = {
  type: "rename" | "move" | "share" | "preview" | "trash" | "delete";
  item: Item;
} | null;

function FileThumbnail({ item }: { item: Item }) {
  const kind = previewKind(item);
  const url = useQuery({
    queryKey: ["file-thumbnail", item.id],
    queryFn: () => getFileUrl(item),
    enabled: item.kind === "file" && kind === "image",
    staleTime: 4 * 60 * 1000,
    retry: false,
  });

  if (item.kind === "file" && kind === "image" && url.data) {
    return <img src={url.data} alt={item.name} loading="lazy" className="h-full w-full rounded-xl object-cover" />;
  }
  return <ItemIcon item={item} className="size-9" />;
}

function ItemIcon({ item, className }: { item: Item; className?: string }) {
  if (item.kind === "folder") return <Folder className={cn("text-gold", className)} />;
  const kind = previewKind(item);
  const Icon =
    kind === "image" ? FileImage : kind === "pdf" ? FileText : kind === "audio" ? FileAudio : kind === "video" ? FileVideo : File;
  return <Icon className={cn("text-muted-foreground", className)} />;
}

export function useRefreshItems() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["items"] });
    void queryClient.invalidateQueries({ queryKey: ["shares"] });
    void queryClient.invalidateQueries({ queryKey: ["usage"] });
  };
}

export function ItemBrowser({
  rows,
  view,
  variant = "default",
  inheritedAccess = null,
}: {
  rows: BrowserRow[];
  view: ViewMode;
  variant?: "default" | "trash";
  /** Access inherited from the shared folder being browsed. */
  inheritedAccess?: Permission | null;
}) {
  const user = useCurrentUser();
  const navigate = useNavigate();
  const refresh = useRefreshItems();
  const [dialog, setDialog] = useState<ActiveDialog>(null);

  const action = useMutation({
    mutationFn: async (job: { run: () => Promise<void>; success: string }) => {
      await job.run();
      return job.success;
    },
    onSuccess: (message) => {
      toast.success(message);
      setDialog(null);
      refresh();
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Ocorreu um erro inesperado.");
    },
  });

  function open(item: Item) {
    if (variant === "trash") return;
    if (item.kind === "folder") void navigate({ to: "/meu-espaco", search: { pasta: item.id } });
    else setDialog({ type: "preview", item });
  }

  function menuFor(row: BrowserRow) {
    const { item } = row;
    const isOwner = item.owner_id === user.id;
    const canRename = isOwner || (row.permission ?? inheritedAccess) === "edit";

    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Ações de ${item.name}`}
            className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MoreVertical className="size-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {variant === "trash" ? (
            <>
              <DropdownMenuItem
                onSelect={() =>
                  action.mutate({ run: () => restoreItem(item.id), success: "Item restaurado." })
                }
              >
                <RotateCcw /> Restaurar
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onSelect={() => setDialog({ type: "delete", item })}
              >
                <Trash2 /> Excluir definitivamente
              </DropdownMenuItem>
            </>
          ) : (
            <>
              <DropdownMenuItem onSelect={() => open(item)}>
                {item.kind === "folder" ? <FolderOpen /> : <Eye />}
                {item.kind === "folder" ? "Abrir" : "Visualizar"}
              </DropdownMenuItem>
              {item.kind === "file" ? (
                <DropdownMenuItem onSelect={() => void downloadItem(item)}>
                  <Download /> Baixar
                </DropdownMenuItem>
              ) : null}
              {canRename ? (
                <DropdownMenuItem onSelect={() => setDialog({ type: "rename", item })}>
                  <Pencil /> Renomear
                </DropdownMenuItem>
              ) : null}
              {isOwner ? (
                <>
                  <DropdownMenuItem onSelect={() => setDialog({ type: "move", item })}>
                    <FolderInput /> Mover
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() =>
                      action.mutate({
                        run: () => setFavorite(item.id, !item.is_favorite),
                        success: item.is_favorite
                          ? "Removido dos favoritos."
                          : "Adicionado aos favoritos.",
                      })
                    }
                  >
                    {item.is_favorite ? <StarOff /> : <Star />}
                    {item.is_favorite ? "Remover dos favoritos" : "Adicionar aos favoritos"}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setDialog({ type: "share", item })}>
                    <Share2 /> Compartilhar
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setDialog({ type: "trash", item })}>
                    <Trash2 /> Mover para a lixeira
                  </DropdownMenuItem>
                </>
              ) : null}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  function metaOf(row: BrowserRow) {
    const { item } = row;
    const date = formatDate(variant === "trash" ? item.trashed_at : item.updated_at);
    return {
      date,
      size: item.kind === "file" ? formatBytes(item.size_bytes) : "—",
      favorite: item.is_favorite && item.owner_id === user.id && variant !== "trash",
    };
  }

  return (
    <>
      {view === "list" ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="hidden grid-cols-[minmax(0,1fr)_9rem_6rem_2.25rem] gap-3 border-b border-border px-4 py-2.5 text-xs font-medium uppercase tracking-wider text-muted-foreground sm:grid">
            <span>Nome</span>
            <span>{variant === "trash" ? "Excluído em" : "Modificado"}</span>
            <span>Tamanho</span>
            <span className="sr-only">Ações</span>
          </div>
          <ul className="divide-y divide-border">
            {rows.map((row) => {
              const meta = metaOf(row);
              return (
                <li
                  key={row.item.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 transition-colors hover:bg-accent/50 sm:grid-cols-[minmax(0,1fr)_9rem_6rem_2.25rem] sm:px-4"
                >
                  <button
                    type="button"
                    onClick={() => open(row.item)}
                    className={cn(
                      "flex min-w-0 items-center gap-3 rounded-lg py-1 text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                      variant === "trash" ? "cursor-default" : "cursor-pointer",
                    )}
                  >
                    <ItemIcon item={row.item} className="size-5 shrink-0" />
                    <span className="min-w-0">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-foreground">
                          {row.item.name}
                        </span>
                        {meta.favorite ? (
                          <Star className="size-3.5 shrink-0 fill-gold text-gold" aria-label="Favorito" />
                        ) : null}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {row.note ? <span>{row.note}</span> : null}
                        <span className="sm:hidden">
                          {row.note ? " · " : ""}
                          {meta.date}
                          {row.item.kind === "file" ? ` · ${meta.size}` : ""}
                        </span>
                      </span>
                    </span>
                  </button>
                  <span className="hidden truncate text-sm text-muted-foreground sm:block">{meta.date}</span>
                  <span className="hidden truncate text-sm text-muted-foreground sm:block">{meta.size}</span>
                  {menuFor(row)}
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {rows.map((row) => {
            const meta = metaOf(row);
            return (
              <li
                key={row.item.id}
                className="relative rounded-2xl border border-border bg-card transition-shadow hover:shadow-soft"
              >
                <button
                  type="button"
                  onClick={() => open(row.item)}
                  className={cn(
                    "flex w-full flex-col rounded-2xl p-3 text-left focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                    variant === "trash" ? "cursor-default" : "cursor-pointer",
                  )}
                >
                  <span className="grid h-24 place-items-center overflow-hidden rounded-xl bg-secondary">
                    <FileThumbnail item={row.item} />
                  </span>
                  <span className="mt-3 flex min-w-0 items-center gap-1.5 pr-8">
                    <span className="truncate text-sm font-medium text-foreground">{row.item.name}</span>
                    {meta.favorite ? (
                      <Star className="size-3.5 shrink-0 fill-gold text-gold" aria-label="Favorito" />
                    ) : null}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {row.note ?? (row.item.kind === "file" ? `${meta.size} · ${meta.date}` : meta.date)}
                  </span>
                </button>
                <div className="absolute bottom-2 right-1.5">{menuFor(row)}</div>
              </li>
            );
          })}
        </ul>
      )}

      <NameDialog
        open={dialog?.type === "rename"}
        title="Renomear"
        description="Escolha o novo nome do item."
        initialName={dialog?.type === "rename" ? dialog.item.name : ""}
        submitLabel="Salvar"
        kind={dialog?.item.kind === "file" ? "file" : "folder"}
        pending={action.isPending}
        onClose={() => setDialog(null)}
        onSubmit={(name) => {
          if (dialog?.type !== "rename") return;
          const target = dialog.item;
          action.mutate({ run: () => renameItem(target, name), success: "Nome atualizado." });
        }}
      />

      {dialog?.type === "move" ? (
        <MoveDialog
          item={dialog.item}
          pending={action.isPending}
          onClose={() => setDialog(null)}
          onMove={(parentId) => {
            const target = dialog.item;
            action.mutate({ run: () => moveItem(target.id, parentId), success: "Item movido." });
          }}
        />
      ) : null}

      {dialog?.type === "share" ? (
        <ShareDialog item={dialog.item} onClose={() => setDialog(null)} />
      ) : null}

      {dialog?.type === "preview" ? (
        <PreviewDialog item={dialog.item} onClose={() => setDialog(null)} />
      ) : null}

      <ConfirmDialog
        open={dialog?.type === "trash"}
        title="Mover para a lixeira?"
        description={
          dialog?.item.kind === "folder"
            ? `“${dialog.item.name}” e todo o seu conteúdo irão para a lixeira. Você poderá restaurar depois.`
            : `“${dialog?.item.name ?? ""}” irá para a lixeira. Você poderá restaurar depois.`
        }
        confirmLabel="Mover para a lixeira"
        onClose={() => setDialog(null)}
        onConfirm={() => {
          if (dialog?.type !== "trash") return;
          const target = dialog.item;
          action.mutate({ run: () => trashItem(target.id), success: "Item movido para a lixeira." });
        }}
      />

      <ConfirmDialog
        open={dialog?.type === "delete"}
        destructive
        title="Excluir definitivamente?"
        description={`“${dialog?.item.name ?? ""}”${dialog?.item.kind === "folder" ? " e todo o seu conteúdo serão apagados" : " será apagado"} para sempre. Esta ação não pode ser desfeita.`}
        confirmLabel="Excluir definitivamente"
        onClose={() => setDialog(null)}
        onConfirm={() => {
          if (dialog?.type !== "delete") return;
          const target = dialog.item;
          action.mutate({ run: () => deleteForever(target.id), success: "Item excluído definitivamente." });
        }}
      />
    </>
  );
}
