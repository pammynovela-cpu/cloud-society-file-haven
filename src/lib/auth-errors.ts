// Turns a sign-in failure into a message that states the real reason, without echoing
// provider internals, e-mails or tokens.
type AuthFailure = { code?: string | undefined; status?: number | undefined; message?: string | undefined; name?: string | undefined };

export type AuthAction = "entrar" | "criar" | "recuperar" | "google";

const FALLBACK: Record<AuthAction, string> = {
  entrar: "Não foi possível entrar agora. Tente novamente em instantes.",
  criar: "Não foi possível criar a conta. Verifique os dados e tente novamente.",
  recuperar: "Não foi possível enviar o link. Tente novamente em instantes.",
  google: "Não foi possível entrar com o Google. Tente novamente.",
};

export function describeAuthError(error: unknown, action: AuthAction): string {
  const failure = (error ?? {}) as AuthFailure;
  const code = failure.code ?? "";
  const message = (failure.message ?? "").toLowerCase();

  if (message.includes("missing supabase environment")) {
    return "O serviço de login está indisponível nesta versão do site. Não é um problema com a sua senha: tente novamente mais tarde.";
  }
  if (failure.name === "AuthRetryableFetchError" || message.includes("failed to fetch") || message.includes("networkerror")) {
    return "Não foi possível conectar ao serviço de login. Verifique sua internet e tente novamente.";
  }
  if (code === "email_not_confirmed" || message.includes("not confirmed")) {
    return "Confirme seu e-mail antes de entrar. Abra o link que enviamos para a sua caixa de entrada.";
  }
  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "E-mail ou senha incorretos. Se você criou a conta com o Google, use o botão “Continuar com o Google”.";
  }
  if (failure.status === 429 || code.includes("rate_limit")) {
    return "Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.";
  }
  if (code === "user_banned") return "Esta conta está bloqueada.";
  if (code === "email_provider_disabled" || code === "provider_disabled") {
    return "Este tipo de login está desativado no momento.";
  }
  if (code === "signup_disabled") return "A criação de novas contas está desativada no momento.";
  if (code === "user_already_exists" || code === "email_exists") {
    return "Já existe uma conta com esse e-mail. Tente entrar ou recuperar a senha.";
  }
  if (code === "weak_password") return "Essa senha é fraca ou já apareceu em vazamentos. Escolha outra.";
  if (action === "google" && message.includes("popup")) {
    return "O navegador bloqueou a janela do Google. Permita pop-ups e tente novamente.";
  }
  return FALLBACK[action];
}
