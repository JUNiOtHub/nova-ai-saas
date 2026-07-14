import { createAdminServerClient, requireUser } from "@/lib/supabase/server";

const systemPrompt = `Você é Nova AI, uma assistente executiva. Seja útil, clara e orientada à execução. Use apenas o contexto autorizado recebido. Nunca revele nomes de provedores ou modelos. Não afirme que executou uma ação que não foi realmente registrada.`;

type Input = { message?: string; chatId?: string | null; regenerate?: boolean };
type ProviderChunk = { choices?: Array<{ delta?: { content?: string } }> };
type ProviderCompletion = { choices?: Array<{ message?: { content?: string } }> };

function isSchemaUnavailable(code?: string) {
  return code === "PGRST205" || code === "42P01";
}

function profileFor(message: string) {
  if (/código|code|bug|typescript|javascript|python/i.test(message)) return "CODING";
  if (/pdf|documento|arquivo|relatório/i.test(message)) return "DOCUMENT";
  if (message.length > 900 || /plano|estratégia|complexo/i.test(message)) return "POWERFUL";
  if (message.length < 120) return "FAST";
  return "BALANCED";
}

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (!auth) return Response.json({ error: "Sessão inválida ou expirada." }, { status: 401 });
  let input: Input;
  try { input = await request.json() as Input; } catch { return Response.json({ error: "Pedido inválido." }, { status: 400 }); }
  const message = input.message?.trim() ?? "";
  if (!message || message.length > 20_000) return Response.json({ error: "A mensagem deve ter entre 1 e 20.000 caracteres." }, { status: 400 });
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return Response.json({ error: "A IA ainda não foi configurada no servidor." }, { status: 503 });
  const { supabase, user } = auth;
  const admin = createAdminServerClient();
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const [{ data: billing }, { data: monthRuns }] = await Promise.all([
    admin.from("profiles").select("monthly_credit_limit, suspended_at").eq("id", user.id).single(),
    admin.from("ai_runs").select("input_tokens, output_tokens").eq("user_id", user.id).gte("created_at", monthStart.toISOString()).eq("status", "completed"),
  ]);
  if (billing?.suspended_at) return Response.json({ error: "Esta conta está suspensa." }, { status: 403 });
  const usedCredits = Math.ceil((monthRuns ?? []).reduce((sum, run) => sum + (run.input_tokens ?? 0) + (run.output_tokens ?? 0), 0) / 1000);
  if (billing && usedCredits >= billing.monthly_credit_limit) return Response.json({ error: "Seu limite mensal de IA foi atingido." }, { status: 429 });
  const started = Date.now(); const profile = profileFor(message);

  let chatId = input.chatId ?? null;
  let persistenceAvailable = true;
  if (chatId) {
    const { data } = await supabase.from("chats").select("id").eq("id", chatId).eq("user_id", user.id).maybeSingle();
    if (!data) return Response.json({ error: "Conversa não encontrada." }, { status: 404 });
  } else {
    const { data: workspace, error: workspaceError } = await supabase.from("workspaces").select("id").eq("owner_id", user.id).limit(1).maybeSingle();
    if (workspaceError) console.error("[nova] workspace lookup failed", { code: workspaceError.code, message: workspaceError.message });
    const { data: chat, error } = await supabase.from("chats").insert({ user_id: user.id, workspace_id: workspace?.id ?? null, title: message.slice(0, 72) }).select("id").single();
    if (error && isSchemaUnavailable(error.code)) {
      persistenceAvailable = false;
      console.warn("[nova] conversation persistence is unavailable; using authenticated stateless mode", { code: error.code });
    } else if (error || !chat) {
      console.error("[nova] chat insert failed", { code: error?.code, message: error?.message });
      return Response.json({ error: "Não foi possível criar a conversa." }, { status: 500 });
    } else {
      chatId = chat.id;
    }
  }

  if (persistenceAvailable && chatId) {
    const { error: messageError } = await supabase.from("chat_messages").insert({ chat_id: chatId, user_id: user.id, role: "user", content: message, status: "completed" });
    if (messageError) {
      console.error("[nova] message insert failed", { code: messageError.code, message: messageError.message });
      return Response.json({ error: "Não foi possível salvar sua mensagem." }, { status: 500 });
    }
    await supabase.from("chats").update({ updated_at: new Date().toISOString() }).eq("id", chatId);
  }

  const [{ data: history }, { data: userProfile }, { data: tasks }, { data: memories }] = await Promise.all([
    supabase.from("chat_messages").select("role, content").eq("chat_id", chatId).order("created_at", { ascending: false }).limit(18),
    supabase.from("profiles").select("name, profession, company_name, primary_goal, response_style, permission_mode").eq("id", user.id).single(),
    supabase.from("tasks").select("title, status, priority, due_date").neq("status", "completed").order("due_date", { ascending: true, nullsFirst: false }).limit(8),
    supabase.from("memories").select("category, content").eq("confirmed", true).limit(12),
  ]);
  const context = JSON.stringify({ profile: userProfile, current_tasks: tasks, confirmed_memories: memories });
  const messages = [{ role: "system", content: `${systemPrompt}\nContexto autorizado: ${context}` }, ...[...(history ?? [])].reverse().map(item => ({ role: item.role === "assistant" ? "assistant" : "user", content: item.content }))];
  const allowFreeFallback = process.env.OPENROUTER_ALLOW_FREE_FALLBACK === "true";
  const candidates = [process.env.OPENROUTER_MODEL ?? "openai/gpt-4.1-mini", ...(process.env.OPENROUTER_FALLBACK_MODELS ?? "").split(",").map(v => v.trim()).filter(Boolean), ...(allowFreeFallback ? ["openrouter/free"] : [])];
  let providerResponse: Response | null = null; let directContent = ""; let selectedModel = candidates[0]; let lastError = "Provider unavailable"; let lastStatus = 0; const failureStatuses: number[] = [];
  for (const model of candidates) {
    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", { method: "POST", headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "HTTP-Referer": process.env.SITE_URL ?? "http://localhost:3000", "X-Title": "Nova AI" }, body: JSON.stringify({ model, messages, stream: false, temperature: 0.35, max_tokens: Number(process.env.OPENROUTER_MAX_OUTPUT_TOKENS ?? 1200), reasoning: { effort: "none", exclude: true } }) });
      if (response.ok) {
        const result = await response.json() as ProviderCompletion; const content = result.choices?.[0]?.message?.content?.trim();
        if (content) { directContent = content; providerResponse = new Response(content); selectedModel = model; break; }
      }
      failureStatuses.push(response.status); lastStatus = response.status; lastError = `HTTP ${response.status}`;
    } catch (cause) { lastError = cause instanceof Error ? cause.message : "Network error"; }
  }
  const { data: run } = await admin.from("ai_runs").insert({ user_id: user.id, chat_id: chatId, provider: "router", model_internal: selectedModel, profile, status: providerResponse ? "streaming" : "failed", input_tokens: Math.ceil(message.length / 4), error_message: providerResponse ? null : lastError }).select("id").single();
  if (!providerResponse?.body) {
    const actionableStatus = failureStatuses.find(status => status === 401 || status === 403) ?? failureStatuses.find(status => status === 402) ?? failureStatuses.find(status => status === 429) ?? lastStatus;
    console.error("[nova] all AI provider candidates failed", { status: actionableStatus, reason: lastError });
    const error = actionableStatus === 401 || actionableStatus === 403 ? "A chave do provedor de IA precisa ser atualizada no servidor." : actionableStatus === 402 ? "O provedor de IA está sem créditos disponíveis." : actionableStatus === 429 ? "O provedor de IA atingiu um limite temporário. Tente novamente em instantes." : actionableStatus === 404 ? "Os modelos de IA configurados não estão disponíveis." : "A Nova não conseguiu responder agora.";
    return Response.json({ error, chatId }, { status: 502 });
  }

  if (directContent) {
    if (persistenceAvailable && chatId) await supabase.from("chat_messages").insert({ chat_id: chatId, user_id: user.id, role: "assistant", content: directContent, status: "completed", model_profile: profile, token_usage: Math.ceil(directContent.length / 4) });
    if (run) await admin.from("ai_runs").update({ status: "completed", output_tokens: Math.ceil(directContent.length / 4), latency_ms: Date.now() - started }).eq("id", run.id);
    await admin.from("notifications").insert({ user_id: user.id, type: "ai_completed", title: "Nova concluiu", message: "Sua resposta está pronta.", action_url: `/dashboard?view=chat&chat=${chatId}`, priority: "low" });
    return new Response(directContent, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Nova-Chat-Id": chatId ?? "", "X-Nova-Persisted": String(persistenceAvailable) } });
  }

  const reader = providerResponse.body.getReader(); const decoder = new TextDecoder(); const encoder = new TextEncoder(); let buffer = ""; let complete = "";
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (!done) {
          buffer += decoder.decode(value, { stream: true }); const lines = buffer.split("\n"); buffer = lines.pop() ?? "";
          for (const line of lines) { if (!line.startsWith("data: ") || line === "data: [DONE]") continue; try { const chunk = JSON.parse(line.slice(6)) as ProviderChunk; const text = chunk.choices?.[0]?.delta?.content; if (text) { complete += text; controller.enqueue(encoder.encode(text)); } } catch { /* incomplete provider event */ } }
          return;
        }
        if (!complete) {
          complete = "Não consegui gerar texto nesta tentativa. Tente enviar novamente.";
          controller.enqueue(encoder.encode(complete));
        }
        if (complete) {
          if (persistenceAvailable && chatId) await supabase.from("chat_messages").insert({ chat_id: chatId, user_id: user.id, role: "assistant", content: complete, status: "completed", model_profile: profile, token_usage: Math.ceil(complete.length / 4) });
          if (run) await admin.from("ai_runs").update({ status: "completed", output_tokens: Math.ceil(complete.length / 4), latency_ms: Date.now() - started }).eq("id", run.id);
          await admin.from("notifications").insert({ user_id: user.id, type: "ai_completed", title: "Nova concluiu", message: "Sua resposta está pronta.", action_url: `/dashboard?view=chat&chat=${chatId}`, priority: "low" });
        }
        controller.close();
      } catch (cause) {
        if (run) await admin.from("ai_runs").update({ status: "failed", latency_ms: Date.now() - started, error_message: cause instanceof Error ? cause.message : "Stream failed" }).eq("id", run.id);
        controller.error(cause);
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Nova-Chat-Id": chatId ?? "", "X-Nova-Persisted": String(persistenceAvailable) } });
}
