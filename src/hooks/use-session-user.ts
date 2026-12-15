import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type SessionState = "loading" | "signed-in" | "signed-out";

/** Read-only session state for public pages (landing, sign-in). Not a route guard. */
export function useSessionState(): SessionState {
  const [state, setState] = useState<SessionState>("loading");

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    try {
      void supabase.auth
        .getSession()
        .then(({ data }) => {
          if (active) setState(data.session ? "signed-in" : "signed-out");
        })
        .catch((error: unknown) => {
          console.error("Não foi possível recuperar a sessão; exibindo a página pública:", error);
          if (active) setState("signed-out");
        });

      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (active) setState(session ? "signed-in" : "signed-out");
      });
      unsubscribe = () => data.subscription.unsubscribe();
    } catch (error) {
      console.error("Autenticação indisponível; exibindo a página pública:", error);
      setState("signed-out");
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  return state;
}