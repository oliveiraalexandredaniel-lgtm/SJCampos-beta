# SJCampos Marcenaria — Landing Page

Landing page institucional com captação de orçamentos.

- **Front-end** (`/client`): HTML, CSS e JavaScript modular, sem build → Cloudflare Pages
- **Back-end** (`/server`): Node.js + Express → Render
- **Banco de dados**: PostgreSQL gerenciado → Neon (região São Paulo)
- **Avisos**: e-mail para a marcenaria a cada pedido (Resend), alerta por webhook se o e-mail falhar, e contato por WhatsApp e telefone
- **Anti-robô**: Cloudflare Turnstile + honeypot + limite de envios
- **LGPD**: página `privacidade.html` e consentimento registrado em cada pedido

## Requisitos

- Node.js 20.12 ou superior (recomendado: 22 LTS)
- npm

## Rodando localmente

```bash
npm install                                  # instala também as dependências de /server
cp server/.env.example server/.env           # Windows: copy server\.env.example server\.env
npm start                                    # site + API em http://localhost:3000
```

Sem `DATABASE_URL`, o servidor usa um arquivo JSON local (`server/data/`), **somente em
desenvolvimento**. Para testar com PostgreSQL, crie um projeto gratuito no Neon (ou use um
Postgres local) e preencha `DATABASE_URL` em `server/.env`.

| Comando       | O que faz                                                         |
|---------------|-------------------------------------------------------------------|
| `npm start`   | Inicia o servidor                                                 |
| `npm run dev` | Reinicia ao salvar arquivos                                       |
| `npm test`    | Testes de API, segurança, validação e e-mail                      |

Teste de integração com PostgreSQL real (opcional):

```bash
TEST_DATABASE_URL=postgresql://usuario:senha@host/banco npm test
```

## Variáveis de ambiente (`server/.env.example`)

| Variável           | Obrigatória em produção | Descrição                                                              |
|--------------------|:-----------------------:|------------------------------------------------------------------------|
| `NODE_ENV`         | sim                     | `production` ativa as validações e desliga o modo de desenvolvimento   |
| `PORT`             | não                     | O Render define automaticamente                                        |
| `DATABASE_URL`     | sim                     | String de conexão do Neon (conexão *pooled*)                           |
| `CORS_ORIGIN`      | sim                     | Origem do site no Cloudflare Pages, `https`, sem barra no final        |
| `ADMIN_API_TOKEN`  | recomendada             | Token (32+ caracteres) para `GET /api/orcamentos`. Vazio = listagem desativada |
| `EMAIL_PROVIDER`   | sim                     | `resend` ou `none`                                                     |
| `RESEND_API_KEY`   | com `resend`            | Chave da API do Resend                                                 |
| `MARCENARIA_EMAIL` | com `resend`            | E-mail que recebe os pedidos                                           |
| `EMAIL_FROM`       | não                     | Remetente (domínio verificado no Resend)                               |
| `TRUST_PROXY`      | não                     | Proxies à frente da API. `1` (padrão) = Render; `2` se a Cloudflare proxiar a API |
| `TURNSTILE_SECRET_KEY` | sim                 | Chave **secreta** do Turnstile. Em desenvolvimento, vazia = verificação ignorada com aviso |
| `ALERT_WEBHOOK_URL` | não                    | Webhook `https` (Discord, Telegram, Slack, n8n) acionado se o e-mail falhar |
| `ALERT_WEBHOOK_INCLUDE_CONTACT` | não        | `true` inclui nome e telefone do cliente no alerta (padrão: `false`, sem dados pessoais) |
| `DATABASE_SSL`     | não                     | `verify` (padrão), `no-verify` ou `off`                                |

Gerar um token administrativo:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Em produção o servidor **não inicia** se faltar uma variável obrigatória; a mensagem de erro diz qual.

## API

| Método | Rota              | Acesso        | Resposta                                                   |
|--------|-------------------|---------------|------------------------------------------------------------|
| POST   | `/api/orcamentos` | público       | `201` com protocolo · `400` erros por campo · `429` limite excedido |
| GET    | `/api/orcamentos` | **token**     | Pedidos do mais novo ao mais antigo (`?limite=100&deslocamento=0`) |
| GET    | `/api/orcamentos/pendentes-email` | **token** | Pedidos salvos cujo e-mail de aviso não foi confirmado |
| GET    | `/api/health`     | público       | `{ "ok": true }`                                           |

```bash
curl -H "Authorization: Bearer SEU_ADMIN_API_TOKEN" "https://SEU-SERVICO.onrender.com/api/orcamentos"
curl -H "Authorization: Bearer SEU_ADMIN_API_TOKEN" "https://SEU-SERVICO.onrender.com/api/orcamentos/pendentes-email"
```

O corpo do `POST` exige `aceite_privacidade: true` e, quando o Turnstile está ativo, o token em `cf-turnstile-response`.

## Checklist de deploy

### 1. Neon (banco)

- [ ] Criar o projeto em <https://neon.tech> na região **AWS South America (São Paulo)**.
- [ ] Copiar a *connection string* **Pooled** → será o `DATABASE_URL`.
- [ ] A tabela `orcamentos` é criada sozinha na primeira inicialização do servidor.

### 2. Resend (e-mail)

- [ ] Criar a conta em <https://resend.com> e gerar uma API key → `RESEND_API_KEY`.
- [ ] Verificar o domínio da empresa e usar um remetente dele em `EMAIL_FROM`.
      Sem domínio verificado, o Resend só entrega para o e-mail dono da conta
      (remetente `onboarding@resend.dev`), o que serve para testes.

### 3. Cloudflare Turnstile (CAPTCHA)

- [ ] No painel da Cloudflare: *Turnstile → Add widget*.
- [ ] **Hostname Management**: adicione o domínio do site (ex.: `sjcampos.pages.dev` e o domínio próprio).
      Isso impede que outros sites usem a sua chave.
- [ ] **Widget Mode**: `Managed`. O site usa `appearance: interaction-only`, então o visitante só vê algo se a Cloudflare pedir uma confirmação.
- [ ] Copiar a **Site Key** (pública) → `TURNSTILE_PRODUCAO` em `client/js/config.js`.
- [ ] Copiar a **Secret Key** → `TURNSTILE_SECRET_KEY` no Render. Em produção o servidor não inicia sem ela.
- [ ] Para testar localmente a validação de verdade, use as chaves de teste oficiais da Cloudflare:
      site `1x00000000000000000000AA` (já usada em localhost) e secret `1x0000000000000000000000000000000AA` (sempre aprova).

### 4. Render (API)

- [ ] *New → Web Service*, ligado ao repositório do GitHub.
- [ ] **Root Directory**: a pasta `server` do projeto (ex.: `sjcampos-marcenaria/server`, se o repositório tiver a pasta do projeto na raiz).
- [ ] **Build Command**: `npm install` · **Start Command**: `npm start`
- [ ] **Health Check Path**: `/api/health`
- [ ] Região: a mais próxima do Neon entre as disponíveis (Ohio ou Virginia).
- [ ] *Environment*: cadastrar `NODE_ENV=production`, `DATABASE_URL`, `CORS_ORIGIN` (preencher
      depois do passo 5), `ADMIN_API_TOKEN`, `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`,
      `MARCENARIA_EMAIL`, `EMAIL_FROM`, `TURNSTILE_SECRET_KEY` e, se quiser o alerta no celular, `ALERT_WEBHOOK_URL`.
- [ ] Anotar a URL pública (ex.: `https://sjcampos-api.onrender.com`).

> No plano gratuito do Render a API hiberna após inatividade e a primeira chamada pode levar
> cerca de 1 minuto. O site já "acorda" a API ao abrir a página e aguarda até 45 s no envio.

### 5. Cloudflare Pages (site)

- [ ] *Workers & Pages → Create → Pages → Connect to Git*.
- [ ] **Build command**: vazio · **Build output directory** / root: a pasta `client`
      (ex.: `sjcampos-marcenaria/client`).
- [ ] Antes do deploy, editar com a URL real do Render:
  - [ ] `client/js/config.js` → `API_PRODUCAO`
  - [ ] `client/_headers` → `connect-src` (troque `https://sjcampos-api.onrender.com`)
  - [ ] `client/js/config.js` → `EMPRESA.whatsapp` e `EMPRESA.telefone` (ativam o botão flutuante e o "Agilizar pelo WhatsApp")
  - [ ] `client/js/config.js` → `EMPRESA.email` e `EMPRESA.cnpj` (aparecem na Política de Privacidade como canal do titular)
  - [ ] `client/js/config.js` → `TURNSTILE_PRODUCAO` (Site Key do passo 3)
  - [ ] `client/_headers` já libera `challenges.cloudflare.com` para o Turnstile
- [ ] Voltar ao Render e definir `CORS_ORIGIN` com o endereço do site
      (ex.: `https://sjcampos.pages.dev`, ou o domínio próprio). Se usar os dois, separe por vírgula.

### 6. Cloudflare WAF (restringir envios ao Brasil)

Disponível quando o domínio está na Cloudflare e usa o proxy (nuvem laranja). Em
*Security → WAF → Custom rules → Create rule*:

- [ ] **Nome**: `Bloquear fora do Brasil`
- [ ] **Expression** (editor): `(ip.src.country ne "BR")`
- [ ] **Action**: `Managed Challenge` (recomendado) ou `Block`
- [ ] Para atingir **a API**, ela precisa passar pela Cloudflare: use um subdomínio próprio
      (ex.: `api.seudominio.com.br`) apontando para o Render com a nuvem laranja ligada, e
      ajuste `TRUST_PROXY=2`, `API_PRODUCAO`, `connect-src` e `CORS_ORIGIN`. Ajuste também o SSL/TLS da
      Cloudflare para *Full (strict)*.
- [ ] Opcional: regra de *Rate limiting* extra em `/api/orcamentos`.

> A regra em `*.pages.dev` ou em `*.onrender.com` não funciona: esses domínios não pertencem
> à sua conta Cloudflare.

### 7. Testes finais

- [ ] Abrir o site, enviar um pedido e conferir: mensagem de sucesso, e-mail recebido e botão "Agilizar pelo WhatsApp".
- [ ] Tentar enviar sem marcar a Política de Privacidade (deve ser recusado) e abrir `/privacidade` pelo link do formulário e do rodapé.
- [ ] Simular falha de e-mail (ex.: `RESEND_API_KEY` errada num teste): o pedido deve aparecer em `/api/orcamentos/pendentes-email`, com `[ALERTA_EMAIL_FALHOU]` nos logs do Render e aviso no webhook.
- [ ] `curl -i https://SUA-API/api/orcamentos` sem token deve retornar **401**.
- [ ] Conferir os cabeçalhos em <https://securityheaders.com> (site e API).

## Segurança implementada

- **SQL Injection**: driver `pg` com consultas exclusivamente parametrizadas (`$1, $2...`),
  além de `CHECK` de tamanho nas colunas.
- **XSS / injeção de script**: validação com Zod em modo estrito (`.strict()`), limite por campo,
  remoção de tags, `javascript:`, `onerror=` e similares antes de salvar, escape de HTML no e-mail
  e `textContent` no navegador (sem `innerHTML`; há teste que impede a volta dele).
- **Cabeçalhos**: Helmet (CSP, HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy`),
  `X-Powered-By` removido, `_headers` com CSP no Cloudflare Pages.
- **CORS**: apenas `CORS_ORIGIN`; requisições de outras origens recebem `403`.
- **Dados de clientes**: `GET /api/orcamentos` exige `Authorization: Bearer <ADMIN_API_TOKEN>`
  (comparação em tempo constante, limite de tentativas erradas, sem cache, `noindex`).
  O `robots.txt` apenas orienta buscadores; **a proteção real é o token**.
- **Abuso**: 60 requisições/15 min por IP na API, **5 pedidos/30 min por IP** no envio,
  corpo máximo de 16 KB, campo *honeypot* (`website`) descartado sem salvar nem enviar e-mail e
  **Cloudflare Turnstile** validado no servidor (se a Cloudflare estiver fora do ar, o envio é recusado com aviso para usar o WhatsApp).
- **LGPD**: consentimento obrigatório (`aceite_privacidade`, validado no servidor) com data e hora gravadas em `consentimento_em`; Política de Privacidade em `client/privacidade.html`.
- **Falha de e-mail**: a coluna `email_enviado` só vira `TRUE` quando o Resend confirma. Em falha: log `[ALERTA_EMAIL_FALHOU]` com o ID, webhook opcional e listagem em `/api/orcamentos/pendentes-email`.
- **Segredos**: `.env` fora do Git; `.env.example` sem valores reais; o log nunca imprime `DATABASE_URL`, tokens nem dados do cliente.

### Limitações conhecidas

- Os limites de requisição ficam na memória do processo: valem para uma única instância do Render.
  Com várias instâncias, use um armazenamento compartilhado (ex.: Redis).
- **Retenção (LGPD):** a política promete guardar os pedidos por até 12 meses, mas a exclusão **não é automática**.
  Rode periodicamente `DELETE FROM orcamentos WHERE criado_em < now() - interval '12 months';` no console SQL do Neon
  (e atenda pedidos de exclusão com `DELETE FROM orcamentos WHERE email = '...'`).
- O texto de `privacidade.html` é um modelo objetivo. Peça a revisão de um advogado ou de um responsável por LGPD antes de publicar.
- Ao atualizar um banco que já tinha pedidos, as novas colunas são criadas sozinhas, mas os pedidos antigos aparecem como "e-mail pendente".
  Marque-os com `UPDATE orcamentos SET email_enviado = TRUE WHERE id <= N;`.
- Faça backup do banco (o Neon mantém histórico de restauração conforme o plano).

## Personalização antes de publicar

- [ ] `client/js/config.js`: anos de experiência (selo), telefone, WhatsApp, e-mail e endereço.
- [ ] `client/assets/img/`: trocar as ilustrações provisórias por fotos reais, mantendo os nomes.
- [ ] `client/index.html`: revisar textos, serviços e etapas.
- [ ] Valores aceitos em `ambiente`: `server/src/utils/validar.js` (atualize também o `<select>` do `index.html`).

## Créditos

Fontes Playfair Display e Plus Jakarta Sans (SIL OFL) e ícones Lucide (ISC),
incluídos localmente com suas licenças.
