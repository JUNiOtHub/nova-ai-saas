"use client";
/* eslint-disable react-hooks/set-state-in-effect, @next/next/no-html-link-for-pages */

import { FormEvent, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type Mode = "login" | "signup" | "reset" | "update";

export default function AuthPage() {
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("mode") as Mode | null;
    if (requested && ["login", "signup", "reset", "update"].includes(requested)) setMode(requested);
    const reason = params.get("error");
    if (reason) {
      const messages: Record<string, string> = {
        missing_auth_code: "O link de autenticação está incompleto.",
        pkce_verifier_missing: "Este link foi iniciado em outro navegador. Tente entrar com sua senha ou solicite um novo link.",
        auth_callback_failed: "Não foi possível validar a autenticação. Solicite um novo acesso.",
        invalid_confirmation_link: "O link de confirmação está incompleto ou inválido.",
        confirmation_failed: "O link expirou ou já foi utilizado. Solicite um novo acesso.",
      };
      setError(messages[reason] ?? "Não foi possível validar seu acesso.");
    }
    try {
      getSupabaseBrowserClient().auth.getUser().then(({ data }) => {
        if (data.user && requested !== "update") window.location.replace("/dashboard");
      });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Configuração indisponível."); }
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const supabase = getSupabaseBrowserClient();
      if (mode === "signup") {
        const { error: authError } = await supabase.auth.signUp({
          email, password, options: { data: { name }, emailRedirectTo: `${window.location.origin}/auth/callback` },
        });
        if (authError) throw authError;
        setMessage("Conta criada. Confira seu e-mail para confirmar o acesso.");
      } else if (mode === "reset") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/auth?mode=update")}` });
        if (authError) throw authError;
        setMessage("Enviamos o link seguro para redefinir sua senha.");
      } else if (mode === "update") {
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        window.location.replace("/dashboard");
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        window.location.replace("/dashboard");
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível concluir."); }
    finally { setBusy(false); }
  }

  async function google() {
    setBusy(true); setError("");
    try {
      const { error: authError } = await getSupabaseBrowserClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/auth/callback` } });
      if (authError) throw authError;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Google indisponível."); setBusy(false); }
  }

  const title = mode === "signup" ? "Crie sua conta" : mode === "reset" ? "Recupere seu acesso" : mode === "update" ? "Defina uma nova senha" : "Entre na Nova";
  return <main className="auth-page"><section className="auth-card"><a className="logo" href="/"><span>N</span>nova</a><p className="eyebrow">ACESSO SEGURO</p><h1>{title}</h1><p className="muted">Seus dados ficam separados por usuário e protegidos no banco.</p>
    <form onSubmit={submit}>{mode === "signup" && <label>Nome<input required value={name} onChange={e => setName(e.target.value)} autoComplete="name" /></label>}{mode !== "update" && <label>E-mail<input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></label>}{mode !== "reset" && <label>Senha<input required minLength={8} type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} /></label>}<button className="primary" disabled={busy}>{busy ? "Processando..." : mode === "signup" ? "Criar conta" : mode === "reset" ? "Enviar link" : mode === "update" ? "Salvar senha" : "Entrar"}</button></form>
    {mode === "login" && <button className="google" disabled={busy} onClick={google}>Continuar com Google</button>}
    {error && <p className="form-error" role="alert">{error}</p>}{message && <p className="form-success">{message}</p>}
    <div className="auth-links">{mode !== "login" && <button onClick={() => setMode("login")}>Já tenho conta</button>}{mode === "login" && <><button onClick={() => setMode("signup")}>Criar conta</button><button onClick={() => setMode("reset")}>Esqueci a senha</button></>}</div>
  </section></main>;
}
