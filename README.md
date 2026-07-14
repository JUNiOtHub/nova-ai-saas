# Nova AI SaaS

Assistente executiva com IA para conversar, organizar tarefas, guardar documentos e acompanhar o trabalho em tempo real.

## Estado atual

### Funcional no código

- Landing page responsiva e multilíngue.
- Lista de espera persistida no Supabase, sem contador fictício.
- Cadastro, login, logout, confirmação por e-mail e recuperação de senha.
- Login com Google quando o provedor estiver habilitado no Supabase.
- Onboarding em quatro etapas salvo no perfil.
- Dashboard calculado com tarefas, conversas e documentos reais.
- Chat autenticado com OpenRouter, streaming, histórico persistente, fallback e logs internos.
- Tarefas com criação, edição, conclusão, reabertura, exclusão, filtros, prioridade e prazo.
- Upload privado para Supabase Storage. Arquivos de texto são extraídos; PDFs ficam como `uploaded` até existir um processador próprio.
- Notificações persistentes e contagem real de não lidas.
- Realtime para mensagens, tarefas, notificações, documentos, eventos e waitlist.
- Painel administrativo básico, visível apenas para `profiles.is_admin = true`.
- RLS, restrições por coluna e bucket privado de documentos.
- Limite mensal de IA calculado pelos tokens registrados.
- Área de plano e cobrança com Stripe e PayPal, histórico, créditos e atualização Realtime.
- Central de comando global (`Ctrl+K`), resumo executivo e visão da semana.

### Dependente de configuração externa

- Aplicar a migração a um projeto Supabase dedicado.
- Configurar chaves locais do Supabase e OpenRouter.
- Habilitar Google OAuth e informar as URLs de redirecionamento.
- Processamento de texto em PDF.
- Gmail, Calendar e Drive: aparecem desabilitados como **Em breve**.
- Stripe e PayPal exigem produtos/planos, credenciais sandbox e webhooks configurados nos respectivos painéis.
- Publicação no GitHub foi retirada do escopo por solicitação do usuário.

## Tecnologias

- Next.js 16, React 19, TypeScript e Tailwind CSS.
- TanStack React Query e Zustand.
- Supabase Auth, PostgreSQL, Storage, Realtime e RLS.
- OpenRouter no backend.
- Vinext, Vite e Cloudflare Worker para execução deste projeto-base.

## Requisitos

- Node.js 22.13 ou superior.
- npm 10 ou superior.
- Projeto Supabase dedicado.
- Chave OpenRouter para o chat real.

## Instalação

```powershell
npm.cmd install
Copy-Item .env.example .env.local
```

Preencha `.env.local` sem versioná-lo:

```env
NEXT_PUBLIC_APP_URL=http://localhost:3000
SITE_URL=http://localhost:3000

NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_URL=
SUPABASE_SECRET_KEY=

OPENROUTER_API_KEY=
OPENROUTER_MODEL=openai/gpt-4.1-mini
OPENROUTER_FALLBACK_MODELS=google/gemini-2.5-flash,anthropic/claude-3.5-haiku
```

O código também aceita temporariamente `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` para projetos com chaves legadas. Chaves secretas nunca recebem prefixo `NEXT_PUBLIC_`.

## Configuração do Supabase

1. Crie ou escolha um projeto dedicado à Nova AI.
2. Vincule a ferramenta local ao projeto:

```powershell
npx.cmd supabase login
npx.cmd supabase link --project-ref SEU_PROJECT_REF
npx.cmd supabase db push
```

3. Copie a URL, a chave publicável e a chave secreta para `.env.local`.
4. Em Auth > URL Configuration, registre `http://localhost:3000/auth/callback`.
5. Para Google, habilite o provedor no painel e configure as credenciais OAuth.

As quatro migrações em `supabase/migrations` criam 21 tabelas, gatilhos, índices, policies, publicação Realtime, billing e o bucket privado `documents`. Consulte `README_SUPABASE.md` e `README_BILLING.md`.

## Execução e validação

```powershell
npm.cmd run dev
npm.cmd run lint
npx.cmd tsc --noEmit --incremental false
npm.cmd test
npm.cmd audit
```

Acesse `http://localhost:3000`.

## Estrutura principal

```text
app/
  api/admin/summary/    painel administrativo seguro
  api/nova/             chat autenticado e streaming
  api/waitlist/         cadastro e contagem real
  auth/                 autenticação e callback OAuth
  dashboard/            aplicação privada
  onboarding/           configuração inicial
components/dashboard/   cockpit operacional
lib/supabase/           clientes público, autenticado e administrativo
supabase/migrations/    schema, RLS, Storage e Realtime
tests/                  testes do MVP
```

## Segurança

- A chave OpenRouter e a chave secreta Supabase são usadas somente em rotas do servidor.
- O backend valida o usuário pelo token com `auth.getUser`.
- Dados privados usam RLS com `auth.uid()` e políticas de propriedade.
- Colunas administrativas do perfil não podem ser alteradas pelo cliente.
- Logs de IA são somente leitura para o usuário.
- Documentos ficam em bucket privado e URLs de leitura expiram em 60 segundos.
- Ações destrutivas pedem confirmação.
- `.env.local` e demais arquivos com segredos são ignorados pelo Git.
- Para links de confirmação compatíveis com PKCE em outro navegador, configure o template de e-mail do Supabase com: `<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Confirmar acesso</a>`.

## Planos e limites

- Free: 100 créditos mensais e 250 MB.
- Professional: 5.000 créditos mensais e 10 GB.
- Business: 20.000 créditos mensais, 50 GB e até 5 pessoas.

Um crédito corresponde a até 1.000 tokens registrados. Ao atingir o limite, novas chamadas retornam erro real sem consumir o provedor.

## Roadmap

- Processador assíncrono de PDFs.
- Google Calendar, Gmail e Drive com OAuth.
- Scheduler para lembretes e automações.
- Equipes e workspaces compartilhados.
- Busca vetorial em documentos e memórias.
- Portal de notas fiscais brasileiras e gestão fiscal, após definição do provedor fiscal.

## Licença

Projeto privado. Todos os direitos reservados.
# nova-ai-saas
