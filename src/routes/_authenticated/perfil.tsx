import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/AppShell";
import { useProfile } from "@/components/files/controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCurrentUser } from "@/hooks/use-current-user";
import { supabase } from "@/integrations/supabase/client";
import { updateProfile } from "@/lib/files/api";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- username column is introduced by a SQL migration.
const db = supabase as any;
export const Route = createFileRoute("/_authenticated/perfil")({
  head: () => ({ meta: [{ title: "Perfil | Cloud Society" }, { name: "description", content: "Seus dados de conta no Cloud Society." }] }),
  component: ProfilePage,
});

function ProfilePage() {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const profile = useProfile();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  useEffect(() => {
    if (profile.data) {
      setName(profile.data.display_name);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- username column is introduced by a SQL migration.
      setUsername((profile.data as any).username ?? "");
    }
  }, [profile.data]);

  const saveName = useMutation({
    mutationFn: async () => {
      const clean = username.trim().replace(/^@/, "");
      if (clean && !/^[a-zA-Z0-9_]{3,24}$/.test(clean)) throw new Error("Use de 3 a 24 letras, números ou _ no nome de usuário.");
      const { error } = await db.from("profiles").update({ display_name: name.trim().slice(0, 80), username: clean || null }).eq("id", user.id);
      if (error?.code === "23505") throw new Error("Esse nome de usuário já está em uso.");
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Perfil atualizado."); void queryClient.invalidateQueries({ queryKey: ["profile"] }); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível salvar."),
  });
  const savePassword = useMutation({
    mutationFn: async () => {
      if (next.length < 8) throw new Error("A nova senha precisa ter pelo menos 8 caracteres.");
      const { error } = await supabase.auth.updateUser({ password: next, current_password: current });
      if (error) throw new Error("Não foi possível alterar a senha. Confira a senha atual.");
    },
    onSuccess: () => { toast.success("Senha alterada."); setCurrent(""); setNext(""); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível alterar."),
  });
  return <>
    <PageHeader title="Perfil" description="Seus dados de conta." />
    <div className="flex max-w-xl flex-col gap-4">
      <form onSubmit={(event: FormEvent) => { event.preventDefault(); saveName.mutate(); }} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-col gap-2"><Label htmlFor="profile-email">E-mail</Label><Input id="profile-email" value={user.email} readOnly disabled /></div>
        <div className="flex flex-col gap-2"><Label htmlFor="profile-name">Nome de exibição</Label><Input id="profile-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></div>
        <div className="flex flex-col gap-2"><Label htmlFor="profile-username">Nome de usuário</Label><Input id="profile-username" value={username} maxLength={24} placeholder="seu_usuario" onChange={(e) => setUsername(e.target.value.replace(/^@/, ""))} /><p className="text-xs text-muted-foreground">Use letras, números ou _. Seus amigos poderão encontrar você por @nome de usuário.</p></div>
        <Button type="submit" disabled={saveName.isPending} className="self-start">{saveName.isPending ? <Loader2 className="animate-spin" /> : null}Salvar</Button>
      </form>
      <form onSubmit={(event: FormEvent) => { event.preventDefault(); savePassword.mutate(); }} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold text-foreground">Alterar senha</h2>
        <div className="flex flex-col gap-2"><Label htmlFor="current-password">Senha atual</Label><Input id="current-password" type="password" value={current} maxLength={72} autoComplete="current-password" onChange={(e) => setCurrent(e.target.value)} /></div>
        <div className="flex flex-col gap-2"><Label htmlFor="next-password">Nova senha</Label><Input id="next-password" type="password" value={next} maxLength={72} autoComplete="new-password" onChange={(e) => setNext(e.target.value)} /></div>
        <Button type="submit" disabled={savePassword.isPending} className="self-start">{savePassword.isPending ? <Loader2 className="animate-spin" /> : null}Alterar senha</Button>
      </form>
    </div>
  </>;
}
