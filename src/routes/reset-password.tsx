import { useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSessionState } from "@/hooks/use-session-user";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Definir nova senha | Cloud Society" },
      { name: "description", content: "Defina uma nova senha para a sua conta no Cloud Society." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const session = useSessionState();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (password.length < 8) return setError("A senha precisa ter pelo menos 8 caracteres.");
    if (password !== confirm) return setError("As senhas não coincidem.");
    setError(null);
    setPending(true);
    const { error: failure } = await supabase.auth.updateUser({ password });
    setPending(false);
    if (failure) return setError("Não foi possível alterar a senha. Solicite um novo link.");
    toast.success("Senha alterada.");
    void navigate({ to: "/painel", replace: true });
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <Link to="/" className="mb-8">
        <Logo />
      </Link>
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 shadow-soft sm:p-8">
        <h1 className="text-2xl font-semibold text-foreground">Definir nova senha</h1>
        {session === "loading" ? (
          <Loader2 className="mt-6 size-5 animate-spin text-muted-foreground" aria-label="Carregando" />
        ) : session === "signed-out" ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">Este link é inválido ou expirou.</p>
            <Button asChild className="mt-6 w-full">
              <Link to="/auth" search={{ modo: "recuperar" }}>
                Solicitar novo link
              </Link>
            </Button>
          </>
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className="mt-6 flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-2">
              <Label htmlFor="new-password">Nova senha</Label>
              <Input id="new-password" type="password" value={password} maxLength={72} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="confirm-password">Confirmar senha</Label>
              <Input id="confirm-password" type="password" value={confirm} maxLength={72} autoComplete="new-password" onChange={(e) => setConfirm(e.target.value)} />
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : null}
              Salvar nova senha
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
