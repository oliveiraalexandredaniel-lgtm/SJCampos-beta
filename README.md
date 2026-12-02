# SJCampos Marcenaria — Landing Page (Beta)

Landing page institucional com captação de orçamentos.
Front-end em HTML, CSS e JavaScript modular (sem build); back-end em Node.js + Express.

## Requisitos

- Node.js 20.12 ou superior (recomendado: 22 LTS)
- npm

## Instalação e execução

```bash
npm install          # instala também as dependências de /server
npm start            # sobe a API e o site na mesma porta
```

Abra <http://localhost:3000>.

Não abra o `index.html` direto pelo explorador de arquivos: os módulos JavaScript,
os ícones e a API precisam do servidor.

| Comando       | O que faz                                      |
|---------------|------------------------------------------------|
| `npm start`   | Inicia o servidor                              |
| `npm run dev` | Reinicia o servidor ao salvar arquivos         |
| `npm test`    | Testa a API com SQLite e com arquivo JSON      |

### Configuração (opcional)

```bash
cp server/.env.example server/.env      # Windows: copy server\.env.example server\.env
```

| Variável       | Padrão                  | Descrição                                   |
|----------------|-------------------------|---------------------------------------------|
| `PORT`         | `3000`                  | Porta HTTP                                  |
| `HOST`         | `127.0.0.1`             | Interface de rede (somente local)           |
| `CORS_ORIGINS` | localhost na porta usada | Origens autorizadas, separadas por vírgula |
| `DB_DRIVER`    | `auto`                  | `auto`, `sqlite` ou `json`                  |
| `DATA_DIR`     | `./data`                | Pasta dos dados, relativa a `/server`       |

Se mudar a porta, atualize também `CORS_ORIGINS`.

## Banco de dados

No modo `auto`, o servidor usa SQLite (`better-sqlite3`). Se o módulo não puder ser
instalado ou carregado (por exemplo, sem binário pronto nem compilador C++), usa
`server/data/orcamentos.json`. O driver ativo aparece no terminal ao iniciar.

Os dois arquivos são independentes: pedidos salvos em um não são migrados para o outro.

Para um banco relacional como PostgreSQL, crie um driver em `server/src/db/` com
`criar`, `listar` e `close`, e use `await` nas rotas.

## API

| Método | Rota              | Resposta                                          |
|--------|-------------------|---------------------------------------------------|
| POST   | `/api/orcamentos` | `201` com o protocolo, ou `400` com erros por campo |
| GET    | `/api/orcamentos` | Lista de pedidos, do mais novo ao mais antigo     |
| GET    | `/api/health`     | Estado do servidor e driver do banco              |

```bash
curl -X POST http://localhost:3000/api/orcamentos \
  -H "Content-Type: application/json" \
  -d '{"nome":"Maria","telefone":"(12) 99999-0000","email":"maria@exemplo.com","ambiente":"Cozinha Planejada","descricao":"Cozinha em L, 3,2 x 2,4 m"}'
```

Valores aceitos em `ambiente`: ver `server/src/utils/validar.js`.
Ao alterar a lista, atualize também o `<select>` em `client/index.html`.

## Personalização antes de publicar

- [ ] `client/js/config.js`: anos de experiência (selo), telefone, e-mail e endereço.
- [ ] `client/assets/img/`: trocar as **ilustrações provisórias** por fotos reais,
      mantendo os nomes. Sugestão: `hero.jpg` com 2200×1400 e as demais com 1200×900.
- [ ] `client/index.html`: revisar textos, serviços e etapas para refletir o que a empresa oferece.
- [ ] Logo: o monograma "SJ" é provisório (navbar, rodapé e `assets/favicon.svg`).

## Segurança — pendências da Beta

**Não publique na internet antes desta etapa.** `GET /api/orcamentos` expõe dados
pessoais e não exige autenticação; por isso o servidor escuta apenas em `127.0.0.1`.

Já existe: consultas SQL parametrizadas, limite de 20 KB no corpo, validação básica,
CORS restrito, exibição de mensagens como texto e apenas `/client` servido publicamente.

Falta: autenticação da listagem, rate limiting, Helmet/CSP, ocultação de headers,
schema estrito de validação, proteção anti-spam, HTTPS, logs, backup e política de
privacidade (LGPD).

## Créditos

Fontes Playfair Display e Plus Jakarta Sans (SIL OFL) e ícones Lucide (ISC),
incluídos localmente com suas licenças.
