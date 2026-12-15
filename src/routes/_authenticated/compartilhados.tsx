import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Share2, Users } from "lucide-react";
import { PageHeader } from "@/components/app/AppShell";
import { ItemBrowser } from "@/components/files/ItemBrowser";
import { QueryView, ViewToggle, useViewMode } from "@/components/files/controls";
import { EmptyState } from "@/components/files/states";
import { useCurrentUser } from "@/hooks/use-current-user";
import { listSharedByMe, listSharedWithMe } from "@/lib/files/api";
import { cn } from "@/lib/utils";

type Tab = "comigo" | "por-mim";

export const Route = createFileRoute("/_authenticated/compartilhados")({
  validateSearch: (raw: Record<string, unknown>): { aba?: Tab } =>
    raw["aba"] === "por-mim" ? { aba: "por-mim" } : {},
  head: () => ({
    meta: [
      { title: "Compartilhados | Cloud Society" },
      { name: "description", content: "Itens compartilhados com você e por você." },
    ],
  }),
  component: SharedPage,
});

const tabClass =
  "rounded-full px-4 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground";

function SharedPage() {
  const { aba = "comigo" } = Route.useSearch();
  const [view, setView] = useViewMode();

  return (
    <>
      <PageHeader
        title="Compartilhados"
        description="Você só vê aqui o que foi compartilhado explicitamente."
        actions={<ViewToggle view={view} onChange={setView} />}
      />
      <nav aria-label="Tipo de compartilhamento" className="mb-5 inline-flex rounded-full border border-border bg-card p-1">
        <Link
          to="/compartilhados"
          className={cn(tabClass, aba === "comigo" && "bg-secondary text-foreground")}
          {...(aba === "comigo" ? { "aria-current": "page" as const } : {})}
        >
          Comigo
        </Link>
        <Link
          to="/compartilhados"
          search={{ aba: "por-mim" }}
          className={cn(tabClass, aba === "por-mim" && "bg-secondary text-foreground")}
          {...(aba === "por-mim" ? { "aria-current": "page" as const } : {})}
        >
          Por mim
        </Link>
      </nav>
      {aba === "comigo" ? <SharedWithMe view={view} /> : <SharedByMe view={view} />}
    </>
  );
}

function SharedWithMe({ view }: { view: "list" | "grid" }) {
  const user = useCurrentUser();
  const shared = useQuery({
    queryKey: ["shares", "with-me", user.email],
    queryFn: () => listSharedWithMe(user.email),
  });
  return (
    <QueryView
      query={shared}
      isEmpty={(rows) => rows.length === 0}
      empty={
        <EmptyState
          icon={Users}
          title="Nada compartilhado com você"
          description={`Quando alguém compartilhar um item com ${user.email}, ele aparecerá aqui.`}
        />
      }
    >
      {(rows) => (
        <ItemBrowser
          view={view}
          rows={rows.map((row) => ({
            item: row.item,
            permission: row.permission,
            note: `${row.ownerEmail ?? "Outra pessoa"} · ${row.permission === "edit" ? "pode editar" : "somente visualização"}`,
          }))}
        />
      )}
    </QueryView>
  );
}

function SharedByMe({ view }: { view: "list" | "grid" }) {
  const user = useCurrentUser();
  const shared = useQuery({
    queryKey: ["shares", "by-me", user.id],
    queryFn: () => listSharedByMe(user.id),
  });
  return (
    <QueryView
      query={shared}
      isEmpty={(rows) => rows.length === 0}
      empty={
        <EmptyState
          icon={Share2}
          title="Você ainda não compartilhou nada"
          description="Abra o menu de um arquivo ou pasta e escolha “Compartilhar”. Para revogar, use o mesmo menu."
        />
      }
    >
      {(rows) => (
        <ItemBrowser
          view={view}
          rows={rows.map((row) => ({
            item: row.item,
            note:
              row.recipients.length === 1
                ? `Com ${row.recipients[0] ?? ""}`
                : `Com ${row.recipients.length} pessoas`,
          }))}
        />
      )}
    </QueryView>
  );
}
