import { useRef } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { ChevronRight, FolderOpen, FolderPlus, Loader2, SearchX, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import { PageHeader } from "@/components/app/AppShell";
import { NameDialog } from "@/components/files/dialogs";
import { ItemBrowser, useRefreshItems } from "@/components/files/ItemBrowser";
import {
  QueryView,
  SortControls,
  ViewToggle,
  toSortKey,
  toViewMode,
  useProfile,
} from "@/components/files/controls";
import { EmptyState, ErrorState } from "@/components/files/states";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/hooks/use-current-user";
import {
  createFolder,
  getAncestors,
  getSharedAccess,
  listFolder,
  searchItems,
  uploadFile,
  type SortDir,
  type SortKey,
  type ViewMode,
} from "@/lib/files/api";
import { formatBytes } from "@/lib/files/format";
import { storage } from "@/lib/storage";

interface Search {
  pasta?: string;
  q?: string;
  ordem?: SortKey;
  dir?: SortDir;
  ver?: ViewMode;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/_authenticated/meu-espaco")({
  validateSearch: (raw: Record<string, unknown>): Search => {
    const search: Search = {};
    const pasta = raw["pasta"];
    if (typeof pasta === "string" && UUID.test(pasta)) search.pasta = pasta;
    const q = raw["q"];
    const term = typeof q === "string" || typeof q === "number" ? String(q).trim().slice(0, 200) : "";
    if (term) search.q = term;
    const ordem = toSortKey(raw["ordem"]);
    if (ordem) search.ordem = ordem;
    const dir = raw["dir"];
    if (dir === "asc" || dir === "desc") search.dir = dir;
    const ver = toViewMode(raw["ver"]);
    if (ver) search.ver = ver;
    return search;
  },
  head: () => ({
    meta: [
      { title: "Meu espaço | Cloud Society" },
      { name: "description", content: "Suas pastas e arquivos no Cloud Society." },
    ],
  }),
  component: MySpacePage,
});

function MySpacePage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const user = useCurrentUser();
  const profile = useProfile();
  const refresh = useRefreshItems();
  const fileInput = useRef<HTMLInputElement>(null);
  const [creating, setCreating] = useState(false);

  const sort = search.ordem ?? toSortKey(profile.data?.default_sort) ?? "name";
  const dir = search.dir ?? (sort === "name" ? "asc" : "desc");
  const view = search.ver ?? toViewMode(profile.data?.default_view) ?? "list";
  const folderId = search.pasta ?? null;
  const term = search.q ?? "";
  const searching = term.length > 0;

  const ancestors = useQuery({
    queryKey: ["items", "ancestors", folderId],
    queryFn: () => getAncestors(folderId ?? ""),
    enabled: folderId !== null && !searching,
  });
  const currentFolder = ancestors.data?.at(-1);
  const rootOwner = ancestors.data?.[0]?.owner_id;
  const ownsFolder = folderId === null || searching ? true : currentFolder?.owner_id === user.id;
  const folderMissing = folderId !== null && !searching && ancestors.isSuccess && !currentFolder;

  const access = useQuery({
    queryKey: ["shares", "access", folderId],
    queryFn: () => getSharedAccess(folderId ?? ""),
    enabled: folderId !== null && !searching && currentFolder !== undefined && !ownsFolder,
  });

  const list = useQuery({
    queryKey: ["items", "list", user.id, folderId, term, sort, dir],
    queryFn: () =>
      searching
        ? searchItems({ userId: user.id, term, sort, dir })
        : listFolder({ userId: user.id, folderId, sort, dir }),
    placeholderData: keepPreviousData,
    enabled: !folderMissing,
  });

  const create = useMutation({
    mutationFn: (name: string) => createFolder(name, folderId),
    onSuccess: () => {
      toast.success("Pasta criada.");
      setCreating(false);
      refresh();
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Erro ao criar a pasta."),
  });

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      let sent = 0;
      const errors: string[] = [];
      for (const file of files) {
        try {
          await uploadFile(file, folderId, user.id);
          sent += 1;
        } catch (error) {
          errors.push(error instanceof Error ? error.message : `Não foi possível enviar "${file.name}".`);
        }
      }
      return { sent, errors };
    },
    onSuccess: ({ sent, errors }) => {
      if (sent > 0) toast.success(sent === 1 ? "1 arquivo enviado." : `${sent} arquivos enviados.`);
      for (const message of errors) toast.error(message);
      refresh();
    },
  });

  const canAdd = ownsFolder && !searching && !folderMissing;
  const title = searching ? `Resultados para “${term}”` : (currentFolder?.name ?? "Meu espaço");

  return (
    <>
      {folderId !== null && !searching && ancestors.data && ancestors.data.length > 0 ? (
        <nav aria-label="Caminho" className="mb-3 flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
          {rootOwner === user.id ? (
            <Link to="/meu-espaco" className="rounded px-1 hover:text-foreground hover:underline">
              Meu espaço
            </Link>
          ) : (
            <Link to="/compartilhados" className="rounded px-1 hover:text-foreground hover:underline">
              Compartilhados comigo
            </Link>
          )}
          {ancestors.data.map((crumb, index) => (
            <span key={crumb.id} className="flex min-w-0 items-center gap-1">
              <ChevronRight className="size-3.5 shrink-0" />
              {index === ancestors.data.length - 1 ? (
                <span aria-current="page" className="max-w-48 truncate px-1 font-medium text-foreground">
                  {crumb.name}
                </span>
              ) : (
                <Link
                  to="/meu-espaco"
                  search={{ pasta: crumb.id }}
                  className="max-w-40 truncate rounded px-1 hover:text-foreground hover:underline"
                >
                  {crumb.name}
                </Link>
              )}
            </span>
          ))}
        </nav>
      ) : null}

      <PageHeader
        title={title}
        {...(searching
          ? { description: "Busca por nome em todos os seus arquivos e pastas." }
          : !ownsFolder && access.data
            ? {
                description:
                  access.data === "edit"
                    ? "Pasta compartilhada com você. Você pode renomear os itens."
                    : "Pasta compartilhada com você para visualização.",
              }
            : {})}
        actions={
          canAdd ? (
            <>
              <Button variant="outline" className="bg-card" onClick={() => setCreating(true)}>
                <FolderPlus /> Nova pasta
              </Button>
              <Button disabled={upload.isPending} onClick={() => fileInput.current?.click()}>
                {upload.isPending ? <Loader2 className="animate-spin" /> : <Upload />}
                {upload.isPending ? "Enviando…" : "Enviar arquivos"}
              </Button>
              <input
                ref={fileInput}
                type="file"
                multiple
                className="sr-only"
                tabIndex={-1}
                aria-label="Selecionar arquivos para enviar"
                onChange={(event) => {
                  const files = Array.from(event.target.files ?? []);
                  event.target.value = "";
                  if (files.length > 0) upload.mutate(files);
                }}
              />
            </>
          ) : searching ? (
            <Button variant="outline" className="bg-card" onClick={() => void navigate({ to: ".", search: {} })}>
              <X /> Limpar busca
            </Button>
          ) : undefined
        }
      />

      {folderMissing ? (
        <ErrorState message="Esta pasta não existe ou você não tem acesso a ela." />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <SortControls
              sort={sort}
              dir={dir}
              onSort={(ordem) =>
                void navigate({
                  to: ".",
                  search: ({ dir: _dir, ...prev }) => ({ ...prev, ordem }),
                })
              }
              onDir={(next) => void navigate({ to: ".", search: (prev) => ({ ...prev, ordem: sort, dir: next }) })}
            />
            <ViewToggle
              view={view}
              onChange={(ver) => void navigate({ to: ".", search: (prev) => ({ ...prev, ver }) })}
            />
          </div>

          <QueryView
            query={list}
            isEmpty={(items) => items.length === 0}
            empty={
              searching ? (
                <EmptyState
                  icon={SearchX}
                  title="Nada encontrado"
                  description={`Nenhum arquivo ou pasta com “${term}” no nome.`}
                />
              ) : (
                <EmptyState
                  icon={FolderOpen}
                  title={folderId ? "Esta pasta está vazia" : "Seu espaço está pronto"}
                  description={
                    canAdd
                      ? `Crie uma pasta ou envie arquivos de até ${formatBytes(storage.maxFileBytes)} cada.`
                      : "Ainda não há itens aqui."
                  }
                  {...(canAdd
                    ? {
                        action: (
                          <Button onClick={() => fileInput.current?.click()}>
                            <Upload /> Enviar arquivos
                          </Button>
                        ),
                      }
                    : {})}
                />
              )
            }
          >
            {(items) => (
              <ItemBrowser
                rows={items.map((item) => ({ item }))}
                view={view}
                inheritedAccess={ownsFolder ? null : (access.data ?? null)}
              />
            )}
          </QueryView>
        </>
      )}

      <NameDialog
        open={creating}
        title="Nova pasta"
        description="Dê um nome para a pasta."
        initialName=""
        submitLabel="Criar"
        kind="folder"
        pending={create.isPending}
        onClose={() => setCreating(false)}
        onSubmit={(name) => create.mutate(name)}
      />
    </>
  );
}
