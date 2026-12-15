import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { PageHeader } from "@/components/app/AppShell";
import { ItemBrowser } from "@/components/files/ItemBrowser";
import { QueryView, ViewToggle, useViewMode } from "@/components/files/controls";
import { EmptyState } from "@/components/files/states";
import { useCurrentUser } from "@/hooks/use-current-user";
import { listTrash } from "@/lib/files/api";

export const Route = createFileRoute("/_authenticated/lixeira")({
  head: () => ({
    meta: [
      { title: "Lixeira | Cloud Society" },
      { name: "description", content: "Itens excluídos que ainda podem ser restaurados." },
    ],
  }),
  component: TrashPage,
});

function TrashPage() {
  const user = useCurrentUser();
  const [view, setView] = useViewMode();
  const trash = useQuery({ queryKey: ["items", "trash", user.id], queryFn: listTrash });

  return (
    <>
      <PageHeader
        title="Lixeira"
        description="Os itens ficam aqui até você restaurar ou excluir definitivamente. Eles continuam ocupando espaço."
        actions={<ViewToggle view={view} onChange={setView} />}
      />
      <QueryView
        query={trash}
        isEmpty={(items) => items.length === 0}
        empty={
          <EmptyState
            icon={Trash2}
            title="A lixeira está vazia"
            description="Quando você excluir um arquivo ou pasta, poderá restaurá-lo por aqui."
          />
        }
      >
        {(items) => <ItemBrowser rows={items.map((item) => ({ item }))} view={view} variant="trash" />}
      </QueryView>
    </>
  );
}
