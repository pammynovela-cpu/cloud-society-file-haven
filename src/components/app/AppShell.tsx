import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Clock,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  Star,
  Trash2,
  UserRound,
  Users,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useCurrentUser } from "@/hooks/use-current-user";
import { supabase } from "@/integrations/supabase/client";
import { getProfile, getUsage } from "@/lib/files/api";
import { formatBytes } from "@/lib/files/format";

const NAV = [
  { to: "/painel", label: "Painel", icon: LayoutDashboard },
  { to: "/meu-espaco", label: "Meu espaço", icon: FolderOpen },
  { to: "/recentes", label: "Recentes", icon: Clock },
  { to: "/favoritos", label: "Favoritos", icon: Star },
  { to: "/compartilhados", label: "Compartilhados", icon: Users },
  { to: "/lixeira", label: "Lixeira", icon: Trash2 },
] as const;

const SECONDARY_NAV = [
  { to: "/configuracoes", label: "Configurações", icon: Settings },
  { to: "/perfil", label: "Perfil", icon: UserRound },
] as const;

const linkClass =
  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground";
const activeClass = "bg-card text-foreground shadow-soft [&_svg]:text-rose";

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const usage = useQuery({ queryKey: ["usage"], queryFn: getUsage });

  return (
    <div className="flex h-full flex-col gap-6">
      <nav aria-label="Principal" className="flex flex-col gap-1">
        {NAV.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className={linkClass}
            activeProps={{ className: activeClass }}
            {...(onNavigate ? { onClick: onNavigate } : {})}
          >
            <Icon className="size-4 shrink-0" />
            {label}
          </Link>
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-4">
        {usage.data ? (
          <div className="rounded-xl border border-border bg-card px-3 py-3">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Armazenamento
            </p>
            <p className="mt-1 text-sm text-foreground">
              <span className="font-semibold">{formatBytes(usage.data.usedBytes)}</span> em uso
            </p>
          </div>
        ) : null}
        <nav aria-label="Conta" className="flex flex-col gap-1">
          {SECONDARY_NAV.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className={linkClass}
              activeProps={{ className: activeClass }}
              {...(onNavigate ? { onClick: onNavigate } : {})}
            >
              <Icon className="size-4 shrink-0" />
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const user = useCurrentUser();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [term, setTerm] = useState("");
  const profile = useQuery({ queryKey: ["profile", user.id], queryFn: () => getProfile(user.id) });

  const displayName = profile.data?.display_name || user.email;
  const initial = (displayName.trim()[0] ?? "?").toUpperCase();

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    const q = term.trim();
    void navigate({ to: "/meu-espaco", search: q ? { q } : {} });
  }

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col gap-8 border-r border-border bg-sidebar px-4 py-6 lg:flex">
        <Link to="/painel" className="px-2">
          <Logo />
        </Link>
        <NavLinks />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-background/90 px-4 py-3 backdrop-blur-sm sm:px-6">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="shrink-0 lg:hidden" aria-label="Abrir menu">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex w-72 flex-col gap-8 bg-sidebar px-4 py-6">
              <SheetTitle className="px-2">
                <Logo />
              </SheetTitle>
              <SheetDescription className="sr-only">Menu de navegação</SheetDescription>
              <NavLinks onNavigate={() => setMenuOpen(false)} />
            </SheetContent>
          </Sheet>

          <form onSubmit={handleSearch} role="search" className="relative min-w-0 flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder="Buscar por nome"
              aria-label="Buscar arquivos e pastas por nome"
              maxLength={200}
              className="h-10 rounded-full border-border bg-card pl-9"
            />
          </form>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Abrir menu da conta"
                className="ml-auto grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-gold bg-gold-soft text-sm font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              >
                {initial}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="truncate font-normal">
                <span className="block truncate font-medium text-foreground">{displayName}</span>
                <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/perfil">
                  <UserRound /> Perfil
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/configuracoes">
                  <Settings /> Configurações
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void handleSignOut()}>
                <LogOut /> Sair
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="truncate text-2xl font-semibold text-foreground sm:text-3xl">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
