import { authRedirectUrl, supabase, supabaseConfigured } from "./supabase";
import { mergeLocalWithCloud } from "./sync";
import type { Session } from "@supabase/supabase-js";

export type AuthState = {
  session: Session | null;
  email: string | null;
};

let authListeners: Array<(state: AuthState) => void> = [];

export function onAuthChange(fn: (state: AuthState) => void): () => void {
  authListeners.push(fn);
  return () => {
    authListeners = authListeners.filter((x) => x !== fn);
  };
}

function notify(session: Session | null) {
  const state = { session, email: session?.user.email ?? null };
  authListeners.forEach((fn) => fn(state));
}

export async function initAuth(): Promise<AuthState> {
  if (!supabase || !supabaseConfigured) {
    notify(null);
    return { session: null, email: null };
  }

  const { data } = await supabase.auth.getSession();
  if (data.session?.user) {
    await mergeLocalWithCloud(data.session.user.id);
  }
  notify(data.session);

  supabase.auth.onAuthStateChange(async (event, session) => {
    if (session?.user && (event === "SIGNED_IN" || event === "TOKEN_REFRESHED")) {
      await mergeLocalWithCloud(session.user.id);
    }
    notify(session);
    if (event === "SIGNED_IN" || event === "SIGNED_OUT") {
      window.dispatchEvent(new CustomEvent("dl-auth-changed"));
    }
  });

  return { session: data.session, email: data.session?.user.email ?? null };
}

export async function signInWithEmail(email: string): Promise<{ ok: boolean; message: string }> {
  if (!supabase) return { ok: false, message: "Cloud sync is not configured." };
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: authRedirectUrl() },
  });
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Check your email for the sign-in link." };
}

export async function signInWithGitHub(): Promise<{ ok: boolean; message: string }> {
  if (!supabase) return { ok: false, message: "Cloud sync is not configured." };
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: { redirectTo: authRedirectUrl() },
  });
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Redirecting to GitHub…" };
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}