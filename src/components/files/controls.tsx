import { useState, type ReactNode } from "react";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, LayoutGrid, List } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCurrentUser } from "@/hooks/use-current-user";
import { getProfile, type SortDir, type SortKey, type ViewMode } from "@/lib/files/api";
import { cn } from "@/lib/utils";
import { ErrorState, ListSkeleton } from "./states";

export function toSortKey(value: unknown): SortKey | undefined {
  return value === "name" || value === "date" || value === "size" ? value : undefined;
}

export function toViewMode(value: unknown): ViewMode | undefined {
  return value === "list" || value === "grid" ? value : undefined;
}

export function useProfile() {
  const user = useCurrentUser();
  return useQuery({ queryKey: ["profile", user.id], queryFn: () => getProfile(user.id) });
}

/** View mode for pages that keep it in memory, starting from the saved preference. */
export function useViewMode(): [ViewMode, (view: ViewMode) => void] {
  const profile = useProfile();
  const [override, setOverride] = useState<ViewMode | null>(null);
  return [override ?? toViewMode(profile.data?.default_view) ?? "list", setOverride];
}

export function ViewToggle({ view, onChange }: { view: ViewMode; onChange: (view: ViewMode) => void }) {
  const options = [
    { value: "list" as const, label: "Visualizar em lista", icon: List },
    { value: "grid" as const, label: "Visualizar em grade", icon: LayoutGrid },
  ];
  return (
    <div role="group" aria-label="Modo de visualização" className="flex shrink-0 rounded-lg border border-border bg-card p-0.5">
      {options.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-label={label}
          aria-pressed={view === value}
          onClick={() => onChange(value)}
          className={cn(
            "grid size-8 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
            view === value && "bg-secondary text-foreground",
          )}
        >
          <Icon className="size-4" />
        </button>
      ))}
    </div>
  );
}

export function SortControls({
  sort,
  dir,
  onSort,
  onDir,
}: {
  sort: SortKey;
  dir: SortDir;
  onSort: (sort: SortKey) => void;
  onDir: (dir: SortDir) => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Select value={sort} onValueChange={(next) => onSort(toSortKey(next) ?? "name")}>
        <SelectTrigger aria-label="Ordenar por" className="h-9 w-36 bg-card">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="name">Nome</SelectItem>
          <SelectItem value="date">Data</SelectItem>
          <SelectItem value="size">Tamanho</SelectItem>
        </SelectContent>
      </Select>
      <Button
        variant="outline"
        size="icon"
        className="bg-card"
        aria-label={dir === "asc" ? "Ordem crescente. Alterar para decrescente" : "Ordem decrescente. Alterar para crescente"}
        onClick={() => onDir(dir === "asc" ? "desc" : "asc")}
      >
        {dir === "asc" ? <ArrowUp /> : <ArrowDown />}
      </Button>
    </div>
  );
}

/** Loading, error and empty handling shared by every listing page. */
export function QueryView<T>({
  query,
  isEmpty,
  empty,
  children,
}: {
  query: UseQueryResult<T>;
  isEmpty: (data: T) => boolean;
  empty: ReactNode;
  children: (data: T) => ReactNode;
}) {
  if (query.isPending) return <ListSkeleton />;
  if (query.isError) {
    return (
      <ErrorState
        message={query.error instanceof Error ? query.error.message : "Não foi possível carregar."}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (isEmpty(query.data)) return <>{empty}</>;
  return <>{children(query.data)}</>;
}
