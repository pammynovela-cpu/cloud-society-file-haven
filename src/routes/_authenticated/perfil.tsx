import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, ShieldCheck, ShieldOff, UserPlus, UserRound, UserMinus, Camera } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/AppShell";
import { BannerEditor } from "@/components/app/BannerEditor";
import { useProfile } from "@/components/files/controls";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAvatar, useBanner } from "@/hooks/use-avatar";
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
  const avatar = useAvatar();
  const banner = useBanner();
  const [bannerOpen, setBannerOpen] = useState(false);
  const [personSearch, setPersonSearch] = useState("");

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
  const acceptedCountPlaceholder = `${accepted.length} amigo(s)`;
  const incoming = rows.filter((f) => f.friendship_status === "pending" && f.incoming);
  const outgoing = rows.filter((f) => f.friendship_status === "pending" && !f.incoming);
  const followedIds = new Set((followed.data ?? []).map((f) => f.user_id));
  const foundPerson = person.data?.[0];

  return (
    <>
      <BannerEditor open={bannerOpen} onOpenChange={setBannerOpen} currentPath={banner.path} />
      <PageHeader title="Perfil" description="Seu espaço e suas conexões no Cloud Society." />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="relative h-40 w-full overflow-hidden bg-gradient-to-r from-slate-800 via-cyan-800 to-teal-600 sm:h-52" aria-label="Capa do perfil"><div className="absolute -right-12 -top-24 size-80 rounded-full border border-white/15" /><div className="absolute right-24 -top-28 size-72 rounded-full border border-white/15" /><div className="absolute inset-0 bg-gradient-to-t from-slate-950/25 to-transparent" />{banner.url ? <img src={banner.url} alt="Capa do perfil" className="absolute inset-0 size-full object-cover" /> : <span className="absolute bottom-4 left-6 text-xs font-semibold tracking-[0.24em] text-white/80">CLOUD SOCIETY</span>}{banner.isError ? <span role="alert" className="absolute bottom-4 left-6 rounded-full bg-black/45 px-3 py-1 text-xs text-white">Não foi possível carregar a capa agora.</span> : null}<button type="button" onClick={() => setBannerOpen(true)} className="absolute right-3 top-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-black/40 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-white"><Camera className="size-3.5" />Editar banner</button></div>
          <div className="relative px-5 pb-6 sm:px-8">
            <div className="-mt-14 flex flex-wrap items-end justify-between gap-3 sm:-mt-16">
              <Avatar className="size-28 border-4 border-white shadow-xl sm:size-36">
                <AvatarImage src={avatar.url ?? undefined} alt="Foto de perfil" className="object-cover" />
                <AvatarFallback className="bg-muted text-3xl"><UserRound className="size-12" /></AvatarFallback>
              </Avatar>
              <Button asChild variant="outline" className="mb-1 rounded-full">
                <Link to="/configuracoes"><Camera className="mr-2 size-4" />Editar perfil</Link>
              </Button>
            </div>
            <div className="mt-3">
              <h2 className="text-2xl font-bold text-slate-900">{profile.data?.display_name || "Seu perfil"}</h2>
              <p className="text-slate-500">@{(profile.data as { username?: string | null } | null)?.username || "usuario"}</p>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span className="text-sm text-muted-foreground">{acceptedCountPlaceholder}</span>
              <Button asChild size="sm" variant="outline" className="rounded-full">
                <a href="#file-access"><ShieldCheck className="mr-2 size-4" />Gerenciar acesso aos arquivos</a>
              </Button>
            </div>
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-slate-900"><UserPlus className="size-5" /> Adicionar amigo e seguir</h2>
          <p className="mb-4 text-sm text-muted-foreground">Digite o nome de usuário completo para encontrar uma pessoa. Você pode adicioná-la como amiga, segui-la ou fazer as duas coisas.</p>
          <div className="flex gap-2">
            <Input value={personSearch} onChange={(e) => setPersonSearch(e.target.value.replace(/^@/, ""))} maxLength={24} placeholder="@nome_de_usuario" />
          </div>
          {!USERNAME_PATTERN.test(personSearch.trim()) && personSearch.length > 0 ? <p className="mt-2 text-xs text-muted-foreground">Digite de 3 a 24 letras, números ou _.</p> : null}
          {person.isFetching ? <p className="mt-3 text-sm text-muted-foreground">Procurando...</p> : null}
          {foundPerson ? <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="font-medium">@{foundPerson.username}</span>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => addFriend.mutate(foundPerson.username)} disabled={addFriend.isPending}><UserPlus className="mr-1 size-4" /> Adicionar amigo</Button>
              {followedIds.has((followed.data ?? []).find((f) => f.username?.toLowerCase() === foundPerson.username.toLowerCase())?.user_id ?? "") ? <Button size="sm" variant="outline" disabled>Seguindo</Button> : <Button size="sm" onClick={() => follow.mutate(foundPerson.username)} disabled={follow.isPending}>Seguir</Button>}
            </div>
          </div> : null}
          {person.data?.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Nenhuma pessoa encontrada com esse nome de usuário.</p> : null}
        </section>

        <section id="file-access" className="scroll-mt-6 rounded-2xl border border-border bg-card p-5">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold"><ShieldCheck className="size-5" /> Acesso aos meus arquivos</h2>
          <p className="mb-4 text-sm text-muted-foreground">Escolha pessoa por pessoa. Somente amigos aceitos aparecem aqui. Autorizar permite visualizar e baixar os itens que você compartilhar com essa pessoa; não permite editar, mover ou excluir.</p>
          {friends.isPending ? <Loader2 className="animate-spin" /> : accepted.length === 0 ? <p className="text-sm text-muted-foreground">Você ainda não tem amigos. Adicione alguém acima para poder autorizar o acesso.</p> : accepted.map((f) => <div key={f.friend_id} className="flex flex-col gap-3 border-t border-slate-100 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0"><p className="font-medium">{f.display_name || "Usuário"}</p><p className="text-sm text-muted-foreground">@{f.username ?? "sem_usuario"}</p></div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={f.file_access_enabled ? "outline" : "default"} disabled={setAccess.isPending} onClick={() => setAccess.mutate({ id: f.friend_id, enabled: !f.file_access_enabled })}>{f.file_access_enabled ? <><ShieldOff className="mr-1 size-4" /> Não permitir acesso</> : <><ShieldCheck className="mr-1 size-4" /> Permitir acesso</>}</Button>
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

      </div>
    </>
  );
}
