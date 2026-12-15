import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { PageHeader } from "@/components/app/AppShell";
import { ItemBrowser } from "@/components/files/ItemBrowser";
import { QueryView, ViewToggle, useViewMode } from "@/components/files/controls";
import { EmptyState } from "@/components/files/states";
import { useCurrentUser } from "@/hooks/use-current-user";
import { listRecents } from "@/lib/files/api";

export const Route = createFileRoute("/_authenticated/recentes")({
  head: () => ({
    meta: [
      { title: "Recentes | Cloud Society" },
      { name: "description", content: "Arquivos adicionados ou alterados recentemente." },
    ],
  }),
  component: RecentsPage,
});

function RecentsPage() {
  const user = useCurrentUser();
  const [view, setView] = useViewMode();
  const recents = useQuery({ queryKey: ["items", "recents", user.id], queryFn: () => listRecents(user.id) });

  return (
    <>
      <PageHeader
        title="Recentes"
        description="Seus arquivos adicionados ou alterados por último."
        actions={<ViewToggle view={view} onChange={setView} />}
      />
      <QueryView
        query={recents}
        isEmpty={(items) => items.length === 0}
        empty={
          <EmptyState
            icon={Clock}
            title="Nada por aqui ainda"
            description="Os arquivos que você enviar aparecerão aqui, do mais novo para o mais antigo."
          />
        }
      >
        {(items) => <ItemBrowser rows={items.map((item) => ({ item }))} view={view} />}
      </QueryView>
    </>
  );
}
