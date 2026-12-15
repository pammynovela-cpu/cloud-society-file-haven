import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Clock, FolderOpen, Share2, Star, Trash2, Users } from "lucide-react";
import { PageHeader } from "@/components/app/AppShell";
import { ItemBrowser } from "@/components/files/ItemBrowser";
import { QueryView, useProfile } from "@/components/files/controls";
import { EmptyState } from "@/components/files/states";
import { useCurrentUser } from "@/hooks/use-current-user";
import { getUsage, listRecents } from "@/lib/files/api";
import { formatBytes } from "@/lib/files/format";

export const Route = createFileRoute("/_authenticated/painel")({
  head: () => ({
    meta: [
      { title: "Painel | Cloud Society" },
      { name: "description", content: "Visão geral do seu espaço no Cloud Society." },
    ],
  }),
  component: DashboardPage,
});

const cardClass =
  "flex items-center gap-3 rounded-2xl border border-border bg-card p-4 text-sm font-medium text-foreground transition-shadow hover:shadow-soft";

function DashboardPage() {
  const user = useCurrentUser();
  const profile = useProfile();
  const usage = useQuery({ queryKey: ["usage"], queryFn: getUsage });
  const recents = useQuery({ queryKey: ["items", "recents", user.id, 5], queryFn: () => listRecents(user.id, 5) });
  const firstName = profile.data?.display_name.split(" ")[0];

  return (
    <>
      <PageHeader title={firstName ? `Olá, ${firstName}` : "Olá"} description="Seus arquivos. Seu espaço. Sua nuvem." />

      <section aria-label="Atalhos" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Link to="/meu-espaco" className={cardClass}><FolderOpen className="size-5 shrink-0 text-gold" /> Meu espaço</Link>
        <Link to="/recentes" className={cardClass}><Clock className="size-5 shrink-0 text-rose" /> Recentes</Link>
        <Link to="/favoritos" className={cardClass}><Star className="size-5 shrink-0 text-gold" /> Favoritos</Link>
        <Link to="/compartilhados" className={cardClass}><Users className="size-5 shrink-0 text-rose" /> Compartilhados comigo</Link>
        <Link to="/compartilhados" search={{ aba: "por-mim" }} className={cardClass}><Share2 className="size-5 shrink-0 text-rose" /> Compartilhados por mim</Link>
        <Link to="/lixeira" className={cardClass}><Trash2 className="size-5 shrink-0 text-muted-foreground" /> Lixeira</Link>
      </section>

      {usage.data ? (
        <p className="mt-6 rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{formatBytes(usage.data.usedBytes)}</span> em uso em{" "}
          {usage.data.fileCount} {usage.data.fileCount === 1 ? "arquivo" : "arquivos"}.
        </p>
      ) : null}

      <h2 className="mb-3 mt-8 text-lg font-semibold text-foreground">Arquivos recentes</h2>
      <QueryView
        query={recents}
        isEmpty={(items) => items.length === 0}
        empty={
          <EmptyState
            icon={Clock}
            title="Nenhum arquivo ainda"
            description="Envie seus primeiros arquivos em Meu espaço."
          />
        }
      >
        {(items) => <ItemBrowser rows={items.map((item) => ({ item }))} view="list" />}
      </QueryView>
    </>
  );
}
