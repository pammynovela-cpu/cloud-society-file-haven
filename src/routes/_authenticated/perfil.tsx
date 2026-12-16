import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, ShieldCheck, ShieldOff, UserPlus, UserRound, UserMinus } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/AppShell";
import { useProfile } from "@/components/files/controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCurrentUser } from "@/hooks/use-current-user";
import { supabase } from "@/integrations/supabase/client";

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,24}$/;
type Person = { username: string };
type Friendship = {
  friend_id: string;
  username: string | null;
  display_name: string;
  friendship_status: "pending" | "accepted";
  incoming: boolean;
  file_access_enabled: boolean;
};
type FollowedPerson = { user_id: string; username: string | null; display_name: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- friend/follow RPCs are defined in SQL migrations; generated Supabase types may lag.
const db = supabase as any;

export const Route = createFileRoute("/_authenticated/perfil")({
  head: () => ({ meta: [{ title: "Perfil | Cloud Society" }, { name: "description", content: "Seus dados de conta, amizades e privacidade no Cloud Society." }] }),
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
  const [personSearch, setPersonSearch] = useState("");

  useEffect(() => {
    if (profile.data) {
      setName(profile.data.display_name);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- username column is introduced by a SQL migration.
      setUsername((profile.data as any).username ?? "");
    }
  }, [profile.data]);

  const friends = useQuery({
    queryKey: ["friendships", user.id],
    queryFn: async () => {
      const { data, error } = await db.rpc("my_friendships");
      if (error) throw error;
      return (data ?? []) as Friendship[];
    },
  });
  const followed = useQuery({
    queryKey: ["following", user.id],
    queryFn: async () => {
      const { data, error } = await db.rpc("my_following");
      if (error) throw error;
      return (data ?? []) as FollowedPerson[];
    },
  });
  const person = useQuery({
    queryKey: ["profile-person-search", personSearch.trim().toLowerCase()],
    enabled: USERNAME_PATTERN.test(personSearch.trim()),
    queryFn: async () => {
      const { data, error } = await db.rpc("find_person_by_username", { _username: personSearch.trim() });
      if (error) throw error;
      return (data ?? []) as Person[];
    },
  });
  const refreshSocial = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["friendships", user.id] }),
      queryClient.invalidateQueries({ queryKey: ["following", user.id] }),
      queryClient.invalidateQueries({ queryKey: ["profile-person-search"] }),
    ]);
  };

  const saveName = useMutation({
    mutationFn: async () => {
      const clean = username.trim().replace(/^@/, "");
      if (clean && !USERNAME_PATTERN.test(clean)) throw new Error("Use de 3 a 24 letras, números ou _ no nome de usuário.");
      const { error } = await db.from("profiles").update({ display_name: name.trim().slice(0, 80), username: clean || null }).eq("id", user.id);
      if (error?.code === "23505") throw new Error("Esse nome de usuário já está em uso.");
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Perfil atualizado."); void queryClient.invalidateQueries({ queryKey: ["profile"] }); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível salvar."),
  });
  const savePassword = useMutation({
    mutationFn: async () => {
      if (!current) throw new Error("Informe sua senha atual.");
      if (next.length < 8) throw new Error("A nova senha precisa ter pelo menos 8 caracteres.");
      const { error } = await supabase.auth.updateUser({ password: next, current_password: current });
      if (error) throw new Error("Não foi possível alterar a senha. Confira a senha atual.");
    },
    onSuccess: () => { toast.success("Senha alterada."); setCurrent(""); setNext(""); },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível alterar."),
  });
  const addFriend = useMutation({
    mutationFn: async (handle: string) => {
      const { error } = await db.rpc("request_friend", { _username: handle });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Solicitação de amizade enviada."); void refreshSocial(); },
    onError: (error: Error) => toast.error(error.message || "Não foi possível enviar a solicitação."),
  });
  const respondFriend = useMutation({
    mutationFn: async ({ id, accept }: { id: string; accept: boolean }) => {
      const { error } = await db.rpc("respond_friend_request", { _requester: id, _accept: accept });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Solicitação atualizada."); void refreshSocial(); },
    onError: (error: Error) => toast.error(error.message || "Não foi possível atualizar a solicitação."),
  });
  const setAccess = useMutation({
    mutationFn: async ({ id, enabled }: { id: string; enabled: boolean }) => {
      const { error } = await db.rpc("set_friend_file_access", { _friend_id: id, _enabled: enabled });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Permissão de arquivos atualizada."); void refreshSocial(); },
    onError: (error: Error) => toast.error(error.message || "Não foi possível alterar a permissão."),
  });
  const follow = useMutation({
    mutationFn: async (handle: string) => {
      const { error } = await db.rpc("follow_person", { _username: handle });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Você começou a seguir essa pessoa."); void refreshSocial(); },
    onError: (error: Error) => toast.error(error.message || "Não foi possível seguir essa pessoa."),
  });
  const unfollow = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db.rpc("unfollow_person", { _following_id: id });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Você deixou de seguir essa pessoa."); void refreshSocial(); },
    onError: (error: Error) => toast.error(error.message || "Não foi possível deixar de seguir."),
  });

  const rows = friends.data ?? [];
  const accepted = rows.filter((f) => f.friendship_status === "accepted");
  const incoming = rows.filter((f) => f.friendship_status === "pending" && f.incoming);
  const outgoing = rows.filter((f) => f.friendship_status === "pending" && !f.incoming);
  const followedIds = new Set((followed.data ?? []).map((f) => f.user_id));
  const foundPerson = person.data?.[0];

  return (
    <>
      <PageHeader title="Perfil" description="Seus dados de conta, amizades e privacidade." />
      <div className="flex max-w-2xl flex-col gap-4">
        <form onSubmit={(event: FormEvent) => { event.preventDefault(); saveName.mutate(); }} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-lg font-semibold text-foreground">Seus dados de conta</h2>
          <div className="flex flex-col gap-2"><Label htmlFor="profile-email">E-mail</Label><Input id="profile-email" value={user.email} readOnly disabled /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="profile-name">Nome de exibição</Label><Input id="profile-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="profile-username">Nome de usuário</Label><Input id="profile-username" value={username} maxLength={24} placeholder="seu_usuario" onChange={(e) => setUsername(e.target.value.replace(/^@/, ""))} /><p className="text-xs text-muted-foreground">Use letras, números ou _. Seus amigos poderão encontrar você por @nome de usuário.</p></div>
          <Button type="submit" disabled={saveName.isPending} className="self-start">{saveName.isPending ? <Loader2 className="animate-spin" /> : null}Salvar</Button>
        </form>

        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold"><UserPlus className="size-5" /> Adicionar amigo e seguir</h2>
          <p className="mb-4 text-sm text-muted-foreground">Digite o nome de usuário completo para encontrar uma pessoa. Você pode adicioná-la como amiga, segui-la ou fazer as duas coisas.</p>
          <div className="flex gap-2">
            <Input value={personSearch} onChange={(e) => setPersonSearch(e.target.value.replace(/^@/, ""))} maxLength={24} placeholder="@nome_de_usuario" />
          </div>
          {!USERNAME_PATTERN.test(personSearch.trim()) && personSearch.length > 0 ? <p className="mt-2 text-xs text-muted-foreground">Digite de 3 a 24 letras, números ou _.</p> : null}
          {person.isFetching ? <p className="mt-3 text-sm text-muted-foreground">Procurando...</p> : null}
          {foundPerson ? <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3">
            <span className="font-medium">@{foundPerson.username}</span>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => addFriend.mutate(foundPerson.username)} disabled={addFriend.isPending}><UserPlus className="mr-1 size-4" /> Adicionar amigo</Button>
              {followedIds.has((followed.data ?? []).find((f) => f.username?.toLowerCase() === foundPerson.username.toLowerCase())?.user_id ?? "") ? <Button size="sm" variant="outline" disabled>Seguindo</Button> : <Button size="sm" onClick={() => follow.mutate(foundPerson.username)} disabled={follow.isPending}>Seguir</Button>}
            </div>
          </div> : null}
          {person.data?.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Nenhuma pessoa encontrada com esse nome de usuário.</p> : null}
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold"><ShieldCheck className="size-5" /> Quem pode ver meus arquivos</h2>
          <p className="mb-4 text-sm text-muted-foreground">Escolha pessoa por pessoa. Somente amigos aceitos aparecem aqui. Autorizar permite visualizar e baixar os itens que você compartilhar com essa pessoa; não permite editar, mover ou excluir.</p>
          {friends.isPending ? <Loader2 className="animate-spin" /> : accepted.length === 0 ? <p className="text-sm text-muted-foreground">Você ainda não tem amigos. Adicione alguém acima para poder autorizar o acesso.</p> : accepted.map((f) => <div key={f.friend_id} className="flex flex-col gap-3 border-t border-border py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0"><p className="font-medium">{f.display_name || "Usuário"}</p><p className="text-sm text-muted-foreground">@{f.username ?? "sem_usuario"}</p></div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={f.file_access_enabled ? "default" : "outline"} disabled={setAccess.isPending || f.file_access_enabled} onClick={() => setAccess.mutate({ id: f.friend_id, enabled: true })}><ShieldCheck className="mr-1 size-4" /> {f.file_access_enabled ? "Autorizado" : "Permitir"}</Button>
              <Button size="sm" variant="outline" disabled={setAccess.isPending || !f.file_access_enabled} onClick={() => setAccess.mutate({ id: f.friend_id, enabled: false })}><ShieldOff className="mr-1 size-4" /> Bloquear</Button>
            </div>
          </div>)}
          <p className="mt-3 text-xs text-muted-foreground">A autorização não compartilha tudo automaticamente. Para liberar um arquivo ou pasta, use também a opção Compartilhar no próprio item.</p>
        </section>

        {incoming.length > 0 ? <section className="rounded-2xl border border-border bg-card p-5"><h2 className="mb-3 text-lg font-semibold">Solicitações de amizade recebidas</h2>{incoming.map((f) => <div key={f.friend_id} className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-3"><span>@{f.username}</span><div className="flex gap-2"><Button size="sm" onClick={() => respondFriend.mutate({ id: f.friend_id, accept: true })}><Check className="mr-1 size-4" /> Aceitar</Button><Button size="sm" variant="outline" onClick={() => respondFriend.mutate({ id: f.friend_id, accept: false })}>Recusar</Button></div></div>)}</section> : null}

        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><UserRound className="size-5" /> Pessoas que você segue</h2>
          {followed.isPending ? <Loader2 className="animate-spin" /> : (followed.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">Você ainda não segue ninguém.</p> : (followed.data ?? []).map((f) => <div key={f.user_id} className="flex items-center justify-between gap-3 border-t border-border py-3"><div className="min-w-0"><p className="font-medium">{f.display_name || "Usuário"}</p><p className="text-sm text-muted-foreground">@{f.username ?? "sem_usuario"}</p></div><Button size="sm" variant="outline" onClick={() => unfollow.mutate(f.user_id)} disabled={unfollow.isPending}><UserMinus className="mr-1 size-4" /> Deixar de seguir</Button></div>)}
          {outgoing.length > 0 ? <p className="mt-3 text-xs text-muted-foreground">Solicitações enviadas: {outgoing.map((f) => `@${f.username}`).join(", ")}</p> : null}
        </section>

        <form onSubmit={(event: FormEvent) => { event.preventDefault(); savePassword.mutate(); }} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-lg font-semibold text-foreground">Alterar senha</h2>
          <div className="flex flex-col gap-2"><Label htmlFor="current-password">Senha atual</Label><Input id="current-password" type="password" value={current} maxLength={72} autoComplete="current-password" onChange={(e) => setCurrent(e.target.value)} /></div>
          <div className="flex flex-col gap-2"><Label htmlFor="next-password">Nova senha</Label><Input id="next-password" type="password" value={next} maxLength={72} autoComplete="new-password" onChange={(e) => setNext(e.target.value)} /></div>
          <Button type="submit" disabled={savePassword.isPending} className="self-start">{savePassword.isPending ? <Loader2 className="animate-spin" /> : null}Alterar senha</Button>
        </form>
      </div>
    </>
  );
}
