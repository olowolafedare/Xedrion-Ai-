import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import type { Session, User } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, supabaseConfigured } from './supabase';

WebBrowser.maybeCompleteAuthSession();

type AuthState = {
  user: User | null;
  session: Session | null;
  ready: boolean;
  configured: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithXedruoId: (xedruoId: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

function parseParams(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const parts = [url.split('#')[1] || '', (url.split('?')[1] || '').split('#')[0]];
  for (const part of parts) {
    for (const pair of part.split('&')) {
      if (!pair) continue;
      const [k, v = ''] = pair.split('=');
      out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
    }
  }
  return out;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!supabaseConfigured) {
      setReady(true);
      return;
    }

    // Subscribe before reading the persisted session so a refresh/sign-in event
    // cannot be missed during app startup.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setReady(true);
    });

    supabase.auth.getSession()
      .then(({ data }) => setSession(data.session))
      .catch((error) => {
        console.warn('Could not restore Xedrion session:', error);
        setSession(null);
      })
      .finally(() => setReady(true));

    return () => sub.subscription.unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!supabaseConfigured) throw new Error('Sign-in is not configured yet.');
    const redirectTo = Linking.createURL('auth/callback');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
    });
    if (error || !data?.url) throw new Error(error?.message || 'Could not start Google sign-in.');
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success') return;
    const params = parseParams(result.url);
    if (params.error_description || params.error) {
      throw new Error(params.error_description || params.error);
    }
    if (params.code) {
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(params.code);
      if (exchangeError) throw new Error(exchangeError.message);
    } else if (params.access_token && params.refresh_token) {
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: params.access_token,
        refresh_token: params.refresh_token,
      });
      if (sessionError) throw new Error(sessionError.message);
    } else {
      throw new Error('Sign-in did not complete. Please try again.');
    }
  }, []);

  const signInWithXedruoId = useCallback(async (xedruoId: string, password: string) => {
    if (!supabaseConfigured) throw new Error('Sign-in is not configured yet.');
    const { data, error } = await supabase.functions.invoke('xedruo-id-login', {
      body: { xedruo_id: xedruoId.trim().toUpperCase(), password },
    });
    if (error) throw new Error(error.message || 'Xedruo ID sign-in failed.');
    if (!data?.access_token || !data?.refresh_token) {
      throw new Error(data?.error || 'Xedruo ID sign-in failed.');
    }
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
    });
    if (sessionError) throw new Error(sessionError.message);
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
  }, []);

  const value = useMemo<AuthState>(() => ({
    user: session?.user ?? null,
    session,
    ready,
    configured: supabaseConfigured,
    signInWithGoogle,
    signInWithXedruoId,
    signOut,
  }), [session, ready, signInWithGoogle, signInWithXedruoId, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
