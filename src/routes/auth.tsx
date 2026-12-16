import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Loader2, MailCheck } from "lucide-react";
import { z } from "zod";
import { GoogleButton } from "@/components/app/GoogleButton";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSessionState } from "@/hooks/use-session-user";
import { supabase } from "@/integrations/supabase/client";
import { describeAuthError } from "@/lib/auth-errors";

type Mode = "entrar" | "criar" | "recuperar";

export const Route = createFileRoute("/auth")({
  validateSearch: (raw: Record<string, unknown>): { modo?: Mode } => {
    const modo = raw["modo"];
    return modo === "criar" || modo === "recuperar" ? { modo } : {};
  },
  head: () => ({
    meta: [
      { title: "Entrar | Cloud Society" },
      { name: "description", content: "Entre ou crie sua conta no Cloud Society." },
      { property: "og:title", content: "Entrar | Cloud Society" },
      { property: "og:description", content: "Entre ou crie sua conta no Cloud Society." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const emailSchema = z.string().trim().email().max(255);

const COPY: Record<Mode, { title: string; subtitle: string; submit: string }> = {
  entrar: { title: "Bem-vinda de volta", subtitle: "Entre para acessar o seu espaço.", submit: "Entrar" },
  criar: { title: "Crie sua conta", subtitle: "Seus arquivos. Seu espaço. Sua nuvem.", submit: "Criar conta" },
  recuperar: {
    title: "Recuperar senha",
    subtitle: "Enviaremos um link para você definir uma nova senha.",
    submit: "Enviar link",
  },
};

function AuthPage() {
  const { modo = "entrar" } = Route.useSearch();
  const navigate = useNavigate();
  const session = useSessionState();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (session === "signed-in") void navigate({ to: "/painel", replace: true });
  }, [session, navigate]);

  useEffect(() => {
    setError(null);
    setNotice(null);
  }, [modo]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) return setError("Informe um e-mail válido.");
    if (modo !== "recuperar" && password.length < 8) {
      return setError("A senha precisa ter pelo menos 8 caracteres.");
    }
    setPending(true);
    try {
      if (modo === "entrar") {
        const { error: failure } = await supabase.auth.signInWithPassword({ email: parsed.data, password });
        if (failure) setError(describeAuthError(failure, "entrar"));
      } else if (modo === "criar") {
        const { data, error: failure } = await supabase.auth.signUp({
          email: parsed.data,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth`,
            data: { display_name: name.trim().slice(0, 80) },
          },
        });
        if (failure) setError(describeAuthError(failure, "criar"));
        else if (!data.session) setNotice("Quase lá! Enviamos um link de confirmação para o seu e-mail.");
      } else {
        const { error: failure } = await supabase.auth.resetPasswordForEmail(parsed.data, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (failure) setError(describeAuthError(failure, "recuperar"));
        else setNotice("Se existir uma conta com esse e-mail, você receberá um link para redefinir a senha.");
      }
    } catch (failure) {
      // The login client can throw before any request is made (e.g. missing configuration).
      console.error("Falha no login:", failure instanceof Error ? failure.message : "erro desconhecido");
      setError(describeAuthError(failure, modo));
    } finally {
      setPending(false);
    }
  }

  const copy = COPY[modo];

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <Link to="/" className="mb-8">
        <Logo />
      </Link>
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-soft sm:p-8">
        <h1 className="text-2xl font-semibold text-foreground">{copy.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{copy.subtitle}</p>

        {notice ? (
          <div role="status" className="mt-6 flex gap-3 rounded-xl bg-gold-soft p-4 text-sm text-foreground">
            <MailCheck className="size-5 shrink-0 text-rose" />
            {notice}
          </div>
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className="mt-6 flex flex-col gap-4" noValidate>
            {modo === "criar" ? (
              <div className="flex flex-col gap-2">
                <Label htmlFor="name">Nome</Label>
                <Input id="name" value={name} maxLength={80} autoComplete="name" onChange={(e) => setName(e.target.value)} />
              </div>
            ) : null}
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">E-mail</Label>
              <Input id="email" type="email" value={email} maxLength={255} autoComplete="email" onChange={(e) => setEmail(e.target.value)} />
            </div>
            {modo !== "recuperar" ? (
              <div className="flex flex-col gap-2">
                <Label htmlFor="password">Senha</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  maxLength={72}
                  autoComplete={modo === "criar" ? "new-password" : "current-password"}
                  onChange={(e) => setPassword(e.target.value)}
                />
                {modo === "entrar" ? (
                  <Link to="/auth" search={{ modo: "recuperar" }} className="self-end text-sm text-rose hover:underline">
                    Esqueci minha senha
                  </Link>
                ) : null}
              </div>
            ) : null}
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" disabled={pending} className="h-10">
              {pending ? <Loader2 className="animate-spin" /> : null}
              {copy.submit}
            </Button>
            {modo !== "recuperar" ? (
              <>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
                </div>
                <GoogleButton />
              </>
            ) : null}
          </form>
        )}

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {modo === "entrar" ? (
            <>
              Ainda não tem conta?{" "}
              <Link to="/auth" search={{ modo: "criar" }} className="font-medium text-rose hover:underline">
                Criar conta
              </Link>
            </>
          ) : (
            <>
              Já tem conta?{" "}
              <Link to="/auth" className="font-medium text-rose hover:underline">
                Entrar
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
