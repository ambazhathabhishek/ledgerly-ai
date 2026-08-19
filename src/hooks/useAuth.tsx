import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { AUTH_ENABLED } from "@/lib/demo";

type AuthValue = { user: User | null; session: Session | null; loading: boolean };

const AuthContext = createContext<AuthValue>({ user: null, session: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const demoSignInStarted = useRef(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession || AUTH_ENABLED) setLoading(false);
    });
    supabase.auth.getSession().then(async ({ data: { session: current } }) => {
      if (!current && !AUTH_ENABLED) {
        // Demo mode: silently create an anonymous session instead of prompting login.
        if (!demoSignInStarted.current) {
          demoSignInStarted.current = true;
          const { data: anon } = await supabase.auth.signInAnonymously();
          setSession(anon.session ?? null);
        }
        setLoading(false);
        return;
      }
      setSession(current);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{ user: session?.user ?? null, session, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
