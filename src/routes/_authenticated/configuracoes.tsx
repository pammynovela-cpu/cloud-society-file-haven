import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/AppShell";
import { SortControls, ViewToggle, toSortKey, toViewMode, useProfile } from "@/components/files/controls";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCurrentUser } from "@/hooks/use-current-user";
import { supabase } from "@/integrations/supabase/client";
import { getUsage, updateProfile, type SortKey, type ViewMode } from "@/lib/files/api";
import { formatBytes } from "@/lib/files/format";
import { storage } from "@/lib/storage";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- username column is introduced by a SQL migration.
const db = supabase as any;

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações | Cloud Society" },
      { name: "description", content: "Dados da conta, foto, senha e preferências." },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const profile = useProfile();
  const fileInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const usage = useQuery({ queryKey: ["usage"], queryFn: getUsage });
  const capacity = useQuery({ queryKey: ["capacity", storage.id], queryFn: () => storage.getCapacity() });

  const avatarPath = typeof user.user_metadata?.avatar_path === "string" ? user.user_metadata.avatar_path : null;

  useEffect(() => {
    if (profile.data) {
      setName(profile.data.display_name ?? "");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- username column is introduced by a SQL migration.
      setUsername((profile.data as any).username ?? "");
    }
  }, [profile.data]);

  useEffect(() => {
    let active = true;
    if (!avatarPath || !avatarPath.startsWith(`${user.id}/profile-avatar/`)) {
      setAvatarUrl(null);
      return;
    }
    void supabase.storage.from("files").createSignedUrl(avatarPath, 3600).then(({ data, error }) => {
      if (active) setAvatarUrl(error ? null : data?.signedUrl ?? null);
    });
    return () => { active = false; };
  }, [avatarPath, user.id]);

  const savePreferences = useMutation({
    mutationFn: (patch: { default_view?: ViewMode; default_sort?: SortKey }) => updateProfile(user.id, patch),
    onSuccess: () => {
      toast.success("Preferência salva.");
      void queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível salvar."),
  });

  const saveAccount = useMutation({
    mutationFn: async () => {
      const clean = username.trim().replace(/^@/, "");
      if (clean && !/^[a-zA-Z0-9_]{3,24}$/.test(clean)) {
        throw new Error("Use de 3 a 24 letras, números ou _ no nome de usuário.");
      }
      const { error } = await db.from("profiles")
        .update({ display_name: name.trim().slice(0, 80), username: clean || null })
        .eq("id", user.id);
      if (error?.code === "23505") throw new Error("Esse nome de usuário já está em uso.");
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Dados da conta atualizados.");
      void queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível salvar."),
  });

  const savePassword = useMutation({
    mutationFn: async () => {
      if (!current) throw new Error("Informe sua senha atual.");
      if (next.length < 8) throw new Error("A nova senha precisa ter pelo menos 8 caracteres.");
      const { error } = await supabase.auth.updateUser({ password: next, current_password: current });
      if (error) throw new Error("Não foi possível alterar a senha. Confira a senha atual.");
    },
    onSuccess: () => {
      toast.success("Senha alterada.");
      setCurrent("");
      setNext("");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível alterar."),
  });

  const saveAvatar = useMutation({
    mutationFn: async (file: File) => {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        throw new Error("Escolha uma imagem JPG, PNG ou WebP.");
      }
      if (file.size > 5 * 1024 * 1024) throw new Error("A foto deve ter no máximo 5 MB.");
      const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${user.id}/profile-avatar/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from("files").upload(path, file, {
        contentType: file.type,
        cacheControl: "3600",
        upsert: false,
      });
      if (uploadError) throw new Error("Não foi possível enviar a foto. Tente novamente.");
      const { error: metadataError } = await supabase.auth.updateUser({ data: { avatar_path: path } });
      if (metadataError) {
        await supabase.storage.from("files").remove([path]);
        throw new Error("A foto foi enviada, mas não foi possível salvar no perfil.");
      }
      if (avatarPath && avatarPath.startsWith(`${user.id}/profile-avatar/`)) {
        await supabase.storage.from("files").remove([avatarPath]);
      }
      return path;
    },
    onSuccess: async (path) => {
      const { data, error } = await supabase.storage.from("files").createSignedUrl(path, 3600);
      setAvatarUrl(error ? null : data.signedUrl);
      toast.success("Foto de perfil atualizada.");
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Não foi possível atualizar a foto."),
  });

  return (
    <>
      <PageHeader title="Configurações" description="Gerencie seus dados e as preferências do seu espaço." />
      <div className="flex flex-col gap-4">
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="text-lg font-semibold text-foreground">Foto de perfil</h2>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <Avatar className="size-20 border border-border">
              <AvatarImage src={avatarUrl ?? undefined} alt="Sua foto de perfil" />
              <AvatarFallback><UserRound className="size-8" /></AvatarFallback>
            </Avatar>
            <div className="flex flex-col gap-2">
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(event) => {
                  const selected = event.target.files?.[0];
                  if (selected) saveAvatar.mutate(selected);
                  event.target.value = "";
                }}
              />
              <Button type="button" variant="outline" onClick={() => fileInput.current?.click()} disabled={saveAvatar.isPending}>
                {saveAvatar.isPending ? <Loader2 className="animate-spin" /> : <Camera />}
                Editar foto
              </Button>
              <p className="text-xs text-muted-foreground">JPG, PNG ou WebP. Até 5 MB. Visível somente com acesso autorizado.</p>
            </div>
          </div>
        </section>

        <form onSubmit={(event: FormEvent) => { event.preventDefault(); saveAccount.mutate(); }} className="flex max-w-2xl flex-col gap-4 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-lg font-semibold text-foreground">Seus dados de conta</h2>
          <div className="flex flex-col gap-2">
            <Label htmlFor="account-email">E-mail</Label>
            <Input id="account-email" value={user.email ?? ""} readOnly disabled />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="account-name">Nome de exibição</Label>
            <Input id="account-name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="account-username">Nome de usuário</Label>
            <Input id="account-username" value={username} maxLength={24} placeholder="seu_usuario" onChange={(event) => setUsername(event.target.value.replace(/^@/, ""))} />
            <p className="text-xs text-muted-foreground">Use letras, números ou _. Seus amigos poderão encontrar você por @nome de usuário.</p>
          </div>
          <Button type="submit" disabled={saveAccount.isPending} className="self-start">
            {saveAccount.isPending ? <Loader2 className="animate-spin" /> : null}Salvar
          </Button>
        </form>

        <form onSubmit={(event: FormEvent) => { event.preventDefault(); savePassword.mutate(); }} className="flex max-w-2xl flex-col gap-4 rounded-2xl border border-border bg-card p-5">
          <h2 className="text-lg font-semibold text-foreground">Alterar senha</h2>
          <div className="flex flex-col gap-2">
            <Label htmlFor="current-password">Senha atual</Label>
            <Input id="current-password" type="password" value={current} maxLength={72} autoComplete="current-password" onChange={(event) => setCurrent(event.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="next-password">Nova senha</Label>
            <Input id="next-password" type="password" value={next} maxLength={72} autoComplete="new-password" onChange={(event) => setNext(event.target.value)} />
          </div>
          <Button type="submit" disabled={savePassword.isPending} className="self-start">
            {savePassword.isPending ? <Loader2 className="animate-spin" /> : null}Alterar senha
          </Button>
        </form>

        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="text-lg font-semibold text-foreground">Visualização padrão</h2>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <ViewToggle
              view={toViewMode(profile.data?.default_view) ?? "list"}
              onChange={(default_view) => savePreferences.mutate({ default_view })}
            />
            <SortControls
              sort={toSortKey(profile.data?.default_sort) ?? "name"}
              dir="asc"
              onSort={(default_sort) => savePreferences.mutate({ default_sort })}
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
