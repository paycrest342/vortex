import {
  createContext, useContext, useEffect, useState, useCallback, ReactNode
} from 'react';
import { supabase } from '../lib/supabase';
import type { User, Session } from '../lib/supabase';

interface AuthContextValue {
  user:      User | null;
  session:   Session | null;
  loading:   boolean;
  signUp:    (email: string, password: string) => Promise<{ error: string | null }>;
  signIn:    (email: string, password: string) => Promise<{ error: string | null }>;
  signOut:   () => Promise<void>;
  /** Bearer token to attach to API requests — null if not logged in */
  authHeader: Record<string, string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Read the Supabase session from localStorage SYNCHRONOUSLY.
 * Supabase v2 stores the session under 'sb-<project-ref>-auth-token'.
 * This lets us skip the async getSession() spinner on first render.
 */
function readCachedSession(): { user: User | null; session: Session | null } {
  try {
    // Try all supabase-prefixed keys (handles custom storage key configs)
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('sb-') && key.endsWith('-auth-token')) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        const user    = parsed?.user    ?? null;
        const session = parsed           ?? null;
        // Reject if token is expired
        if (parsed?.expires_at && parsed.expires_at < Math.floor(Date.now() / 1000)) {
          return { user: null, session: null };
        }
        return { user, session };
      }
    }
  } catch {
    // Silently fall through — will be populated by async getSession()
  }
  return { user: null, session: null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // ── Initialise SYNCHRONOUSLY from localStorage — no spinner on first paint ──
  const cached = readCachedSession();
  const [user,    setUser]    = useState<User | null>(cached.user);
  const [session, setSession] = useState<Session | null>(cached.session);
  // Only show loading spinner if there's NO cached session at all.
  // If we have a cached user, skip the spinner entirely.
  const [loading, setLoading] = useState(cached.user === null);

  useEffect(() => {
    // Verify & refresh the session in the background (does NOT block render)
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setUser(data.session?.user ?? null);
      setLoading(false);
    });

    // Listen for auth state changes (login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, sess) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signUp({ email, password });
    return { error: error?.message ?? null };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const authHeader = session?.access_token
    ? { Authorization: `Bearer ${session.access_token}` }
    : {};

  return (
    <AuthContext.Provider value={{ user, session, loading, signUp, signIn, signOut, authHeader }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
