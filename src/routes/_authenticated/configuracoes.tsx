import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/AppShell";
import { SortControls, ViewToggle, toSortKey, toViewMode, useProfile } from "@/components/files/controls";
import { useCurrentUser } from "@/hooks/use-current-user";
import { getUsage, updateProfile, type SortKey, type ViewMode } from "@/lib/files/api";
import { formatBytes } from "@/lib/files/format";
import { storage } from "@/lib/storage";

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações | Cloud Society" },
      { name: "description", content: "Preferências e informações de armazenamento." },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const profile = useProfile();
  const usage = useQuery({ queryKey: ["usage"], queryFn: getUsage });
  const capacity = useQuery({ queryKey: ["capacity", storage.id], queryFn: () => storage.getCapacity() });

  const save = useMutation({
    mutationFn: (patch: { default_view?: ViewMode; default_sort?: SortKey }) => updateProfile(user.id, patch),
    onSuccess: () => {
      toast.success("Preferência salva.");
      void queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível salvar."),
  });

  return (
    <>
      <PageHeader title="Configurações" description="Preferências do seu espaço." />
      <div className="flex flex-col gap-4">
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="text-lg font-semibold text-foreground">Visualização padrão</h2>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <ViewToggle
              view={toViewMode(profile.data?.default_view) ?? "list"}
              onChange={(default_view) => save.mutate({ default_view })}
            />
            <SortControls
              sort={toSortKey(profile.data?.default_sort) ?? "name"}
              dir="asc"
              onSort={(default_sort) => save.mutate({ default_sort })}
              onDir={() => undefined}
            />
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="text-lg font-semibold text-foreground">Armazenamento</h2>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Provedor</dt>
              <dd className="font-medium text-foreground">{storage.label}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Em uso</dt>
              <dd className="font-medium text-foreground">
                {usage.data ? `${formatBytes(usage.data.usedBytes)} em ${usage.data.fileCount} arquivo(s)` : "—"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Tamanho máximo por arquivo</dt>
              <dd className="font-medium text-foreground">{formatBytes(storage.maxFileBytes)}</dd>
            </div>
            {capacity.data ? (
              <div>
                <dt className="text-muted-foreground">Capacidade total</dt>
                <dd className="font-medium text-foreground">{formatBytes(capacity.data.totalBytes)}</dd>
              </div>
            ) : null}
          </dl>
          <p className="mt-4 text-sm text-muted-foreground">
            Não há uma cota fixa por pessoa. A capacidade real depende do serviço de armazenamento e
            dos limites configurados nele.
          </p>
        </section>
      </div>
    </>
  );
}
