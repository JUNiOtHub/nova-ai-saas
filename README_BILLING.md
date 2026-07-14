# Cobrança da Nova AI

A aplicação está preparada para Stripe como meio principal e PayPal como alternativa. O retorno do checkout nunca ativa um plano: somente um webhook validado altera a assinatura e os limites do usuário.

## 1. Preparar o banco

Execute primeiro as quatro migrações descritas em `README_SUPABASE.md`:

```powershell
npx.cmd supabase login
npx.cmd supabase link --project-ref SEU_PROJECT_REF
npx.cmd supabase db push
```

## 2. Configurar Stripe em modo de teste

No Stripe, crie os produtos Professional e Business, cada um com um preço mensal e um anual. Copie os IDs `price_...` para `.env.local`:

```dotenv
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_PRICE_PRO_MONTHLY=price_...
STRIPE_PRICE_PRO_YEARLY=price_...
STRIPE_PRICE_BUSINESS_MONTHLY=price_...
STRIPE_PRICE_BUSINESS_YEARLY=price_...
```

Cadastre o endpoint público `https://SEU_DOMINIO/api/webhooks/stripe` e selecione:

- `checkout.session.completed`
- `customer.subscription.created`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `invoice.paid`
- `invoice.payment_failed`

Ative também o Customer Portal. A rota `/api/billing/stripe/portal` abre esse portal apenas para o cliente autenticado correspondente.

## 3. Configurar PayPal Sandbox

Crie uma aplicação REST e quatro planos de assinatura no PayPal Developer. Configure:

```dotenv
PAYPAL_CLIENT_ID=
PAYPAL_CLIENT_SECRET=
PAYPAL_WEBHOOK_ID=
PAYPAL_ENV=sandbox
NEXT_PUBLIC_PAYPAL_CLIENT_ID=
PAYPAL_PLAN_PRO_MONTHLY=P-...
PAYPAL_PLAN_PRO_YEARLY=P-...
PAYPAL_PLAN_BUSINESS_MONTHLY=P-...
PAYPAL_PLAN_BUSINESS_YEARLY=P-...
```

Cadastre `https://SEU_DOMINIO/api/webhooks/paypal`. O backend envia o evento e os cabeçalhos ao endpoint oficial de verificação do PayPal antes de processá-lo.

Eventos usados:

- `BILLING.SUBSCRIPTION.CREATED`
- `BILLING.SUBSCRIPTION.ACTIVATED`
- `BILLING.SUBSCRIPTION.UPDATED`
- `BILLING.SUBSCRIPTION.SUSPENDED`
- `BILLING.SUBSCRIPTION.CANCELLED`
- `BILLING.SUBSCRIPTION.EXPIRED`
- `BILLING.SUBSCRIPTION.PAYMENT.FAILED`
- `PAYMENT.SALE.COMPLETED`
- `PAYMENT.SALE.DENIED`

## 4. Regras de segurança

- Chaves secretas nunca usam o prefixo `NEXT_PUBLIC_`.
- O navegador não possui permissão SQL para alterar assinatura, transação, evento ou auditoria.
- Cada evento é único por `provider + provider_event_id`, impedindo processamento duplicado.
- O plano Free é criado automaticamente para contas novas e existentes.
- Uma assinatura paga só concede créditos quando seu status confirmado é `trialing`, `active` ou `past_due`.
- O teste antecipado de 30 dias é aplicado pelo checkout Stripe somente para e-mails encontrados na lista de espera e apenas uma vez.
- Cancelamentos e falhas continuam dependentes do webhook; a interface não inventa confirmação local.

## 5. Testes mínimos antes de produção

1. Assinatura Stripe mensal aprovada.
2. Assinatura Stripe anual aprovada.
3. Pagamento recusado e `invoice.payment_failed`.
4. Cancelamento e atualização pelo Customer Portal.
5. Assinatura PayPal aprovada no Sandbox.
6. Cancelamento PayPal confirmado por webhook.
7. Reenvio do mesmo evento sem criar duplicidade.
8. Usuário A incapaz de consultar os dados financeiros do usuário B.
9. Retorno manual para `?checkout=success` sem alteração de plano.

Não troque `PAYPAL_ENV` para `live` nem use chaves Stripe `sk_live_...` antes de todos esses cenários passarem e as URLs HTTPS de produção estarem cadastradas nos dois provedores.
