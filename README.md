# JHÔNATA SENSI — KEY MANAGER

Servidor e painel administrativo do sistema oficial de KEYs do **Jhônata Sensi**. Projeto independente do app: o app só conversa com a API `/api/app/*`.

- **Servidor:** Node.js ≥ 22.13, sem dependências (`node:sqlite`, `crypto`, `http`). Banco SQLite persistente.
- **Painel:** `/` — login, dashboard, gerador de KEYs, KEYs, usuários, histórico, ajustes.
- **Validação só no servidor.** Nenhuma senha, KEY ou regra no JavaScript público.

## Rodar
```bash
cp .env.example .env      # preencha ADMIN_PASSWORD (e, em produção, SECRET e APP_ORIGINS)
export $(grep -v '^#' .env | xargs)
npm start                 # http://localhost:3000
```
Na primeira subida, se ainda não existe administrador, ele é criado a partir de `ADMIN_PASSWORD` e guardado **como hash scrypt**. Depois disso a variável é ignorada: troque a senha em **Ajustes** e remova-a do ambiente.

## Variáveis (segredos ficam no ambiente, nunca no código)
| Variável | Para quê |
|---|---|
| `ADMIN_PASSWORD` | senha inicial do admin (uma vez; mín. 8 caracteres) |
| `SECRET` | 32+ caracteres; protege as KEYs no banco (HMAC + AES-256-GCM). Vazio = gera em `DATA_DIR/secret.key` |
| `DATA_DIR` | pasta do banco `keymanager.db` e do segredo (use disco persistente) |
| `APP_ORIGINS` | origens do app liberadas por CORS, separadas por vírgula |
| `NODE_ENV=production` | HTTPS obrigatório, cookie `Secure`, HSTS |
| `TRUST_PROXY=1` | atrás de proxy (Render, Fly, Railway, Nginx) |
| `PORT` | porta (padrão 3000) |

## Banco de dados
SQLite em `DATA_DIR/keymanager.db` (WAL). Tabelas: `admin`, `sessions`, `accounts`, `keys`, `key_events`, `admin_log`, `account_data`. Faça backup copiando a pasta `DATA_DIR` inteira (banco **e** `secret.key`).

## Hospedar
GitHub Pages **não** serve (não roda Node). Opções:
- **Grátis: Cloudflare Workers + D1** — passo a passo em [`docs/CLOUDFLARE.md`](docs/CLOUDFLARE.md) (código em `worker/`; deploy ainda não testado na Cloudflare real).
- Render (`render.yaml`/`Dockerfile`), Fly.io, Railway ou VPS rodando `server/` (precisa de **HTTPS** e **disco persistente** em `DATA_DIR`).

## Ligar ao app
Painel → **Ajustes → Conectar o aplicativo** mostra o endereço. No app: **Minha KEY → Servidor de KEYs**. Detalhes no repositório do app: `docs/KEY-INTEGRACAO.md`.

## KEYs
Formato `JSEN-XXXX-XXXX-XXXX-XXXX` (100 bits aleatórios via `crypto.randomInt`). No banco ficam só o HMAC (para conferir), uma cópia cifrada (o admin pode revelar; fica no log) e os 4 últimos caracteres. Cada KEY serve a uma conta. Dias contam a partir da ativação; renovar **soma** ao vencimento atual; permanente nunca expira.

## Segurança implementada
scrypt para a senha · sessão com token aleatório (hash no banco), cookie HttpOnly/SameSite=Strict/Secure · bloqueio por força bruta (login, ativação, recuperação, cadastro) · exigência de `X-Requested-With` + JSON nas mutações · rotas admin protegidas · log de ações do admin · CORS só para origens listadas · CSP e cabeçalhos de segurança no painel · segredo do aparelho guardado como hash · código de recuperação guardado como HMAC.

## Testes
```bash
npm test                                   # 46 testes de integração (servidor HTTP real, relógio controlado)
npm run test:worker                        # os mesmos 46 testes contra o Worker (D1 simulado)
PLAYWRIGHT_PATH=... node tests/e2e-panel.js # painel em Chrome headless
```
O teste app ↔ servidor fica no repositório do app: `tests/e2e-key.js`.

## Limites
Revelar KEY exige o `SECRET`; perdeu, as KEYs antigas continuam válidas mas não podem ser exibidas. Um app web estático pode ser alterado por quem controla o aparelho; o controle real é o status no servidor.

## 2.0 — painel novo, aparelhos por KEY e perfis

- **Painel redesenhado** (login, dashboard com gráficos, gerar KEY, central de KEYs, usuários, renovações, histórico em linha do tempo, configurações), responsivo.
- **Limite de dispositivos por KEY** (1 a 20), controlado no servidor com identificador de instalação (`X-Install-Id`, aleatório e persistente no app). O painel lista os aparelhos, desvincula e altera o limite; tudo vai ao histórico.
- **Perfil do usuário** (nome + foto) criado junto com a KEY ou editado depois; chega ao app por consulta ao servidor. Upload validado (PNG/JPEG/WebP, assinatura do arquivo, até 200 KB; o painel reduz a foto para 256 px).
- **Estatísticas** reais enviadas pelo app e exibidas no painel.
- Nova versão roda no **Cloudflare Worker** (`worker/`). O servidor Node em `server/` é a versão 1.x e **não** tem aparelhos/perfis; use o Worker.
- Testes: `npm test` (Worker: 46 + 15 testes) e `node tests/e2e-panel.js` (Chrome headless).
