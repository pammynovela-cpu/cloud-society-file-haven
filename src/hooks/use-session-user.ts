import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type SessionState = "loading" | "signed-in" | "signed-out";

/** Read-only session state for public pages (landing, sign-in). Not a route guard. */
export function useSessionState(): SessionState {
  const [state, setState] = useState<SessionState>("loading");

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setState(data.session ? "signed-in" : "signed-out");
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setState(session ? "signed-in" : "signed-out");
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return state;
}
