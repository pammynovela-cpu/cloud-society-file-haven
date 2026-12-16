import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Search, UserPlus, Users, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCurrentUser } from "@/hooks/use-current-user";
import { supabase } from "@/integrations/supabase/client";

type Person = { username: string };
const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,24}$/;
type Friendship = {
  friend_id: string;
  username: string | null;
  display_name: string;
  friendship_status: "pending" | "accepted";
  incoming: boolean;
  file_access_enabled: boolean;
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- RPCs are added by SQL migrations; generated Supabase types lag behind.
const db = supabase as any;

export const Route = createFileRoute("/_authenticated/amigos")({
  head: () => ({ meta: [{ title: "Amigos | Cloud Society" }] }),
  component: FriendsPage,
});

function FriendsPage() {
  const user = useCurrentUser();
  const client = useQueryClient();
  const [term, setTerm] = useState("");
  const friends = useQuery({
    queryKey: ["friendships", user.id],
    queryFn: async () => {
      const { data, error } = await db.rpc("my_friendships");
      if (error) throw error;
      return (data ?? []) as Friendship[];
    },
  });
  const search = useQuery({
    queryKey: ["people-search", term],
    // Only a complete username is looked up: the server never lists partial matches.
    enabled: USERNAME_PATTERN.test(term.trim()),
    queryFn: async () => {
      const { data, error } = await db.rpc("find_person_by_username", { _username: term.trim() });
      if (error) throw error;
      return (data ?? []) as Person[];
    },
  });
  const refresh = () => client.invalidateQueries({ queryKey: ["friendships", user.id] });
  const request = useMutation({
    mutationFn: async (username: string) => {
      const { error } = await db.rpc("request_friend", { _username: username });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Solicitação enviada."); void refresh(); },
    onError: (e: Error) => toast.error(e.message || "Não foi possível enviar a solicitação."),
  });
  const respond = useMutation({
    mutationFn: async ({ id, accept }: { id: string; accept: boolean }) => {
      const { error } = await db.rpc("respond_friend_request", { _requester: id, _accept: accept });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Solicitação atualizada."); void refresh(); },
    onError: (e: Error) => toast.error(e.message || "Não foi possível atualizar."),
  });
  const permission = useMutation({
    mutationFn: async ({ id, enabled }: { id: string; enabled: boolean }) => {
      const { error } = await db.rpc("set_friend_file_access", { _friend_id: id, _enabled: enabled });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Autorização atualizada."); void refresh(); },
    onError: (e: Error) => toast.error(e.message || "Não foi possível alterar a autorização."),
  });

  const rows = friends.data ?? [];
  const accepted = rows.filter((f) => f.friendship_status === "accepted");
  const incoming = rows.filter((f) => f.friendship_status === "pending" && f.incoming);
  const outgoing = rows.filter((f) => f.friendship_status === "pending" && !f.incoming);

  return (
    <>
      <PageHeader title="Amigos" description="Adicione pessoas pelo nome de usuário e controle quem pode ver e baixar os arquivos que você compartilhar." />
      <section className="mb-6 rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-3 font-semibold">Encontrar pessoas</h2>
        <div className="flex gap-2">
          <Input value={term} onChange={(e) => setTerm(e.target.value.replace(/^@/, ""))} placeholder="Digite o @nome de usuário completo" maxLength={24} />
          <Button type="button" variant="outline" disabled={!USERNAME_PATTERN.test(term.trim())}><Search className="size-4" /></Button>
        </div>
        {search.isFetching ? <p className="mt-3 text-sm text-muted-foreground">Buscando...</p> : null}
        {search.data?.map((person) => (
          <div key={person.username} className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-border p-3">
            <div className="min-w-0"><p className="truncate font-medium">@{person.username}</p></div>
            <Button size="sm" onClick={() => request.mutate(person.username)} disabled={request.isPending}><UserPlus className="mr-1 size-4" /> Adicionar</Button>
          </div>
        ))}
        {search.data?.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Nenhuma pessoa com esse nome de usuário.</p> : null}
        <p className="mt-3 text-xs text-muted-foreground">Por privacidade, a busca só encontra o nome de usuário exato.</p>
      </section>

      {incoming.length > 0 ? <section className="mb-6 rounded-2xl border border-border bg-card p-5"><h2 className="mb-3 font-semibold">Solicitações recebidas</h2>{incoming.map((f) => <div key={f.friend_id} className="flex items-center justify-between gap-3 border-t border-border py-3"><span> @{f.username}</span><div className="flex gap-2"><Button size="sm" onClick={() => respond.mutate({ id: f.friend_id, accept: true })}><Check className="mr-1 size-4" /> Aceitar</Button><Button size="sm" variant="outline" onClick={() => respond.mutate({ id: f.friend_id, accept: false })}><X className="mr-1 size-4" /> Recusar</Button></div></div>)}</section> : null}

      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold"><Users className="size-4" /> Suas amizades</h2>
        <p className="mb-4 text-sm text-muted-foreground">A amizade não libera arquivos automaticamente. Você decide individualmente.</p>
        {friends.isPending ? <Loader2 className="animate-spin" /> : accepted.length === 0 ? <p className="text-sm text-muted-foreground">Você ainda não tem amigos adicionados.</p> : accepted.map((f) => (
          <div key={f.friend_id} className="flex flex-col gap-3 border-t border-border py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0"><p className="font-medium">{f.display_name || "Usuário"}</p><p className="text-sm text-muted-foreground">Nome de usuário: @{f.username ?? "sem_usuario"}</p></div>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Autorizar acesso:</span>
              <Button size="sm" variant={f.file_access_enabled ? "default" : "outline"} disabled={permission.isPending} onClick={() => permission.mutate({ id: f.friend_id, enabled: true })}>SIM</Button>
              <Button size="sm" variant={!f.file_access_enabled ? "destructive" : "outline"} disabled={permission.isPending} onClick={() => permission.mutate({ id: f.friend_id, enabled: false })}>NÃO</Button>
            </div>
          </div>
        ))}
        {outgoing.length > 0 ? <p className="mt-3 text-xs text-muted-foreground">Solicitações enviadas: {outgoing.map((f) => `@${f.username}`).join(", ")}</p> : null}
      </section>
    </>
  );
}
