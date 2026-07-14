"use client";
/* eslint-disable @next/next/no-html-link-for-pages */

import { FormEvent, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

const steps = ["Identidade", "Rotina", "Objetivo", "Preferências"];

export default function Onboarding() {
  const [step, setStep] = useState(0); const [userId, setUserId] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [form, setForm] = useState({ name: "", profession: "", company_name: "", preferred_language: "pt-BR", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Bahia", working_hours: "09:00–18:00", primary_goal: "", response_style: "direto" });
  useEffect(() => { getSupabaseBrowserClient().auth.getUser().then(({ data }) => { if (!data.user) window.location.replace("/auth"); else setUserId(data.user.id); }); }, []);
  function field(name: keyof typeof form) { return { value: form[name], onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [name]: event.target.value }) }; }
  async function finish(event: FormEvent) { event.preventDefault(); if (step < 3) { setStep(step + 1); return; } setBusy(true); setError(""); const { error: saveError } = await getSupabaseBrowserClient().from("profiles").update({ ...form, onboarding_completed: true }).eq("id", userId); if (saveError) { setError(saveError.message); setBusy(false); } else window.location.replace("/dashboard"); }
  return <main className="auth-page"><section className="auth-card onboarding-card"><a className="logo" href="/"><span>N</span>nova</a><p className="eyebrow">ETAPA {step + 1} DE 4</p><div className="progress"><i style={{ width: `${(step + 1) * 25}%` }} /></div><h1>{steps[step]}</h1><form onSubmit={finish}>
    {step === 0 && <><label>Como devemos chamar você?<input required {...field("name")} /></label><label>Profissão<input required {...field("profession")} /></label><label>Empresa<input {...field("company_name")} /></label></>}
    {step === 1 && <><label>Idioma<select {...field("preferred_language")}><option value="pt-BR">Português</option><option value="en">English</option><option value="es">Español</option></select></label><label>Fuso horário<input required {...field("timezone")} /></label><label>Horário de trabalho<input required {...field("working_hours")} /></label></>}
    {step === 2 && <label>Qual é seu objetivo principal?<textarea required rows={5} {...field("primary_goal")} /></label>}
    {step === 3 && <label>Como prefere as respostas?<select {...field("response_style")}><option value="direto">Diretas e objetivas</option><option value="detalhado">Detalhadas</option><option value="executivo">Resumo executivo</option></select></label>}
    {error && <p className="form-error">{error}</p>}<div className="form-actions">{step > 0 && <button type="button" onClick={() => setStep(step - 1)}>Voltar</button>}<button className="primary" disabled={busy}>{step === 3 ? "Concluir" : "Continuar"}</button></div>
  </form></section></main>;
}
