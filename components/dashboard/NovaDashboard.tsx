"use client";
/* eslint-disable react-hooks/set-state-in-effect, @next/next/no-html-link-for-pages */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import {
  DragEvent as ReactDragEvent,
  FormEvent,
  MouseEvent as ReactMouseEvent,
  useEffect,
  useMemo,
  useState,
} from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type View =
  | "overview"
  | "chat"
  | "tasks"
  | "documents"
  | "billing"
  | "notifications"
  | "settings"
  | "admin";
type Theme = "light" | "dark" | "system";
type Accent = "emerald" | "violet" | "ocean" | "sunset" | "rose";
type Density = "comfortable" | "compact";
type Appearance = { theme: Theme; accent: Accent; density: Density };
type Profile = {
  id: string;
  name: string | null;
  profession: string | null;
  company_name: string | null;
  preferred_language: string;
  timezone: string;
  working_hours: string | null;
  primary_goal: string | null;
  response_style: string | null;
  permission_mode: "assistant" | "copilot" | "agent";
  onboarding_completed: boolean;
  is_admin: boolean;
  plan: string;
  monthly_credit_limit: number;
  theme?: Theme;
  accent_color?: Accent;
  ui_density?: Density;
  dashboard_card_order?: CardKey[];
  sound_enabled?: boolean;
  reduced_motion?: boolean;
  focus_mode?: boolean;
};
type Task = {
  id: string;
  title: string;
  description: string | null;
  status: "pending" | "in_progress" | "completed" | "cancelled";
  priority: "low" | "medium" | "high" | "urgent";
  due_date: string | null;
  completed_at: string | null;
  parent_task_id: string | null;
};
type Chat = {
  id: string;
  title: string;
  updated_at: string;
  archived_at: string | null;
};
type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
};
type Document = {
  id: string;
  original_name: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  processing_status:
    "uploading" | "uploaded" | "processing" | "ready" | "failed";
  created_at: string;
  error_message: string | null;
};
type Notification = {
  id: string;
  title: string;
  message: string;
  read_at: string | null;
  created_at: string;
  action_url: string | null;
};
type CalendarEvent = {
  id: string;
  title: string;
  start_at: string;
  end_at: string;
  status: string;
};
type Plan = {
  id: string;
  code: "free" | "professional" | "business";
  name: string;
  description: string;
  currency: string;
  monthly_price_cents: number;
  yearly_price_cents: number;
  monthly_ai_credits: number;
  storage_mb: number;
  seats: number;
  features: string[];
  sort_order: number;
};
type Subscription = {
  id: string;
  provider: "internal" | "stripe" | "paypal";
  status:
    | "pending"
    | "trialing"
    | "active"
    | "past_due"
    | "suspended"
    | "cancelled"
    | "expired"
    | "incomplete";
  billing_interval: "monthly" | "yearly";
  amount_cents: number;
  currency: string;
  current_period_ends_at: string | null;
  trial_ends_at: string | null;
  cancel_at_period_end: boolean;
  updated_at: string;
  plan: Plan;
};
type PaymentTransaction = {
  id: string;
  provider: "stripe" | "paypal";
  status: string;
  amount_cents: number;
  currency: string;
  description: string | null;
  invoice_url: string | null;
  receipt_url: string | null;
  paid_at: string | null;
  created_at: string;
};
type UsageRecord = {
  metric: "ai_credits" | "storage_bytes" | "seats";
  quantity: number;
  period_ends_at: string;
};
type Favorite = {
  id: string;
  entity_type: "chat" | "task" | "document";
  entity_id: string;
};
type Integration = {
  id: string;
  provider: "google" | "gmail" | "google_calendar" | "google_drive";
  status: "not_connected" | "connecting" | "connected" | "error";
  account_email: string | null;
  scopes: string[];
  connected_at: string | null;
  last_error: string | null;
};
type CardKey = "tasks" | "chats" | "documents";
type ContextTarget =
  | { type: "chat"; item: Chat }
  | { type: "task"; item: Task }
  | { type: "document"; item: Document };
type ContextState = { x: number; y: number; target: ContextTarget } | null;

const views: Array<[View, string]> = [
  ["overview", "Visão geral"],
  ["chat", "Conversas"],
  ["tasks", "Tarefas"],
  ["documents", "Documentos"],
  ["billing", "Plano e cobrança"],
  ["notifications", "Notificações"],
  ["settings", "Configurações"],
];
const defaultAppearance: Appearance = {
  theme: "system",
  accent: "emerald",
  density: "comfortable",
};

function NavIcon({ name }: { name: View }) {
  const paths: Record<View, React.ReactNode> = {
    overview: (
      <>
        <path d="M3 11.5 12 4l9 7.5" />
        <path d="M5.5 10.5V20h13v-9.5M9 20v-6h6v6" />
      </>
    ),
    chat: (
      <>
        <path d="M4 5.5h16v11H9l-5 4v-15Z" />
        <path d="M8 10h8M8 13h5" />
      </>
    ),
    tasks: (
      <>
        <path d="M9 6h11M9 12h11M9 18h11" />
        <path d="m3.5 6 1.3 1.3L7 4.8m-3.5 7.2 1.3 1.3L7 10.8m-3.5 7.2 1.3 1.3L7 16.8" />
      </>
    ),
    documents: (
      <>
        <path d="M6 3h8l4 4v14H6z" />
        <path d="M14 3v5h5M9 13h6M9 17h6" />
      </>
    ),
    billing: (
      <>
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 10h18M7 15h4" />
      </>
    ),
    notifications: (
      <>
        <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 8h18c0-1-3-1-3-8Z" />
        <path d="M10 21h4" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9A1.7 1.7 0 0 0 21 10h.2v4H21a1.7 1.7 0 0 0-1.6 1Z" />
      </>
    ),
    admin: (
      <>
        <path d="M4 21v-7h6v7M14 21V9h6v12M4 10V5h6v5" />
      </>
    ),
  };
  return (
    <svg
      className="nav-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

export default function NovaDashboard() {
  const queryClient = useQueryClient();
  const [supabase] = useState(() => {
    try {
      return getSupabaseBrowserClient();
    } catch {
      return null;
    }
  });
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [view, setView] = useState<View>("overview");
  const [activeChat, setActiveChat] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [streaming, setStreaming] = useState("");
  const [sending, setSending] = useState(false);
  const [ephemeralMessages, setEphemeralMessages] = useState<Message[]>([]);
  const [appearance, setAppearance] = useState<Appearance>(defaultAppearance);
  const [systemDark, setSystemDark] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandSeed, setCommandSeed] = useState("");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [cardOrder, setCardOrder] = useState<CardKey[]>([
    "tasks",
    "chats",
    "documents",
  ]);
  const [dragActive, setDragActive] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextState>(null);
  const [workspaceMenu, setWorkspaceMenu] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [selectionDock, setSelectionDock] = useState<{
    text: string;
    x: number;
    y: number;
  } | null>(null);
  const [floatingAnswer, setFloatingAnswer] = useState("");
  const [toast, setToast] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);

  function playTone(kind: "success" | "error" | "complete") {
    if (!soundEnabled) return;
    try {
      const AudioContextCtor = window.AudioContext;
      const audio = new AudioContextCtor();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.frequency.value =
        kind === "error" ? 190 : kind === "complete" ? 620 : 460;
      gain.gain.setValueAtTime(0.045, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.16);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start();
      oscillator.stop(audio.currentTime + 0.17);
      oscillator.onended = () => void audio.close();
    } catch {
      /* sound is optional */
    }
  }
  function notify(kind: "success" | "error", text: string) {
    setToast({ kind, text });
    playTone(kind);
    window.setTimeout(() => setToast(null), 3500);
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("view") as View | null;
    if (
      requested &&
      [...views.map((item) => item[0]), "admin"].includes(requested)
    )
      setView(requested);
    if (params.get("chat")) setActiveChat(params.get("chat"));
    if (!supabase) {
      setChecking(false);
      return;
    }
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) window.location.replace("/auth");
      else {
        setUser(data.user);
        setChecking(false);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!session) window.location.replace("/auth");
        else setUser(session.user);
      },
    );
    return () => listener.subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      const modifier = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (modifier && key === "k") {
        event.preventDefault();
        setCommandSeed("");
        setCommandOpen((value) => !value);
      } else if (modifier && key === "n") {
        event.preventDefault();
        setView("chat");
        setActiveChat(null);
        setEphemeralMessages([]);
      } else if (modifier && event.shiftKey && key === "t") {
        event.preventDefault();
        setView("tasks");
        window.setTimeout(
          () =>
            (
              document.querySelector(
                '[data-quick-create="task"]',
              ) as HTMLInputElement | null
            )?.focus(),
          80,
        );
      } else if (modifier && event.shiftKey && key === "d") {
        event.preventDefault();
        setView("documents");
      } else if (modifier && event.shiftKey && key === "f") {
        event.preventDefault();
        setCommandSeed("");
        setCommandOpen(true);
      } else if (modifier && key === "/") {
        event.preventDefault();
        setShortcutsOpen(true);
      } else if (event.key === "Escape") {
        setCommandOpen(false);
        setShortcutsOpen(false);
        setAssistantOpen(false);
        setContextMenu(null);
        setWorkspaceMenu(null);
        setSelectionDock(null);
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    const updateSelection = () => {
      const selection = window.getSelection();
      const text = selection?.toString().trim() ?? "";
      if (
        !selection ||
        !text ||
        text.length < 2 ||
        selection.rangeCount === 0
      ) {
        setSelectionDock(null);
        return;
      }
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      setSelectionDock({
        text: text.slice(0, 4000),
        x: Math.min(
          window.innerWidth - 170,
          Math.max(12, rect.left + rect.width / 2),
        ),
        y: Math.max(70, rect.top - 12),
      });
    };
    document.addEventListener("selectionchange", updateSelection);
    return () =>
      document.removeEventListener("selectionchange", updateSelection);
  }, []);

  const userId = user?.id;
  const profile = useQuery({
    queryKey: ["profile", userId],
    enabled: !!userId && !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("profiles")
        .select("*")
        .eq("id", userId!)
        .single();
      if (error) throw error;
      if (!data.onboarding_completed) window.location.replace("/onboarding");
      return data as Profile;
    },
  });

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setSystemDark(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (!userId) return;
    let saved: Appearance | null = null;
    try {
      saved = JSON.parse(
        localStorage.getItem(`nova:appearance:${userId}`) ?? "null",
      ) as Appearance | null;
    } catch {
      /* keep safe defaults */
    }
    setAppearance(
      saved ?? {
        theme: profile.data?.theme ?? "system",
        accent: profile.data?.accent_color ?? "emerald",
        density: profile.data?.ui_density ?? "comfortable",
      },
    );
  }, [profile.data, userId]);
  useEffect(() => {
    if (!profile.data) return;
    setFocusMode(Boolean(profile.data.focus_mode));
    setSoundEnabled(Boolean(profile.data.sound_enabled));
    setReducedMotion(Boolean(profile.data.reduced_motion));
    if (profile.data.dashboard_card_order?.length === 3)
      setCardOrder(profile.data.dashboard_card_order);
  }, [profile.data]);
  useEffect(() => {
    document.documentElement.lang = profile.data?.preferred_language ?? "pt-BR";
  }, [profile.data?.preferred_language]);
  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get(
      "integration",
    );
    if (!result) return;
    if (result === "connected")
      notify("success", "Serviço Google conectado com segurança.");
    else if (result === "cancelled")
      notify("error", "A conexão com o Google foi cancelada.");
    else
      notify(
        "error",
        "A conexão não foi concluída. Verifique a configuração do Google.",
      );
    const url = new URL(window.location.href);
    url.searchParams.delete("integration");
    window.history.replaceState({}, "", url);
    // The callback result is consumed only once after OAuth returns.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tasks = useQuery({
    queryKey: ["tasks", userId],
    enabled: !!userId && !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("tasks")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Task[];
    },
  });
  const chats = useQuery({
    queryKey: ["chats", userId],
    enabled: !!userId && !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("chats")
        .select("id,title,updated_at,archived_at")
        .is("archived_at", null)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data as Chat[];
    },
  });
  const messages = useQuery({
    queryKey: ["messages", activeChat],
    enabled: !!activeChat && !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("chat_messages")
        .select("id,role,content,created_at")
        .eq("chat_id", activeChat!)
        .in("role", ["user", "assistant"])
        .order("created_at");
      if (error) throw error;
      return data as Message[];
    },
  });
  const documents = useQuery({
    queryKey: ["documents", userId],
    enabled: !!userId && !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("documents")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Document[];
    },
  });
  const notifications = useQuery({
    queryKey: ["notifications", userId],
    enabled: !!userId && !!supabase,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as Notification[];
    },
  });
  const calendar = useQuery({
    queryKey: ["calendar", userId],
    enabled: !!userId && !!supabase,
    queryFn: async () => {
      const from = new Date();
      from.setHours(0, 0, 0, 0);
      const to = new Date(from);
      to.setDate(to.getDate() + 7);
      const { data, error } = await supabase!
        .from("calendar_events")
        .select("id,title,start_at,end_at,status")
        .gte("start_at", from.toISOString())
        .lt("start_at", to.toISOString())
        .order("start_at");
      if (error) throw error;
      return data as CalendarEvent[];
    },
  });
  const plans = useQuery({
    queryKey: ["plans"],
    enabled: !!userId && !!supabase,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("plans")
        .select("*")
        .eq("is_active", true)
        .order("sort_order");
      if (error) throw error;
      return data as Plan[];
    },
  });
  const subscriptions = useQuery({
    queryKey: ["subscriptions", userId],
    enabled: !!userId && !!supabase,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("subscriptions")
        .select("*,plan:plans(*)")
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data as Subscription[];
    },
  });
  const transactions = useQuery({
    queryKey: ["payment-transactions", userId],
    enabled: !!userId && !!supabase,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("payment_transactions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return data as PaymentTransaction[];
    },
  });
  const usage = useQuery({
    queryKey: ["usage", userId],
    enabled: !!userId && !!supabase,
    retry: false,
    queryFn: async () => {
      const month = new Date();
      month.setUTCDate(1);
      month.setUTCHours(0, 0, 0, 0);
      const { data, error } = await supabase!
        .from("usage_records")
        .select("metric,quantity,period_ends_at")
        .gte("period_started_at", month.toISOString());
      if (error) throw error;
      return data as UsageRecord[];
    },
  });
  const favorites = useQuery({
    queryKey: ["favorites", userId],
    enabled: !!userId && !!supabase,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("favorites")
        .select("id,entity_type,entity_id")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Favorite[];
    },
  });
  const integrations = useQuery({
    queryKey: ["integrations", userId],
    enabled: !!userId && !!supabase,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase!
        .from("integrations")
        .select(
          "id,provider,status,account_email,scopes,connected_at,last_error",
        )
        .in("provider", ["google", "gmail", "google_calendar", "google_drive"])
        .order("created_at");
      if (error) throw error;
      return data as Integration[];
    },
  });

  useEffect(() => {
    if (!supabase || !userId) return;
    const channel = supabase.channel(`nova-live:${userId}`);
    for (const table of [
      "tasks",
      "chats",
      "chat_messages",
      "documents",
      "notifications",
      "calendar_events",
      "subscriptions",
      "payment_transactions",
      "usage_records",
      "favorites",
      "integrations",
    ]) {
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table, filter: `user_id=eq.${userId}` },
        () => queryClient.invalidateQueries(),
      );
    }
    channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, supabase, userId]);

  const taskMutation = useMutation({
    mutationFn: async (task: Partial<Task> & { title: string }) => {
      const { error } = await supabase!.from("tasks").insert({
        user_id: userId,
        title: task.title,
        description: task.description || null,
        priority: task.priority ?? "medium",
        due_date: task.due_date || null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      notify("success", "Tarefa criada.");
    },
    onError: (error: Error) => notify("error", error.message),
  });

  useEffect(() => {
    if (!activeChat && chats.data?.[0]) setActiveChat(chats.data[0].id);
  }, [activeChat, chats.data]);

  const metrics = useMemo(() => {
    const all = tasks.data ?? [];
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    const today = all.filter(
      (task) =>
        task.due_date &&
        new Date(task.due_date) >= start &&
        new Date(task.due_date) < end &&
        task.status !== "completed",
    ).length;
    const overdue = all.filter(
      (task) =>
        task.due_date &&
        new Date(task.due_date) < now &&
        task.status !== "completed",
    ).length;
    const completed = all.filter((task) => task.status === "completed").length;
    return {
      today,
      overdue,
      productivity: all.length
        ? Math.round((completed / all.length) * 100)
        : null,
    };
  }, [tasks.data]);

  async function sendText(text: string) {
    if (!text.trim() || sending || !supabase) return;
    text = text.trim();
    setSending(true);
    setPrompt("");
    setStreaming("");
    try {
      const { data: session } = await supabase.auth.getSession();
      const token = session.session?.access_token;
      if (!token) throw new Error("Sua sessão expirou.");
      const response = await fetch("/api/nova", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ message: text, chatId: activeChat }),
      });
      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        throw new Error(body.error ?? "Não foi possível conversar com a Nova.");
      }
      const persisted = response.headers.get("X-Nova-Persisted") !== "false";
      const nextChat = response.headers.get("X-Nova-Chat-Id");
      if (nextChat) setActiveChat(nextChat);
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      if (!reader) throw new Error("Resposta vazia.");
      let result = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        result += decoder.decode(value, { stream: true });
        setStreaming(result);
      }
      if (!persisted) {
        const created_at = new Date().toISOString();
        setEphemeralMessages((current) => [
          ...current,
          { id: crypto.randomUUID(), role: "user", content: text, created_at },
          {
            id: crypto.randomUUID(),
            role: "assistant",
            content: result,
            created_at,
          },
        ]);
        notify(
          "success",
          "Resposta concluída. O histórico será ativado após a migração do banco.",
        );
      }
      setFloatingAnswer(result);
      playTone("complete");
      setStreaming("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["messages"] }),
        queryClient.invalidateQueries({ queryKey: ["chats"] }),
      ]);
    } catch (cause) {
      notify(
        "error",
        cause instanceof Error ? cause.message : "Falha ao enviar.",
      );
      setPrompt(text);
    } finally {
      setSending(false);
    }
  }
  async function send(event: FormEvent) {
    event.preventDefault();
    await sendText(prompt);
  }

  async function updateTask(task: Task, changes: Partial<Task>) {
    const { error } = await supabase!
      .from("tasks")
      .update(changes)
      .eq("id", task.id);
    if (error) notify("error", error.message);
    else {
      notify("success", "Tarefa atualizada.");
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
    }
  }
  async function duplicateTask(task: Task) {
    const { error } = await supabase!.from("tasks").insert({
      user_id: userId,
      title: `${task.title} (cópia)`,
      description: task.description,
      priority: task.priority,
      due_date: task.due_date,
    });
    if (error) notify("error", error.message);
    else notify("success", "Tarefa duplicada.");
  }
  async function deleteTask(id: string) {
    if (!confirm("Excluir esta tarefa?")) return;
    const { error } = await supabase!.from("tasks").delete().eq("id", id);
    if (error) notify("error", error.message);
    else notify("success", "Tarefa excluída.");
  }
  async function updateChat(
    chat: Chat,
    action: "rename" | "archive" | "delete",
  ) {
    if (action === "rename") {
      const title = promptValue("Novo título", chat.title);
      if (!title) return;
      const { error } = await supabase!
        .from("chats")
        .update({ title })
        .eq("id", chat.id);
      if (error) notify("error", error.message);
    } else if (action === "archive") {
      const { error } = await supabase!
        .from("chats")
        .update({ archived_at: new Date().toISOString() })
        .eq("id", chat.id);
      if (error) notify("error", error.message);
      else setActiveChat(null);
    } else {
      if (!confirm("Apagar esta conversa e todas as mensagens?")) return;
      const { error } = await supabase!
        .from("chats")
        .delete()
        .eq("id", chat.id);
      if (error) notify("error", error.message);
      else setActiveChat(null);
    }
    queryClient.invalidateQueries({ queryKey: ["chats"] });
  }

  async function upload(file: File) {
    if (!supabase || !userId) return;
    if (file.size > 10 * 1024 * 1024) {
      notify("error", "O arquivo deve ter no máximo 10 MB.");
      return;
    }
    const allowed = [
      "application/pdf",
      "text/plain",
      "text/markdown",
      "text/csv",
      "application/json",
    ];
    if (!allowed.includes(file.type || "text/plain")) {
      notify("error", "Formato não permitido.");
      return;
    }
    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const path = `${userId}/${crypto.randomUUID()}-${safe}`;
    const { data: row, error: rowError } = await supabase
      .from("documents")
      .insert({
        user_id: userId,
        name: file.name,
        original_name: file.name,
        storage_path: path,
        mime_type: file.type || "text/plain",
        size_bytes: file.size,
        processing_status: "uploading",
      })
      .select("id")
      .single();
    if (rowError || !row) {
      notify("error", rowError?.message ?? "Falha ao iniciar upload.");
      return;
    }
    const { error: uploadError } = await supabase.storage
      .from("documents")
      .upload(path, file, { upsert: false, contentType: file.type });
    if (uploadError) {
      await supabase
        .from("documents")
        .update({
          processing_status: "failed",
          error_message: uploadError.message,
        })
        .eq("id", row.id);
      notify("error", uploadError.message);
      return;
    }
    const isText =
      file.type.startsWith("text/") || file.type === "application/json";
    if (isText) {
      await supabase
        .from("documents")
        .update({ processing_status: "processing" })
        .eq("id", row.id);
      try {
        const extracted = await file.text();
        await supabase
          .from("documents")
          .update({
            processing_status: "ready",
            extracted_text: extracted.slice(0, 500_000),
          })
          .eq("id", row.id);
        notify("success", "Documento enviado e processado.");
      } catch {
        await supabase
          .from("documents")
          .update({
            processing_status: "failed",
            error_message: "Falha na extração de texto.",
          })
          .eq("id", row.id);
      }
    } else {
      await supabase
        .from("documents")
        .update({ processing_status: "uploaded" })
        .eq("id", row.id);
      notify(
        "success",
        "PDF enviado. O processamento de PDF será conectado em seguida.",
      );
    }
    queryClient.invalidateQueries({ queryKey: ["documents"] });
  }
  async function openDocument(doc: Document) {
    const { data, error } = await supabase!.storage
      .from("documents")
      .createSignedUrl(doc.storage_path, 60);
    if (error) notify("error", error.message);
    else window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }
  async function deleteDocument(doc: Document) {
    if (!confirm("Excluir este documento?")) return;
    const { error: storageError } = await supabase!.storage
      .from("documents")
      .remove([doc.storage_path]);
    if (storageError) {
      notify("error", storageError.message);
      return;
    }
    const { error } = await supabase!
      .from("documents")
      .delete()
      .eq("id", doc.id);
    if (error) notify("error", error.message);
    else notify("success", "Documento excluído.");
  }
  async function readNotification(id: string) {
    await supabase!
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id);
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
  }
  async function signOut() {
    await supabase?.auth.signOut();
    window.location.replace("/");
  }
  async function saveAppearance(next: Appearance) {
    setAppearance(next);
    if (userId)
      localStorage.setItem(`nova:appearance:${userId}`, JSON.stringify(next));
    const { error } = await supabase!
      .from("profiles")
      .update({
        theme: next.theme,
        accent_color: next.accent,
        ui_density: next.density,
      })
      .eq("id", userId!);
    if (error && error.code !== "PGRST204")
      notify(
        "error",
        "O visual foi aplicado neste aparelho, mas não sincronizou com sua conta.",
      );
    else
      notify(
        "success",
        error
          ? "Visual salvo neste aparelho."
          : "Visual sincronizado com sua conta.",
      );
  }
  async function connectGoogle(service: Integration["provider"]) {
    try {
      const { data } = await supabase!.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Sua sessão expirou.");
      const response = await fetch("/api/integrations/google/connect", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ service }),
      });
      const result = (await response.json()) as {
        url?: string;
        error?: string;
      };
      if (!response.ok || !result.url)
        throw new Error(result.error ?? "Não foi possível abrir o Google.");
      window.location.assign(result.url);
    } catch (cause) {
      notify(
        "error",
        cause instanceof Error ? cause.message : "Falha ao conectar.",
      );
    }
  }
  async function disconnectGoogle(service: Integration["provider"]) {
    if (!confirm("Desconectar este serviço da Nova?")) return;
    const { error } = await supabase!
      .from("integrations")
      .delete()
      .eq("provider", service);
    if (error) notify("error", error.message);
    else {
      notify("success", "Integração desconectada.");
      queryClient.invalidateQueries({ queryKey: ["integrations"] });
    }
  }
  async function saveUx(
    changes: Partial<
      Pick<
        Profile,
        | "sound_enabled"
        | "reduced_motion"
        | "focus_mode"
        | "dashboard_card_order"
      >
    >,
    quiet = false,
  ) {
    if (typeof changes.sound_enabled === "boolean")
      setSoundEnabled(changes.sound_enabled);
    if (typeof changes.reduced_motion === "boolean")
      setReducedMotion(changes.reduced_motion);
    if (typeof changes.focus_mode === "boolean")
      setFocusMode(changes.focus_mode);
    if (changes.dashboard_card_order)
      setCardOrder(changes.dashboard_card_order);
    const { error } = await supabase!
      .from("profiles")
      .update(changes)
      .eq("id", userId!);
    if (error)
      notify("error", "A preferência foi aplicada, mas ainda não sincronizou.");
    else if (!quiet) notify("success", "Experiência sincronizada.");
  }
  function isFavorite(type: Favorite["entity_type"], id: string) {
    return Boolean(
      favorites.data?.some(
        (item) => item.entity_type === type && item.entity_id === id,
      ),
    );
  }
  async function toggleFavorite(type: Favorite["entity_type"], id: string) {
    const existing = favorites.data?.find(
      (item) => item.entity_type === type && item.entity_id === id,
    );
    const result = existing
      ? await supabase!.from("favorites").delete().eq("id", existing.id)
      : await supabase!
          .from("favorites")
          .insert({ user_id: userId, entity_type: type, entity_id: id });
    if (result.error) notify("error", result.error.message);
    else {
      notify(
        "success",
        existing ? "Removido dos favoritos." : "Adicionado aos favoritos.",
      );
      queryClient.invalidateQueries({ queryKey: ["favorites"] });
    }
  }
  function openContextMenu(event: ReactMouseEvent, target: ContextTarget) {
    event.preventDefault();
    event.stopPropagation();
    setWorkspaceMenu(null);
    setContextMenu({
      x: Math.min(event.clientX, window.innerWidth - 240),
      y: Math.min(event.clientY, window.innerHeight - 290),
      target,
    });
  }
  function reorderCards(from: CardKey, to: CardKey) {
    const next = [...cardOrder];
    const source = next.indexOf(from);
    const target = next.indexOf(to);
    if (source < 0 || target < 0 || source === target) return;
    next.splice(source, 1);
    next.splice(target, 0, from);
    void saveUx({ dashboard_card_order: next }, true);
  }
  async function handleDrop(event: ReactDragEvent<HTMLElement>) {
    event.preventDefault();
    setDragActive(false);
    const files = Array.from(event.dataTransfer.files);
    if (!files.length) return;
    setView("documents");
    for (const file of files) await upload(file);
  }

  if (checking)
    return (
      <main className="system-state">
        <i>✦</i>
        <h1>Nova está validando sua sessão...</h1>
      </main>
    );
  if (!supabase)
    return (
      <main className="system-state error">
        <h1>Conecte o Supabase</h1>
        <p>
          Preencha as variáveis públicas no arquivo .env.local e reinicie o
          projeto.
        </p>
        <a href="/">Voltar</a>
      </main>
    );
  const unread = (notifications.data ?? []).filter(
    (item) => !item.read_at,
  ).length;

  const resolvedTheme =
    appearance.theme === "system"
      ? systemDark
        ? "dark"
        : "light"
      : appearance.theme;
  const settingsProfile: Profile = profile.data ?? {
    id: userId ?? "local",
    name: user?.user_metadata?.name ?? null,
    profession: null,
    company_name: null,
    preferred_language: "pt-BR",
    timezone: "America/Bahia",
    working_hours: null,
    primary_goal: null,
    response_style: "balanced",
    permission_mode: "assistant",
    onboarding_completed: true,
    is_admin: false,
    plan: "free",
    monthly_credit_limit: 0,
    dashboard_card_order: cardOrder,
    sound_enabled: soundEnabled,
    reduced_motion: reducedMotion,
    focus_mode: focusMode,
  };
  return (
    <main
      className={`nova-shell modern-cursor${focusMode ? " focus-mode" : ""}`}
      data-theme={resolvedTheme}
      data-accent={appearance.accent}
      data-density={appearance.density}
      data-motion={reducedMotion ? "reduced" : "full"}
      onClick={() => {
        setContextMenu(null);
        setWorkspaceMenu(null);
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        setContextMenu(null);
        setWorkspaceMenu({
          x: Math.min(event.clientX, window.innerWidth - 250),
          y: Math.min(event.clientY, window.innerHeight - 330),
        });
      }}
      onDragEnter={(event) => {
        if (event.dataTransfer.types.includes("Files")) setDragActive(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDragActive(false);
      }}
      onDrop={handleDrop}
    >
      <aside className="nova-sidebar">
        <a className="logo" href="/">
          <span>N</span>nova
        </a>
        <button
          className="new-chat"
          onClick={() => {
            setView("chat");
            setActiveChat(null);
            setEphemeralMessages([]);
          }}
        >
          ＋ Nova conversa
        </button>
        <nav>
          {views.map(([id, label]) => (
            <button
              key={id}
              title={label}
              aria-label={label}
              className={view === id ? "active" : ""}
              onClick={() => setView(id)}
            >
              <i>
                <NavIcon name={id} />
              </i>
              <span>{label}</span>
              {id === "notifications" && unread > 0 && <b>{unread}</b>}
            </button>
          ))}
          {profile.data?.is_admin && (
            <button
              title="Administração"
              aria-label="Administração"
              className={view === "admin" ? "active" : ""}
              onClick={() => setView("admin")}
            >
              <i>
                <NavIcon name="admin" />
              </i>
              <span>Administração</span>
            </button>
          )}
        </nav>
        <div className="user-card">
          <span>
            {profile.data?.name?.[0]?.toUpperCase() ??
              user?.email?.[0]?.toUpperCase()}
          </span>
          <div>
            <b>{profile.data?.name || "Conta Nova"}</b>
            <small>{user?.email}</small>
          </div>
          <button onClick={signOut} title="Sair">
            ↗
          </button>
        </div>
      </aside>
      <section className="nova-main">
        <header className="nova-top">
          <div>
            <p>
              Workspace pessoal <span>›</span> {titleFor(view)}
            </p>
            <h1>{titleFor(view)}</h1>
          </div>
          <div className="top-actions">
            <button
              className={`focus-toggle${focusMode ? " active" : ""}`}
              onClick={() => void saveUx({ focus_mode: !focusMode })}
              title="Modo foco"
            >
              ◎
            </button>
            <button
              className="command-trigger"
              onClick={() => setCommandOpen(true)}
            >
              ⌘ Comando <kbd>Ctrl K</kbd>
            </button>
            <div className={`ai-status${sending ? " working" : ""}`}>
              <i /> {sending ? "Nova trabalhando" : "Nova disponível"}
            </div>
            <div className="live-badge">
              <i /> Sincronização ativa
            </div>
          </div>
        </header>
        {view === "overview" && (
          <Overview
            profile={settingsProfile}
            metrics={metrics}
            tasks={tasks.data ?? []}
            chats={chats.data ?? []}
            documents={documents.data ?? []}
            calendar={calendar.data ?? []}
            subscription={subscriptions.data?.find((item) =>
              ["trialing", "active", "past_due"].includes(item.status),
            )}
            usage={usage.data ?? []}
            onNavigate={setView}
            cardOrder={cardOrder}
            onReorder={reorderCards}
          />
        )}
        {view === "chat" && (
          <ChatView
            chats={chats.data ?? []}
            activeChat={activeChat}
            setActiveChat={(id) => {
              setActiveChat(id);
              setEphemeralMessages([]);
            }}
            messages={[...(messages.data ?? []), ...ephemeralMessages]}
            streaming={streaming}
            sending={sending}
            prompt={prompt}
            setPrompt={setPrompt}
            send={send}
            updateChat={updateChat}
            onContextMenu={openContextMenu}
            favorites={favorites.data ?? []}
          />
        )}
        {view === "tasks" && (
          <TasksView
            tasks={tasks.data ?? []}
            loading={tasks.isLoading}
            create={(task) => taskMutation.mutate(task)}
            update={updateTask}
            remove={deleteTask}
            busy={taskMutation.isPending}
            onContextMenu={openContextMenu}
            favorites={favorites.data ?? []}
          />
        )}
        {view === "documents" && (
          <DocumentsView
            documents={documents.data ?? []}
            upload={upload}
            open={openDocument}
            remove={deleteDocument}
            onContextMenu={openContextMenu}
            favorites={favorites.data ?? []}
          />
        )}
        {view === "billing" && (
          <BillingView
            supabase={supabase}
            plans={plans.data ?? []}
            subscriptions={subscriptions.data ?? []}
            transactions={transactions.data ?? []}
            usage={usage.data ?? []}
            profile={settingsProfile}
            loading={plans.isLoading || subscriptions.isLoading}
            unavailable={Boolean(plans.error || subscriptions.error)}
            notify={notify}
          />
        )}
        {view === "notifications" && (
          <NotificationsView
            items={notifications.data ?? []}
            read={readNotification}
          />
        )}
        {view === "settings" && (
          <>
            {profile.error && (
              <div className="setup-notice">
                As preferências visuais já funcionam neste aparelho. A
                sincronização entre dispositivos será ativada quando a migração
                do Supabase for aplicada.
              </div>
            )}
            <SettingsView
              profile={settingsProfile}
              databaseReady={!!profile.data}
              appearance={appearance}
              saveAppearance={saveAppearance}
              integrations={integrations.data ?? []}
              connectGoogle={connectGoogle}
              disconnectGoogle={disconnectGoogle}
              soundEnabled={soundEnabled}
              reducedMotion={reducedMotion}
              focusMode={focusMode}
              saveUx={(changes) => void saveUx(changes)}
              save={async (changes) => {
                const { error } = await supabase
                  .from("profiles")
                  .update(changes)
                  .eq("id", userId!);
                if (error)
                  notify(
                    "error",
                    error.code === "PGRST205"
                      ? "Aplique a migração do Supabase para sincronizar o perfil."
                      : error.message,
                  );
                else {
                  notify("success", "Preferências salvas.");
                  queryClient.invalidateQueries({ queryKey: ["profile"] });
                }
              }}
            />
          </>
        )}
        {view === "admin" && profile.data?.is_admin && (
          <AdminView supabase={supabase} />
        )}
      </section>
      {commandOpen && (
        <CommandPalette
          close={() => setCommandOpen(false)}
          navigate={(next) => {
            setView(next);
            setCommandOpen(false);
          }}
          startChat={() => {
            setView("chat");
            setActiveChat(null);
            setCommandOpen(false);
          }}
          seed={commandSeed}
          tasks={tasks.data ?? []}
          chats={chats.data ?? []}
          documents={documents.data ?? []}
          openChat={(id) => {
            setView("chat");
            setActiveChat(id);
            setCommandOpen(false);
          }}
        />
      )}
      {shortcutsOpen && (
        <ShortcutsModal close={() => setShortcutsOpen(false)} />
      )}
      {contextMenu && (
        <EntityContextMenu
          state={contextMenu}
          close={() => setContextMenu(null)}
          favorite={toggleFavorite}
          isFavorite={isFavorite}
          openChat={(id) => {
            setView("chat");
            setActiveChat(id);
          }}
          updateChat={updateChat}
          updateTask={updateTask}
          duplicateTask={duplicateTask}
          deleteTask={deleteTask}
          openDocument={openDocument}
          deleteDocument={deleteDocument}
          askDocument={(doc) => {
            setPrompt(
              `Analise o documento "${doc.original_name}" e me ajude a extrair os pontos mais importantes.`,
            );
            setView("chat");
          }}
        />
      )}
      {workspaceMenu && (
        <WorkspaceContextMenu
          state={workspaceMenu}
          close={() => setWorkspaceMenu(null)}
          newChat={() => {
            setView("chat");
            setActiveChat(null);
            setEphemeralMessages([]);
          }}
          newTask={() => {
            setView("tasks");
            window.setTimeout(
              () =>
                (
                  document.querySelector(
                    '[data-quick-create="task"]',
                  ) as HTMLInputElement | null
                )?.focus(),
              80,
            );
          }}
          openSearch={() => {
            setCommandSeed("");
            setCommandOpen(true);
          }}
          openDocuments={() => setView("documents")}
          openSettings={() => setView("settings")}
          toggleFocus={() => void saveUx({ focus_mode: !focusMode })}
          focusMode={focusMode}
        />
      )}
      {selectionDock && (
        <SelectionDock
          state={selectionDock}
          close={() => setSelectionDock(null)}
          ask={(text) => {
            setPrompt(`Trabalhe com este trecho:\n\n${text}`);
            setView("chat");
            setSelectionDock(null);
          }}
        />
      )}
      <FloatingAssistant
        open={assistantOpen}
        setOpen={setAssistantOpen}
        sending={sending}
        streaming={streaming}
        answer={floatingAnswer}
        send={sendText}
        openChat={() => {
          setView("chat");
          setAssistantOpen(false);
        }}
      />
      {dragActive && (
        <div className="drop-overlay">
          <div>
            <b>Solte para adicionar ao workspace</b>
            <span>PDF, TXT, Markdown, CSV ou JSON · até 10 MB</span>
          </div>
        </div>
      )}
      {toast && (
        <div className={`toast premium-toast ${toast.kind}`}>
          <i>{toast.kind === "success" ? "✓" : "!"}</i>
          <span>{toast.text}</span>
          <b />
        </div>
      )}
    </main>
  );
}

function promptValue(label: string, value: string) {
  return window.prompt(label, value)?.trim() ?? "";
}
function titleFor(view: View) {
  return {
    overview: "Visão geral",
    chat: "Conversas com a Nova",
    tasks: "Tarefas",
    documents: "Documentos",
    billing: "Plano e cobrança",
    notifications: "Notificações",
    settings: "Configurações",
    admin: "Administração",
  }[view];
}

function Overview({
  profile,
  metrics,
  tasks,
  chats,
  documents,
  calendar,
  subscription,
  usage,
  onNavigate,
  cardOrder,
  onReorder,
}: {
  profile: Profile;
  metrics: { today: number; overdue: number; productivity: number | null };
  tasks: Task[];
  chats: Chat[];
  documents: Document[];
  calendar: CalendarEvent[];
  subscription?: Subscription;
  usage: UsageRecord[];
  onNavigate: (view: View) => void;
  cardOrder: CardKey[];
  onReorder: (from: CardKey, to: CardKey) => void;
}) {
  const firstName = profile.name?.split(" ")[0] || "você";
  const used =
    usage.find((item) => item.metric === "ai_credits")?.quantity ?? 0;
  const limit =
    subscription?.plan.monthly_ai_credits ??
    Math.max(profile.monthly_credit_limit, 100);
  const active = tasks.filter((task) => task.status !== "completed");
  const next = active
    .filter((task) => task.due_date)
    .sort((a, b) => +new Date(a.due_date!) - +new Date(b.due_date!))[0];
  const cards: Record<CardKey, React.ReactNode> = {
    tasks: (
      <DataCard
        title="Próximas tarefas"
        empty="Você ainda não criou nenhuma tarefa."
        action={() => onNavigate("tasks")}
        actionLabel="Ver tarefas"
      >
        {active.slice(0, 4).map((t) => (
          <p key={t.id}>
            <b>{t.title}</b>
            <span>{t.priority}</span>
          </p>
        ))}
      </DataCard>
    ),
    chats: (
      <DataCard
        title="Conversas recentes"
        empty="Inicie sua primeira conversa com a Nova AI."
        action={() => onNavigate("chat")}
        actionLabel="Abrir chat"
      >
        {chats.slice(0, 4).map((c) => (
          <p key={c.id}>
            <b>{c.title}</b>
            <span>{new Date(c.updated_at).toLocaleDateString("pt-BR")}</span>
          </p>
        ))}
      </DataCard>
    ),
    documents: (
      <DataCard
        title="Documentos recentes"
        empty="Envie seu primeiro documento para começar."
        action={() => onNavigate("documents")}
        actionLabel="Ver documentos"
      >
        {documents.slice(0, 4).map((d) => (
          <p key={d.id}>
            <b>{d.original_name}</b>
            <span>{d.processing_status}</span>
          </p>
        ))}
      </DataCard>
    ),
  };
  return (
    <div className="overview">
      <section className="welcome executive-welcome">
        <div>
          <p>✦ RESUMO EXECUTIVO</p>
          <h2>
            Olá, {firstName}.{" "}
            {metrics.overdue
              ? `Há ${metrics.overdue} prioridade${metrics.overdue > 1 ? "s" : ""} pedindo atenção.`
              : "Seu dia está sob controle."}
          </h2>
          <small>
            {next
              ? `Próximo foco: ${next.title}.`
              : "Planeje as próximas ações com a Nova."}
          </small>
        </div>
        <button onClick={() => onNavigate("chat")}>Planejar meu dia →</button>
      </section>
      <div className="metric-grid">
        <article>
          <small>TAREFAS DE HOJE</small>
          <strong>{metrics.today}</strong>
        </article>
        <article>
          <small>REUNIÕES NA SEMANA</small>
          <strong>{calendar.length}</strong>
        </article>
        <article>
          <small>CRÉDITOS DE IA</small>
          <strong>
            {used}/{limit}
          </strong>
          <p>{subscription?.plan.name ?? "Free"}</p>
        </article>
        <article>
          <small>PRODUTIVIDADE</small>
          <strong>
            {metrics.productivity === null ? "—" : `${metrics.productivity}%`}
          </strong>
        </article>
      </div>
      <section className="week-strip">
        <header>
          <div>
            <p>MINHA SEMANA</p>
            <h3>Agenda e prioridades</h3>
          </div>
          <button onClick={() => onNavigate("tasks")}>Organizar tarefas</button>
        </header>
        <div>
          {Array.from({ length: 5 }, (_, index) => {
            const day = new Date();
            day.setDate(day.getDate() - ((day.getDay() + 6) % 7) + index);
            const dayTasks = active.filter(
              (task) =>
                task.due_date &&
                new Date(task.due_date).toDateString() === day.toDateString(),
            ).length;
            const events = calendar.filter(
              (item) =>
                new Date(item.start_at).toDateString() === day.toDateString(),
            ).length;
            return (
              <article
                key={day.toISOString()}
                className={
                  new Date().toDateString() === day.toDateString()
                    ? "today"
                    : ""
                }
              >
                <small>
                  {day.toLocaleDateString("pt-BR", { weekday: "short" })}
                </small>
                <b>{day.getDate()}</b>
                <span>
                  {dayTasks} tarefas · {events} eventos
                </span>
              </article>
            );
          })}
        </div>
      </section>
      <div className="overview-grid">
        {cardOrder.map((key) => (
          <div
            className="overview-card-slot"
            key={key}
            draggable
            onDragStart={(event) =>
              event.dataTransfer.setData("text/nova-card", key)
            }
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.stopPropagation();
              const from = event.dataTransfer.getData(
                "text/nova-card",
              ) as CardKey;
              if (from) onReorder(from, key);
            }}
          >
            <span className="drag-handle" title="Arraste para reorganizar">
              ⠿
            </span>
            {cards[key]}
          </div>
        ))}
      </div>
    </div>
  );
}
function DataCard({
  title,
  empty,
  action,
  actionLabel,
  children,
}: {
  title: string;
  empty: string;
  action: () => void;
  actionLabel: string;
  children: React.ReactNode;
}) {
  const hasChildren = Array.isArray(children)
    ? children.length > 0
    : !!children;
  return (
    <section className="data-card">
      <header>
        <h3>{title}</h3>
        <button onClick={action}>{actionLabel}</button>
      </header>
      {hasChildren ? children : <div className="empty-state">{empty}</div>}
    </section>
  );
}

function ChatView({
  chats,
  activeChat,
  setActiveChat,
  messages,
  streaming,
  sending,
  prompt,
  setPrompt,
  send,
  updateChat,
  onContextMenu,
  favorites,
}: {
  chats: Chat[];
  activeChat: string | null;
  setActiveChat: (id: string | null) => void;
  messages: Message[];
  streaming: string;
  sending: boolean;
  prompt: string;
  setPrompt: (value: string) => void;
  send: (event: FormEvent) => void;
  updateChat: (chat: Chat, action: "rename" | "archive" | "delete") => void;
  onContextMenu: (event: ReactMouseEvent, target: ContextTarget) => void;
  favorites: Favorite[];
}) {
  const ordered = [...chats].sort(
    (a, b) =>
      Number(
        favorites.some((f) => f.entity_type === "chat" && f.entity_id === b.id),
      ) -
      Number(
        favorites.some((f) => f.entity_type === "chat" && f.entity_id === a.id),
      ),
  );
  return (
    <div className="chat-layout">
      <aside className="chat-list">
        <button className="primary" onClick={() => setActiveChat(null)}>
          ＋ Nova conversa
        </button>
        {ordered.length ? (
          ordered.map((chat) => (
            <div
              key={chat.id}
              className={activeChat === chat.id ? "active" : ""}
              onContextMenu={(event) =>
                onContextMenu(event, { type: "chat", item: chat })
              }
            >
              <button onClick={() => setActiveChat(chat.id)}>
                {favorites.some(
                  (f) => f.entity_type === "chat" && f.entity_id === chat.id,
                ) && "★ "}
                {chat.title}
              </button>
              <span>
                <button onClick={() => updateChat(chat, "rename")}>✎</button>
                <button onClick={() => updateChat(chat, "archive")}>□</button>
                <button onClick={() => updateChat(chat, "delete")}>×</button>
              </span>
            </div>
          ))
        ) : (
          <p className="empty-state">Nenhuma conversa salva.</p>
        )}
      </aside>
      <section className="conversation">
        <div className="message-list">
          {messages.length === 0 && !streaming ? (
            <div className="chat-empty">
              <i>✦</i>
              <h2>Como posso ajudar?</h2>
              <p>Converse, planeje e transforme ideias em ações.</p>
            </div>
          ) : (
            messages.map((message) => (
              <article key={message.id} className={message.role}>
                <b>{message.role === "assistant" ? "Nova AI" : "Você"}</b>
                <p>{message.content}</p>
                {message.role === "assistant" && (
                  <button
                    onClick={() =>
                      navigator.clipboard.writeText(message.content)
                    }
                  >
                    Copiar
                  </button>
                )}
              </article>
            ))
          )}
          {streaming && (
            <article className="assistant streaming">
              <b>Nova AI</b>
              <p>
                {streaming}
                <i>▍</i>
              </p>
            </article>
          )}
          {sending && !streaming && (
            <article className="assistant thinking">
              <b>Nova AI</b>
              <p>Nova AI está pensando...</p>
            </article>
          )}
        </div>
        <form className="chat-form" onSubmit={send}>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Peça algo à Nova..."
            rows={2}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button disabled={sending || !prompt.trim()}>↑</button>
        </form>
      </section>
    </div>
  );
}

function TasksView({
  tasks,
  loading,
  create,
  update,
  remove,
  busy,
  onContextMenu,
  favorites,
}: {
  tasks: Task[];
  loading: boolean;
  create: (task: Partial<Task> & { title: string }) => void;
  update: (task: Task, changes: Partial<Task>) => void;
  remove: (id: string) => void;
  busy: boolean;
  onContextMenu: (event: ReactMouseEvent, target: ContextTarget) => void;
  favorites: Favorite[];
}) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<Task["priority"]>("medium");
  const [due, setDue] = useState("");
  const [filter, setFilter] = useState("active");
  const visible = tasks.filter(
    (task) =>
      filter === "all" ||
      (filter === "completed"
        ? task.status === "completed"
        : task.status !== "completed"),
  );
  return (
    <div className="module-page">
      <section className="module-hero">
        <div>
          <p>ORGANIZE E EXECUTE</p>
          <h2>Suas tarefas em tempo real</h2>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            create({
              title: title.trim(),
              priority,
              due_date: due ? new Date(due).toISOString() : null,
            });
            setTitle("");
          }}
        >
          <input
            data-quick-create="task"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Nova tarefa"
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as Task["priority"])}
          >
            <option value="low">Baixa</option>
            <option value="medium">Média</option>
            <option value="high">Alta</option>
            <option value="urgent">Urgente</option>
          </select>
          <input
            type="datetime-local"
            value={due}
            onChange={(e) => setDue(e.target.value)}
          />
          <button className="primary" disabled={busy}>
            Criar
          </button>
        </form>
      </section>
      <div className="filters">
        <button
          className={filter === "active" ? "active" : ""}
          onClick={() => setFilter("active")}
        >
          Ativas
        </button>
        <button
          className={filter === "completed" ? "active" : ""}
          onClick={() => setFilter("completed")}
        >
          Concluídas
        </button>
        <button
          className={filter === "all" ? "active" : ""}
          onClick={() => setFilter("all")}
        >
          Todas
        </button>
      </div>
      <section className="task-list">
        {loading ? (
          <p>Carregando...</p>
        ) : visible.length === 0 ? (
          <div className="empty-state">
            Você ainda não criou nenhuma tarefa nesta visão.
          </div>
        ) : (
          visible.map((task) => (
            <article
              key={task.id}
              className={task.status === "completed" ? "completed" : ""}
              onContextMenu={(event) =>
                onContextMenu(event, { type: "task", item: task })
              }
            >
              <button
                className="task-check"
                onClick={() =>
                  update(task, {
                    status:
                      task.status === "completed" ? "pending" : "completed",
                  })
                }
              >
                {task.status === "completed" ? "✓" : ""}
              </button>
              <div>
                <h3>
                  {favorites.some(
                    (favorite) =>
                      favorite.entity_type === "task" &&
                      favorite.entity_id === task.id,
                  ) && "★ "}
                  {task.title}
                </h3>
                <p>
                  {task.due_date
                    ? new Date(task.due_date).toLocaleString("pt-BR")
                    : "Sem prazo"}
                </p>
              </div>
              <span className={`priority ${task.priority}`}>
                {task.priority}
              </span>
              <button
                onClick={() => {
                  const title = promptValue("Editar tarefa", task.title);
                  if (title) update(task, { title });
                }}
              >
                Editar
              </button>
              <button onClick={() => remove(task.id)}>Excluir</button>
            </article>
          ))
        )}
      </section>
    </div>
  );
}

function DocumentsView({
  documents,
  upload,
  open,
  remove,
  onContextMenu,
  favorites,
}: {
  documents: Document[];
  upload: (file: File) => void;
  open: (doc: Document) => void;
  remove: (doc: Document) => void;
  onContextMenu: (event: ReactMouseEvent, target: ContextTarget) => void;
  favorites: Favorite[];
}) {
  return (
    <div className="module-page">
      <section className="module-hero">
        <div>
          <p>WORKSPACE DE ARQUIVOS</p>
          <h2>Documentos privados</h2>
          <small>PDF, TXT, Markdown, CSV e JSON · até 10 MB</small>
        </div>
        <label className="upload-button">
          Enviar documento
          <input
            type="file"
            accept=".pdf,.txt,.md,.csv,.json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) upload(file);
              e.target.value = "";
            }}
          />
        </label>
      </section>
      <section className="document-grid">
        {documents.length === 0 ? (
          <div className="empty-state">
            Envie seu primeiro documento para começar.
          </div>
        ) : (
          documents.map((doc) => (
            <article
              key={doc.id}
              onContextMenu={(event) =>
                onContextMenu(event, { type: "document", item: doc })
              }
            >
              <i>▤</i>
              <h3>
                {favorites.some(
                  (favorite) =>
                    favorite.entity_type === "document" &&
                    favorite.entity_id === doc.id,
                ) && "★ "}
                {doc.original_name}
              </h3>
              <p>{(doc.size_bytes / 1024).toFixed(1)} KB</p>
              <span className={`status ${doc.processing_status}`}>
                {doc.processing_status}
              </span>
              {doc.error_message && <small>{doc.error_message}</small>}
              <div>
                <button onClick={() => open(doc)}>Abrir</button>
                <button onClick={() => remove(doc)}>Excluir</button>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}

function NotificationsView({
  items,
  read,
}: {
  items: Notification[];
  read: (id: string) => void;
}) {
  return (
    <div className="module-page">
      <section className="module-hero">
        <div>
          <p>CENTRAL DE ATIVIDADE</p>
          <h2>Notificações reais</h2>
        </div>
      </section>
      <section className="notification-list">
        {items.length === 0 ? (
          <div className="empty-state">Nenhuma nova notificação.</div>
        ) : (
          items.map((item) => (
            <article
              key={item.id}
              className={item.read_at ? "read" : ""}
              onClick={() => read(item.id)}
            >
              <i>{item.read_at ? "○" : "●"}</i>
              <div>
                <h3>{item.title}</h3>
                <p>{item.message}</p>
                <small>
                  {new Date(item.created_at).toLocaleString("pt-BR")}
                </small>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}

function BillingView({
  supabase,
  plans,
  subscriptions,
  transactions,
  usage,
  profile,
  loading,
  unavailable,
  notify,
}: {
  supabase: ReturnType<typeof getSupabaseBrowserClient>;
  plans: Plan[];
  subscriptions: Subscription[];
  transactions: PaymentTransaction[];
  usage: UsageRecord[];
  profile: Profile;
  loading: boolean;
  unavailable: boolean;
  notify: (kind: "success" | "error", text: string) => void;
}) {
  const [interval, setInterval] = useState<"monthly" | "yearly">("monthly");
  const [provider, setProvider] = useState<"stripe" | "paypal">("stripe");
  const [busy, setBusy] = useState<string | null>(null);
  const current =
    subscriptions.find(
      (item) =>
        item.provider !== "internal" &&
        ["trialing", "active", "past_due", "suspended", "pending"].includes(
          item.status,
        ),
    ) ??
    subscriptions.find(
      (item) => item.provider === "internal" && item.status === "active",
    );
  const used =
    usage.find((item) => item.metric === "ai_credits")?.quantity ?? 0;
  const limit =
    current?.plan.monthly_ai_credits ??
    Math.max(profile.monthly_credit_limit, 100);
  async function post(path: string, body?: object) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("Sua sessão expirou.");
    const response = await fetch(path, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const result = (await response.json()) as {
      url?: string;
      error?: string;
      message?: string;
    };
    if (!response.ok) throw new Error(result.error ?? "Operação indisponível.");
    return result;
  }
  async function checkout(plan: Plan) {
    setBusy(plan.code);
    try {
      const result = await post(
        provider === "stripe"
          ? "/api/billing/stripe/checkout"
          : "/api/billing/paypal/subscription",
        { plan: plan.code, interval },
      );
      if (!result.url)
        throw new Error("O provedor não retornou uma página de pagamento.");
      window.location.assign(result.url);
    } catch (cause) {
      notify(
        "error",
        cause instanceof Error ? cause.message : "Falha ao abrir pagamento.",
      );
      setBusy(null);
    }
  }
  async function manage() {
    setBusy("manage");
    try {
      if (current?.provider === "stripe") {
        const result = await post("/api/billing/stripe/portal");
        if (result.url) window.location.assign(result.url);
      } else if (current?.provider === "paypal") {
        const result = await post("/api/billing/paypal/cancel");
        notify("success", result.message ?? "Solicitação enviada ao PayPal.");
        setBusy(null);
      }
    } catch (cause) {
      notify(
        "error",
        cause instanceof Error ? cause.message : "Operação indisponível.",
      );
      setBusy(null);
    }
  }
  if (unavailable)
    return (
      <div className="module-page">
        <div className="setup-notice">
          <b>Área de cobrança preparada.</b> Aplique a nova migração do Supabase
          para carregar planos e assinaturas. Nenhum pagamento será liberado
          antes disso.
        </div>
      </div>
    );
  return (
    <div className="module-page billing-page">
      <section className="billing-summary">
        <div>
          <p>ASSINATURA ATUAL</p>
          <h2>{current?.plan.name ?? "Free"}</h2>
          <span className={`billing-status ${current?.status ?? "active"}`}>
            {billingStatus(current?.status ?? "active")}
          </span>
          <small>
            {current?.provider && current.provider !== "internal"
              ? `Pagamento via ${current.provider === "stripe" ? "Stripe" : "PayPal"}`
              : "Sem cobrança recorrente"}
          </small>
        </div>
        <div className="credit-meter">
          <header>
            <b>Créditos de IA</b>
            <span>
              {used} de {limit}
            </span>
          </header>
          <i>
            <span
              style={{
                width: `${Math.min(100, limit ? (used / limit) * 100 : 0)}%`,
              }}
            />
          </i>
          <small>Reinício mensal conforme o ciclo da assinatura.</small>
        </div>
        {current?.current_period_ends_at && (
          <div>
            <p>PRÓXIMA RENOVAÇÃO</p>
            <h3>
              {new Date(current.current_period_ends_at).toLocaleDateString(
                "pt-BR",
              )}
            </h3>
            <small>
              {current.cancel_at_period_end
                ? "Cancelamento agendado"
                : "Renovação automática"}
            </small>
          </div>
        )}
        {current?.provider !== "internal" && (
          <button
            className="primary"
            disabled={busy === "manage"}
            onClick={manage}
          >
            {current?.provider === "paypal"
              ? "Solicitar cancelamento"
              : "Gerenciar assinatura"}
          </button>
        )}
      </section>
      <section className="billing-selector">
        <div>
          <p>ESCOLHA SEU PLANO</p>
          <h2>Uma Nova que cresce com você</h2>
          <small>
            O acesso só muda após a confirmação criptográfica do provedor.
          </small>
        </div>
        <div className="billing-controls">
          <span>
            <button
              className={interval === "monthly" ? "active" : ""}
              onClick={() => setInterval("monthly")}
            >
              Mensal
            </button>
            <button
              className={interval === "yearly" ? "active" : ""}
              onClick={() => setInterval("yearly")}
            >
              Anual · economize
            </button>
          </span>
          <span>
            <button
              className={provider === "stripe" ? "active" : ""}
              onClick={() => setProvider("stripe")}
            >
              Cartão · Stripe
            </button>
            <button
              className={provider === "paypal" ? "active" : ""}
              onClick={() => setProvider("paypal")}
            >
              PayPal
            </button>
          </span>
        </div>
      </section>
      <section className="plan-grid">
        {loading ? (
          <div className="empty-state">Carregando planos...</div>
        ) : (
          plans.map((plan) => (
            <article
              key={plan.id}
              className={plan.code === "professional" ? "featured" : ""}
            >
              <p>
                {plan.code === "professional"
                  ? "MAIS ESCOLHIDO"
                  : plan.name.toUpperCase()}
              </p>
              <h3>{plan.name}</h3>
              <strong>
                {plan.code === "free"
                  ? "Grátis"
                  : money(
                      interval === "monthly"
                        ? plan.monthly_price_cents
                        : plan.yearly_price_cents,
                      plan.currency,
                    )}
              </strong>
              {plan.code !== "free" && (
                <small>por {interval === "monthly" ? "mês" : "ano"}</small>
              )}
              <ul>
                {plan.features.map((feature) => (
                  <li key={feature}>✓ {feature}</li>
                ))}
              </ul>
              {plan.code === "free" ? (
                <button disabled={current?.plan.code === "free"}>
                  {current?.plan.code === "free" ? "Plano atual" : "Incluído"}
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={
                    busy !== null ||
                    (current?.plan.code === plan.code &&
                      ["active", "trialing"].includes(current.status))
                  }
                  onClick={() => checkout(plan)}
                >
                  {busy === plan.code
                    ? "Abrindo pagamento..."
                    : current?.plan.code === plan.code
                      ? "Plano atual"
                      : `Assinar com ${provider === "stripe" ? "Stripe" : "PayPal"}`}
                </button>
              )}
            </article>
          ))
        )}
      </section>
      <section className="transaction-card">
        <header>
          <div>
            <p>HISTÓRICO</p>
            <h3>Pagamentos e faturas</h3>
          </div>
        </header>
        {transactions.length === 0 ? (
          <div className="empty-state">
            Nenhum pagamento registrado. Faturas aparecem somente após
            confirmação do provedor.
          </div>
        ) : (
          transactions.map((item) => (
            <article key={item.id}>
              <div>
                <b>{item.description ?? "Assinatura Nova AI"}</b>
                <small>
                  {new Date(item.paid_at ?? item.created_at).toLocaleDateString(
                    "pt-BR",
                  )}{" "}
                  · {item.provider}
                </small>
              </div>
              <span className={`billing-status ${item.status}`}>
                {item.status}
              </span>
              <strong>{money(item.amount_cents, item.currency)}</strong>
              {(item.invoice_url || item.receipt_url) && (
                <a
                  href={item.invoice_url ?? item.receipt_url!}
                  target="_blank"
                  rel="noreferrer"
                >
                  Abrir fatura
                </a>
              )}
            </article>
          ))
        )}
      </section>
    </div>
  );
}

function billingStatus(status: Subscription["status"]) {
  return {
    pending: "Aguardando confirmação",
    trialing: "Período de teste",
    active: "Ativa",
    past_due: "Pagamento pendente",
    suspended: "Suspensa",
    cancelled: "Cancelada",
    expired: "Expirada",
    incomplete: "Incompleta",
  }[status];
}
function money(cents: number, currency: string) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency }).format(
    cents / 100,
  );
}

function CommandPalette({
  close,
  navigate,
  startChat,
  seed,
  tasks,
  chats,
  documents,
  openChat,
}: {
  close: () => void;
  navigate: (view: View) => void;
  startChat: () => void;
  seed: string;
  tasks: Task[];
  chats: Chat[];
  documents: Document[];
  openChat: (id: string) => void;
}) {
  const [query, setQuery] = useState(seed);
  const normalized = query.trim().toLocaleLowerCase("pt-BR");
  const matches = (value: string) =>
    !normalized || value.toLocaleLowerCase("pt-BR").includes(normalized);
  return (
    <div className="command-backdrop" onMouseDown={close}>
      <section
        className="command-palette"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="command-search">
          <i>⌕</i>
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Busque ações, tarefas, conversas ou documentos..."
          />
          <kbd>Esc</kbd>
        </header>
        <div className="command-results">
          {matches("Pedir algo à Nova nova conversa") && (
            <button onClick={startChat}>
              <span>✦</span>
              <div>
                <b>Pedir algo à Nova</b>
                <small>Planejar o dia, analisar ou preparar conteúdo</small>
              </div>
              <kbd>↵</kbd>
            </button>
          )}
          {matches("Criar e organizar tarefas") && (
            <button onClick={() => navigate("tasks")}>
              <span>✓</span>
              <div>
                <b>Criar e organizar tarefas</b>
                <small>Abra o painel de execução</small>
              </div>
            </button>
          )}
          {matches("Analisar documentos arquivos") && (
            <button onClick={() => navigate("documents")}>
              <span>▤</span>
              <div>
                <b>Analisar documentos</b>
                <small>Envie arquivos para seu workspace privado</small>
              </div>
            </button>
          )}
          {matches("Ver plano créditos cobrança") && (
            <button onClick={() => navigate("billing")}>
              <span>◇</span>
              <div>
                <b>Ver plano e créditos</b>
                <small>Assinatura, uso e pagamentos confirmados</small>
              </div>
            </button>
          )}
          {tasks
            .filter((task) => matches(task.title))
            .slice(0, 4)
            .map((task) => (
              <button key={task.id} onClick={() => navigate("tasks")}>
                <span>✓</span>
                <div>
                  <b>{task.title}</b>
                  <small>Tarefa · {task.status}</small>
                </div>
              </button>
            ))}
          {chats
            .filter((chat) => matches(chat.title))
            .slice(0, 4)
            .map((chat) => (
              <button key={chat.id} onClick={() => openChat(chat.id)}>
                <span>✦</span>
                <div>
                  <b>{chat.title}</b>
                  <small>Conversa</small>
                </div>
              </button>
            ))}
          {documents
            .filter((doc) => matches(doc.original_name))
            .slice(0, 4)
            .map((doc) => (
              <button key={doc.id} onClick={() => navigate("documents")}>
                <span>▤</span>
                <div>
                  <b>{doc.original_name}</b>
                  <small>Documento · {doc.processing_status}</small>
                </div>
              </button>
            ))}
        </div>
        <footer>Digite para filtrar · Ctrl K acessar de qualquer tela</footer>
      </section>
    </div>
  );
}

function ShortcutsModal({ close }: { close: () => void }) {
  const shortcuts = [
    ["Ctrl K", "Abrir busca universal"],
    ["Ctrl N", "Nova conversa"],
    ["Ctrl Shift T", "Criar tarefa"],
    ["Ctrl Shift D", "Abrir documentos"],
    ["Ctrl /", "Ver atalhos"],
    ["Esc", "Fechar painel atual"],
  ];
  return (
    <div className="command-backdrop" onMouseDown={close}>
      <section
        className="shortcuts-modal"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <p>ATALHOS</p>
            <h2>Trabalhe na velocidade do pensamento</h2>
          </div>
          <button onClick={close}>×</button>
        </header>
        {shortcuts.map(([keys, label]) => (
          <article key={keys}>
            <span>{label}</span>
            <kbd>{keys}</kbd>
          </article>
        ))}
      </section>
    </div>
  );
}

function EntityContextMenu({
  state,
  close,
  favorite,
  isFavorite,
  openChat,
  updateChat,
  updateTask,
  duplicateTask,
  deleteTask,
  openDocument,
  deleteDocument,
  askDocument,
}: {
  state: Exclude<ContextState, null>;
  close: () => void;
  favorite: (type: Favorite["entity_type"], id: string) => void;
  isFavorite: (type: Favorite["entity_type"], id: string) => boolean;
  openChat: (id: string) => void;
  updateChat: (chat: Chat, action: "rename" | "archive" | "delete") => void;
  updateTask: (task: Task, changes: Partial<Task>) => void;
  duplicateTask: (task: Task) => void;
  deleteTask: (id: string) => void;
  openDocument: (doc: Document) => void;
  deleteDocument: (doc: Document) => void;
  askDocument: (doc: Document) => void;
}) {
  const { target } = state;
  const run = (action: () => void) => {
    action();
    close();
  };
  return (
    <div
      className="entity-menu"
      style={{ left: state.x, top: state.y }}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <header>
        <i>
          {target.type === "chat" ? "✦" : target.type === "task" ? "✓" : "▤"}
        </i>
        <span>
          {target.type === "chat"
            ? target.item.title
            : target.type === "task"
              ? target.item.title
              : target.item.original_name}
        </span>
      </header>
      {target.type === "chat" && (
        <>
          <button onClick={() => run(() => openChat(target.item.id))}>
            Abrir conversa <kbd>↵</kbd>
          </button>
          <button onClick={() => run(() => updateChat(target.item, "rename"))}>
            Renomear
          </button>
          <button onClick={() => run(() => updateChat(target.item, "archive"))}>
            Arquivar
          </button>
        </>
      )}
      {target.type === "task" && (
        <>
          <button
            onClick={() =>
              run(() =>
                updateTask(target.item, {
                  status:
                    target.item.status === "completed"
                      ? "pending"
                      : "completed",
                }),
              )
            }
          >
            {target.item.status === "completed"
              ? "Reabrir tarefa"
              : "Marcar como concluída"}
          </button>
          <button
            onClick={() =>
              run(() => {
                const title = promptValue("Editar tarefa", target.item.title);
                if (title) void updateTask(target.item, { title });
              })
            }
          >
            Editar
          </button>
          <button onClick={() => run(() => void duplicateTask(target.item))}>
            Duplicar
          </button>
        </>
      )}
      {target.type === "document" && (
        <>
          <button onClick={() => run(() => void openDocument(target.item))}>
            Visualização rápida
          </button>
          <button onClick={() => run(() => askDocument(target.item))}>
            Perguntar à Nova
          </button>
        </>
      )}
      <hr />
      <button
        onClick={() => run(() => void favorite(target.type, target.item.id))}
      >
        {isFavorite(target.type, target.item.id)
          ? "Remover dos favoritos"
          : "★ Adicionar aos favoritos"}
      </button>
      <button
        className="danger"
        onClick={() =>
          run(() =>
            target.type === "chat"
              ? void updateChat(target.item, "delete")
              : target.type === "task"
                ? void deleteTask(target.item.id)
                : void deleteDocument(target.item),
          )
        }
      >
        Excluir
      </button>
    </div>
  );
}

function SelectionDock({
  state,
  ask,
  close,
}: {
  state: { text: string; x: number; y: number };
  ask: (text: string) => void;
  close: () => void;
}) {
  return (
    <div
      className="selection-dock"
      style={{ left: state.x, top: state.y }}
      onMouseDown={(event) => event.preventDefault()}
    >
      <button onClick={() => ask(state.text)}>✦ Perguntar à Nova</button>
      <button onClick={() => void navigator.clipboard.writeText(state.text)}>
        Copiar
      </button>
      <button onClick={close}>×</button>
    </div>
  );
}

function FloatingAssistant({
  open,
  setOpen,
  sending,
  streaming,
  answer,
  send,
  openChat,
}: {
  open: boolean;
  setOpen: (value: boolean) => void;
  sending: boolean;
  streaming: string;
  answer: string;
  send: (text: string) => Promise<void>;
  openChat: () => void;
}) {
  const [text, setText] = useState("");
  return (
    <div className={open ? "floating-assistant open" : "floating-assistant"}>
      {open && (
        <section>
          <header>
            <div>
              <i>✦</i>
              <span>
                <b>Nova AI</b>
                <small>{sending ? "Trabalhando agora" : "Disponível"}</small>
              </span>
            </div>
            <button onClick={() => setOpen(false)}>×</button>
          </header>
          {(streaming || answer) && (
            <div className="floating-response">{streaming || answer}</div>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!text.trim()) return;
              void send(text);
              setText("");
            }}
          >
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Pergunte sem sair desta tela..."
              rows={3}
            />
            <div>
              <button type="button" onClick={openChat}>
                Abrir conversa
              </button>
              <button className="primary" disabled={sending || !text.trim()}>
                Enviar ↑
              </button>
            </div>
          </form>
        </section>
      )}
      <button
        className="assistant-orb"
        onClick={() => setOpen(!open)}
        aria-label="Abrir assistente Nova"
      >
        <i>✦</i>
        <span>{sending ? "Pensando" : "Pergunte à Nova"}</span>
      </button>
    </div>
  );
}

function WorkspaceContextMenu({
  state,
  close,
  newChat,
  newTask,
  openSearch,
  openDocuments,
  openSettings,
  toggleFocus,
  focusMode,
}: {
  state: { x: number; y: number };
  close: () => void;
  newChat: () => void;
  newTask: () => void;
  openSearch: () => void;
  openDocuments: () => void;
  openSettings: () => void;
  toggleFocus: () => void;
  focusMode: boolean;
}) {
  const run = (action: () => void) => {
    action();
    close();
  };
  return (
    <div
      className="entity-menu workspace-context-menu"
      style={{ left: state.x, top: state.y }}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <header>
        <i>✦</i>
        <span>Nova Workspace</span>
      </header>
      <button onClick={() => run(newChat)}>
        Nova conversa <kbd>Ctrl N</kbd>
      </button>
      <button onClick={() => run(newTask)}>
        Criar tarefa <kbd>Ctrl ⇧ T</kbd>
      </button>
      <button onClick={() => run(openSearch)}>
        Busca universal <kbd>Ctrl K</kbd>
      </button>
      <hr />
      <button onClick={() => run(openDocuments)}>Abrir documentos</button>
      <button onClick={() => run(toggleFocus)}>
        {focusMode ? "Sair do modo foco" : "Entrar no modo foco"}
      </button>
      <button onClick={() => run(openSettings)}>Personalizar aparência</button>
    </div>
  );
}

function SettingsView({
  profile,
  databaseReady,
  appearance,
  saveAppearance,
  integrations,
  connectGoogle,
  disconnectGoogle,
  soundEnabled,
  reducedMotion,
  focusMode,
  saveUx,
  save,
}: {
  profile: Profile;
  databaseReady: boolean;
  appearance: Appearance;
  saveAppearance: (next: Appearance) => void;
  integrations: Integration[];
  connectGoogle: (service: Integration["provider"]) => void;
  disconnectGoogle: (service: Integration["provider"]) => void;
  soundEnabled: boolean;
  reducedMotion: boolean;
  focusMode: boolean;
  saveUx: (
    changes: Partial<
      Pick<Profile, "sound_enabled" | "reduced_motion" | "focus_mode">
    >,
  ) => void;
  save: (changes: Partial<Profile>) => void;
}) {
  const [form, setForm] = useState(profile);
  const palettes: Array<[Accent, string]> = [
    ["emerald", "Verde"],
    ["violet", "Violeta"],
    ["ocean", "Oceano"],
    ["sunset", "Pôr do sol"],
    ["rose", "Rosa"],
  ];
  return (
    <div className="settings-grid">
      <section className="settings-card appearance-card">
        <p>APARÊNCIA</p>
        <h2>Do seu jeito</h2>
        <small>
          Escolha o clima visual. A mudança aparece na hora e não afeta a
          segurança dos seus dados.
        </small>
        <fieldset>
          <legend>Tema</legend>
          <div className="choice-row">
            {(
              [
                ["light", "Claro"],
                ["dark", "Escuro"],
                ["system", "Sistema"],
              ] as Array<[Theme, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                className={appearance.theme === id ? "selected" : ""}
                onClick={() => saveAppearance({ ...appearance, theme: id })}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Cor principal</legend>
          <div className="palette-row">
            {palettes.map(([id, label]) => (
              <button
                key={id}
                className={
                  appearance.accent === id
                    ? `swatch ${id} selected`
                    : `swatch ${id}`
                }
                aria-label={label}
                title={label}
                onClick={() => saveAppearance({ ...appearance, accent: id })}
              >
                <i />
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Espaçamento</legend>
          <div className="choice-row">
            <button
              className={appearance.density === "comfortable" ? "selected" : ""}
              onClick={() =>
                saveAppearance({ ...appearance, density: "comfortable" })
              }
            >
              Confortável
            </button>
            <button
              className={appearance.density === "compact" ? "selected" : ""}
              onClick={() =>
                saveAppearance({ ...appearance, density: "compact" })
              }
            >
              Compacto
            </button>
          </div>
        </fieldset>
      </section>
      <section className="settings-card language-card">
        <p>IDIOMA</p>
        <h2>Como você prefere</h2>
        <small>
          A Nova usa esta escolha nas respostas, datas e formatos da sua conta.
        </small>
        <div className="language-options">
          {[
            ["pt-BR", "🇧🇷", "Português", "Brasil"],
            ["en-US", "🇺🇸", "English", "United States"],
            ["es", "🇪🇸", "Español", "Internacional"],
          ].map(([id, flag, label, region]) => (
            <button
              key={id}
              className={form.preferred_language === id ? "selected" : ""}
              onClick={() => {
                setForm({ ...form, preferred_language: id });
                save({ preferred_language: id });
              }}
            >
              <i>{flag}</i>
              <span>
                <b>{label}</b>
                <small>{region}</small>
              </span>
              {form.preferred_language === id && <em>✓</em>}
            </button>
          ))}
        </div>
      </section>
      <section className="settings-card experience-card">
        <p>EXPERIÊNCIA PREMIUM</p>
        <h2>Ritmo e concentração</h2>
        <small>
          Essas escolhas acompanham sua conta em todos os dispositivos.
        </small>
        <article>
          <div>
            <b>Sons discretos</b>
            <small>Confirmações suaves ao concluir ações.</small>
          </div>
          <button
            className={soundEnabled ? "toggle-switch active" : "toggle-switch"}
            onClick={() => saveUx({ sound_enabled: !soundEnabled })}
            aria-pressed={soundEnabled}
          >
            <i />
          </button>
        </article>
        <article>
          <div>
            <b>Movimento reduzido</b>
            <small>Diminui animações sem perder clareza.</small>
          </div>
          <button
            className={reducedMotion ? "toggle-switch active" : "toggle-switch"}
            onClick={() => saveUx({ reduced_motion: !reducedMotion })}
            aria-pressed={reducedMotion}
          >
            <i />
          </button>
        </article>
        <article>
          <div>
            <b>Modo foco</b>
            <small>Oculta distrações e amplia a área de trabalho.</small>
          </div>
          <button
            className={focusMode ? "toggle-switch active" : "toggle-switch"}
            onClick={() => saveUx({ focus_mode: !focusMode })}
            aria-pressed={focusMode}
          >
            <i />
          </button>
        </article>
      </section>
      <section className="settings-card">
        <p>PERFIL E PREFERÊNCIAS</p>
        <h2>Como a Nova trabalha</h2>
        <div className="form-grid">
          <label>
            Nome
            <input
              value={form.name ?? ""}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label>
            Profissão
            <input
              value={form.profession ?? ""}
              onChange={(e) => setForm({ ...form, profession: e.target.value })}
            />
          </label>
          <label>
            Empresa
            <input
              value={form.company_name ?? ""}
              onChange={(e) =>
                setForm({ ...form, company_name: e.target.value })
              }
            />
          </label>
          <label>
            Idioma
            <select
              value={form.preferred_language}
              onChange={(e) =>
                setForm({ ...form, preferred_language: e.target.value })
              }
            >
              <option value="pt-BR">Português (Brasil)</option>
              <option value="en-US">English</option>
              <option value="es">Español</option>
            </select>
          </label>
          <label>
            Fuso horário
            <input
              value={form.timezone ?? ""}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
            />
          </label>
          <label>
            Horário de trabalho
            <input
              value={form.working_hours ?? ""}
              placeholder="09:00–18:00"
              onChange={(e) =>
                setForm({ ...form, working_hours: e.target.value })
              }
            />
          </label>
        </div>
        <label>
          Estilo das respostas
          <select
            value={form.response_style ?? "balanced"}
            onChange={(e) =>
              setForm({ ...form, response_style: e.target.value })
            }
          >
            <option value="concise">Direto e conciso</option>
            <option value="balanced">Equilibrado</option>
            <option value="detailed">Detalhado</option>
          </select>
        </label>
        <label>
          Modo de atuação
          <select
            value={form.permission_mode}
            onChange={(e) =>
              setForm({
                ...form,
                permission_mode: e.target.value as Profile["permission_mode"],
              })
            }
          >
            <option value="assistant">Assistente — apenas sugere</option>
            <option value="copilot">Copiloto — prepara e pede aprovação</option>
            <option value="agent">Agente — executa ações autorizadas</option>
          </select>
        </label>
        <button
          className="primary"
          onClick={() =>
            save({
              name: form.name,
              profession: form.profession,
              company_name: form.company_name,
              preferred_language: form.preferred_language,
              timezone: form.timezone,
              working_hours: form.working_hours,
              response_style: form.response_style,
              permission_mode: form.permission_mode,
            })
          }
        >
          Salvar preferências
        </button>
      </section>
      <section className="settings-card security-card">
        <p>PRIVACIDADE E SEGURANÇA</p>
        <h2>{databaseReady ? "Proteção ativa" : "Proteção preparada"}</h2>
        <article>
          <i>✓</i>
          <div>
            <b>Sessão autenticada</b>
            <small>O acesso é validado antes de cada ação.</small>
          </div>
        </article>
        <article>
          <i>{databaseReady ? "✓" : "!"}</i>
          <div>
            <b>{databaseReady ? "Dados isolados" : "Migração pendente"}</b>
            <small>
              {databaseReady
                ? "As políticas RLS limitam cada conta aos próprios dados."
                : "Aplique as migrações para ativar histórico, tarefas e isolamento RLS no banco."}
            </small>
          </div>
        </article>
        <article>
          <i>✓</i>
          <div>
            <b>Segredos no servidor</b>
            <small>Chaves privadas nunca são enviadas ao navegador.</small>
          </div>
        </article>
      </section>
      <section className="settings-card integrations-card">
        <p>INTEGRAÇÕES</p>
        <h2>Seu ecossistema Google</h2>
        <small>
          Você escolhe cada permissão. Senhas nunca passam pela Nova e os tokens
          ficam criptografados.
        </small>
        {(
          [
            ["google", "G", "Google", "Conta e identidade"],
            ["gmail", "M", "Gmail", "Leitura de mensagens para assistência"],
            [
              "google_calendar",
              "31",
              "Google Calendar",
              "Criar e organizar eventos",
            ],
            [
              "google_drive",
              "△",
              "Google Drive",
              "Arquivos criados ou escolhidos pela Nova",
            ],
          ] as Array<[Integration["provider"], string, string, string]>
        ).map(([provider, icon, name, description]) => {
          const connection = integrations.find(
            (item) => item.provider === provider,
          );
          const connected = connection?.status === "connected";
          return (
            <article key={provider} className={connected ? "connected" : ""}>
              <i className={`integration-icon ${provider}`}>{icon}</i>
              <div>
                <b>{name}</b>
                <small>
                  {connected
                    ? (connection.account_email ?? "Conta conectada")
                    : description}
                </small>
              </div>
              <span className={connected ? "connected" : "available"}>
                {connected ? "Conectado" : "Disponível"}
              </span>
              <button
                className={connected ? "disconnect" : "connect"}
                onClick={() =>
                  connected
                    ? disconnectGoogle(provider)
                    : connectGoogle(provider)
                }
              >
                {connected ? "Desconectar" : "Conectar"}
              </button>
            </article>
          );
        })}
        <small>
          O Google exibirá exatamente quais acessos estão sendo solicitados
          antes de concluir.
        </small>
      </section>
    </div>
  );
}

function AdminView({
  supabase,
}: {
  supabase: ReturnType<typeof getSupabaseBrowserClient>;
}) {
  const summary = useQuery({
    queryKey: ["admin-summary"],
    queryFn: async () => {
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/admin/summary", {
        headers: { Authorization: `Bearer ${data.session?.access_token}` },
      });
      if (!response.ok) throw new Error("Não foi possível carregar o painel.");
      return response.json() as Promise<{
        users: number;
        waitlist: number;
        failedRuns: number;
        tokens: number;
        estimatedCost: number;
      }>;
    },
  });
  return (
    <div className="module-page">
      <section className="module-hero">
        <div>
          <p>OPERAÇÃO</p>
          <h2>Painel administrativo</h2>
        </div>
      </section>
      {summary.isLoading ? (
        <p>Carregando...</p>
      ) : summary.error ? (
        <p className="form-error">{summary.error.message}</p>
      ) : (
        <div className="metric-grid">
          <article>
            <small>USUÁRIOS</small>
            <strong>{summary.data?.users}</strong>
          </article>
          <article>
            <small>LISTA DE ESPERA</small>
            <strong>{summary.data?.waitlist}</strong>
          </article>
          <article>
            <small>FALHAS DA IA</small>
            <strong>{summary.data?.failedRuns}</strong>
          </article>
          <article>
            <small>TOKENS REGISTRADOS</small>
            <strong>{summary.data?.tokens}</strong>
          </article>
          <article>
            <small>CUSTO ESTIMADO</small>
            <strong>US$ {summary.data?.estimatedCost.toFixed(4)}</strong>
          </article>
        </div>
      )}
    </div>
  );
}
