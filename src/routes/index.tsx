import { createFileRoute, Link } from "@tanstack/react-router";
import { FolderOpen, ShieldCheck, Users } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { useSessionState } from "@/hooks/use-session-user";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Cloud Society: seus arquivos, seu espaço, sua nuvem" },
      {
        name: "description",
        content: "Guarde, organize e compartilhe seus arquivos em um espaço simples e acolhedor.",
      },
      { property: "og:title", content: "Cloud Society: seus arquivos, seu espaço, sua nuvem" },
      {
        property: "og:description",
        content: "Guarde, organize e compartilhe seus arquivos em um espaço simples e acolhedor.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  { icon: FolderOpen, title: "Tudo organizado", text: "Pastas, busca por nome, favoritos e recentes para achar o que precisa." },
  { icon: Users, title: "Compartilhe com cuidado", text: "Escolha quem vê ou edita e revogue o acesso quando quiser." },
  { icon: ShieldCheck, title: "Privado por padrão", text: "Só você acessa seus arquivos, exceto o que decidir compartilhar." },
];

function Landing() {
  const session = useSessionState();
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-5 sm:px-6">
        <Logo />
        {session === "signed-in" ? (
          <Button asChild>
            <Link to="/painel">Ir para o painel</Link>
          </Button>
        ) : (
          <Button asChild variant="outline" className="bg-card">
            <Link to="/auth">Entrar</Link>
          </Button>
        )}
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-20 sm:px-6">
        <section className="py-16 text-center sm:py-24">
          <p className="text-sm font-medium uppercase tracking-widest text-rose">Cloud Society</p>
          <h1 className="mx-auto mt-4 max-w-2xl text-4xl font-semibold leading-tight text-foreground sm:text-6xl">
            Seus arquivos. Seu espaço. Sua nuvem.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base text-muted-foreground sm:text-lg">
            Um lugar simples e acolhedor para guardar, organizar e compartilhar o que importa.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link to="/auth" search={{ modo: "criar" }}>
                Criar conta
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="bg-card">
              <Link to="/auth">Já tenho conta</Link>
            </Button>
          </div>
        </section>
        <section className="grid gap-4 sm:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <article key={title} className="rounded-2xl border border-border bg-card p-6">
              <span className="grid size-11 place-items-center rounded-full bg-gold-soft text-rose">
                <Icon className="size-5" />
              </span>
              <h2 className="mt-4 text-lg font-semibold text-foreground">{title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </article>
          ))}
        </section>
      </main>
    </div>
  );
}
