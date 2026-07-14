# Infraestrutura Supabase — Nova AI

Este projeto está preparado para criar toda a infraestrutura com um único `supabase db push`. As migrações são executadas em ordem pela CLI e incluem schema, segurança, Storage e Realtime.

## O que está incluído

- 6 migrações em `supabase/migrations`.
- 22 tabelas públicas com RLS habilitado.
- 10 funções privadas usadas apenas por triggers.
- 31 triggers de autenticação, integridade, timestamps, notificações, billing e auditoria.
- 53 políticas nas tabelas públicas e 4 políticas no Storage.
- 11 tabelas publicadas no Realtime.
- Bucket privado `documents`, limitado a 10 MB e aos formatos aceitos pela interface.
- Backfill automático de usuários que já existiam antes do primeiro `db push`.
- Grants explícitos para o Data API; o projeto não depende dos grants automáticos antigos do Supabase.

## Pré-requisitos

- Node.js 22.13 ou superior.
- Uma conta e um projeto no Supabase.
- A senha do banco do projeto, caso a CLI solicite durante o vínculo.

Os exemplos usam `npx supabase`, portanto não é necessário instalar a CLI globalmente. A versão validada neste projeto foi `2.109.1`.

## 1. Fazer login na CLI

Na raiz do projeto, execute:

```powershell
npx supabase login
```

A CLI abrirá o navegador para autorizar sua conta. Não coloque o access token em arquivos versionados. Para ambientes sem navegador, consulte `npx supabase login --help` e use um token somente no terminal seguro.

## 2. Localizar o Project Ref

No painel do Supabase, abra o projeto e acesse **Project Settings → General**. Copie o valor **Reference ID**. Ele tem formato semelhante a `abcdefghijklmnopqrst`.

## 3. Vincular este diretório ao projeto

```powershell
npx supabase link --project-ref SEU_PROJECT_REF
```

Se solicitado, informe a senha do banco. O vínculo é salvo em `supabase/.temp`, que não deve ser versionado.

Confira o vínculo:

```powershell
npx supabase migration list --linked
```

## 4. Conferir antes de aplicar

Faça uma simulação sem alterar o banco:

```powershell
npx supabase db push --dry-run
```

A saída deve listar estas migrações, nesta ordem:

1. `20260714162044_nova_ai_mvp.sql`
2. `20260714170339_dashboard_personalization.sql`
3. `20260714173130_harden_schema_and_backfill.sql`
4. `20260714174243_billing_foundation.sql`
5. `20260714181101_premium_ux_preferences.sql`
6. `20260714184142_google_integrations_and_locale.sql`

## 5. Aplicar toda a infraestrutura

```powershell
npx supabase db push
```

Esse comando cria tabelas, índices, relacionamentos, funções, triggers, RLS, políticas, bucket privado e publicação Realtime. Usuários que já existirem em `auth.users` recebem automaticamente um perfil e um workspace pessoal.

## 6. Verificar a instalação

Primeiro, confirme o histórico e execute o lint remoto:

```powershell
npx supabase migration list --linked
npx supabase db lint --linked --schema public --level error --fail-on error
```

Depois execute o verificador incluído no projeto:

```powershell
npx supabase db query --linked --file supabase/verify.sql
```

O comando falha claramente se faltar alguma tabela, RLS, publicação Realtime ou o bucket privado. Quando tudo estiver correto, também lista tabelas, triggers, funções, políticas e tabelas publicadas.

## 7. Configurar as variáveis do projeto

Copie `.env.example` para `.env.local` e preencha:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://SEU_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
```

Regras importantes:

- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` é a chave pública usada no navegador e depende de RLS.
- `SUPABASE_SECRET_KEY` é exclusivamente do backend e nunca pode usar prefixo `NEXT_PUBLIC_`.
- Não use uma chave `sb_publishable_...` no campo `SUPABASE_SECRET_KEY` ou `SUPABASE_SERVICE_ROLE_KEY`.
- Reinicie `npm run dev` depois de alterar `.env.local`.

## Inventário do banco

### Tabelas

`profiles`, `waitlist`, `workspaces`, `chats`, `chat_messages`, `tasks`, `reminders`, `calendar_events`, `documents`, `notifications`, `memories`, `integrations`, `ai_runs`, `audit_logs`, `plans`, `subscriptions`, `payment_customers`, `payment_transactions`, `payment_events`, `usage_records`, `billing_audit_logs`, `favorites`.

### Funções privadas

- `private.set_updated_at()`
- `private.handle_new_user()`
- `private.task_completion_notification()`
- `private.document_ready_notification()`
- `private.enforce_user_relationships()`
- `private.audit_user_mutation()`
- `private.prepare_subscription_entitlement()`
- `private.sync_subscription_entitlement()`
- `private.audit_subscription_change()`
- `private.record_ai_credit_usage()`

Nenhuma dessas funções é exposta como RPC pública.

### Realtime

`chats`, `chat_messages`, `tasks`, `notifications`, `documents`, `calendar_events`, `subscriptions`, `payment_transactions`, `usage_records`, `favorites` e `integrations`.

### Storage

O bucket `documents` é privado. As políticas exigem que o primeiro diretório do arquivo seja o UUID do usuário autenticado. Exemplo válido:

```text
USER_UUID/arquivo.pdf
```

### Segurança

- Todas as 22 tabelas públicas têm RLS.
- O cliente pode apenas ler os próprios clientes de pagamento, assinaturas, transações e uso; não recebe permissões de escrita financeira.
- `payment_events` e `billing_audit_logs` são acessíveis somente pelo backend com chave secreta.
- `waitlist` não possui política para `anon` ou `authenticated`; é acessada somente pelo backend.
- `ai_runs` e `audit_logs` não são expostos ao cliente.
- Credenciais de integrações não são liberadas pelo Data API para usuários autenticados.
- Relações entre chat, mensagem, tarefa, documento, lembrete e workspace são verificadas por trigger para impedir referências cruzadas entre usuários.
- O `service_role`/secret key possui grants explícitos, mas permanece somente no servidor.

## Solução de problemas

### `Access token not provided`

Execute novamente:

```powershell
npx supabase login
```

### `Project not linked`

```powershell
npx supabase link --project-ref SEU_PROJECT_REF
```

### `permission denied for table`

Confirme que as seis migrações aparecem como aplicadas em `npx supabase migration list --linked`. Não conceda acesso manual amplo a `anon`; as migrações já contêm os grants mínimos necessários.

### A aplicação ainda mostra “migração pendente”

Após o `db push`, reinicie o servidor local para renovar o cache e as variáveis:

```powershell
npm run dev
```

Se necessário, rode novamente `supabase/verify.sql` para identificar exatamente o item ausente.
