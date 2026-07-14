# Conexões Google da Nova AI

O dashboard possui conexões OAuth independentes para Google, Gmail, Google Calendar e Google Drive. Nenhuma senha Google é recebida pela Nova. Os tokens retornados pelo Google são criptografados no servidor antes de serem armazenados.

## 1. Criar o aplicativo OAuth

No Google Cloud Console:

1. Crie ou escolha um projeto.
2. Configure a tela de consentimento OAuth.
3. Crie um cliente OAuth do tipo **Aplicativo da Web**.
4. Adicione como URI de redirecionamento local:

```text
http://localhost:3000/api/integrations/google/callback
```

Em produção, adicione também:

```text
https://SEU_DOMINIO/api/integrations/google/callback
```

## 2. Ativar APIs

Ative no mesmo projeto:

- Gmail API
- Google Calendar API
- Google Drive API

Os acessos usados são limitados a leitura do Gmail, eventos do Calendar e arquivos do Drive criados ou escolhidos pela aplicação.

## 3. Configurar o ambiente

Preencha no `.env.local`:

```dotenv
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
INTEGRATION_ENCRYPTION_KEY=
```

Use um valor longo e aleatório para `INTEGRATION_ENCRYPTION_KEY`. Reinicie o projeto depois de salvar.

## 4. Conectar

Abra **Dashboard → Configurações → Integrações** e conecte somente os serviços desejados. O Google mostrará as permissões antes da confirmação.
