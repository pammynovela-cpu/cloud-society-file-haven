import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { PageHeader } from "@/components/app/AppShell";
import { ItemBrowser } from "@/components/files/ItemBrowser";
import { QueryView, ViewToggle, useViewMode } from "@/components/files/controls";
import { EmptyState } from "@/components/files/states";
import { useCurrentUser } from "@/hooks/use-current-user";
import { listFavorites } from "@/lib/files/api";

export const Route = createFileRoute("/_authenticated/favoritos")({
  head: () => ({
    meta: [
      { title: "Favoritos | Cloud Society" },
      { name: "description", content: "Arquivos e pastas que você marcou como favoritos." },
    ],
  }),
  component: FavoritesPage,
});

function FavoritesPage() {
  const user = useCurrentUser();
  const [view, setView] = useViewMode();
  const favorites = useQuery({
    queryKey: ["items", "favorites", user.id],
    queryFn: () => listFavorites(user.id),
  });

  return (
    <>
      <PageHeader
        title="Favoritos"
        description="Atalhos para o que você mais usa."
        actions={<ViewToggle view={view} onChange={setView} />}
      />
      <QueryView
        query={favorites}
        isEmpty={(items) => items.length === 0}
        empty={
          <EmptyState
            icon={Star}
            title="Nenhum favorito"
            description="Abra o menu de um arquivo ou pasta e escolha “Adicionar aos favoritos”."
          />
        }
      >
        {(items) => <ItemBrowser rows={items.map((item) => ({ item }))} view={view} />}
      </QueryView>
    </>
  );
}
