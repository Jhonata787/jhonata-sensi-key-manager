# Hospedar de graça no Cloudflare (Workers + D1)

Plano grátis, sem cartão, com HTTPS e banco que **não some**. O mesmo código do painel e da API roda no Worker (`worker/`). O servidor Node (`server/`) continua existindo para VPS/Docker.

> Status: o código do Worker passa nos mesmos 46 testes do servidor Node, com o D1 simulado localmente. **O deploy na Cloudflare em si não foi testado** (não há acesso à Cloudflare no ambiente onde foi escrito). Se algum passo abaixo falhar, o erro aparece no painel da Cloudflare e dá para corrigir sem mexer na lógica.

## Opção A — pelo site da Cloudflare (sem instalar nada)
1. Crie a conta em dash.cloudflare.com (grátis).
2. **Workers & Pages → Create → Import a repository** → conecte o GitHub e escolha `jhonata-sensi-key-manager`.
3. Deixe *Build command* vazio e *Deploy command* `npx wrangler deploy`. Clique em **Deploy**.
4. Banco: **Storage & Databases → D1 → Create database** com o nome `jhonata-sensi-keys`. Depois, no Worker → **Settings → Bindings → Add → D1 database**, nome da variável `DB`, e selecione o banco. (Se o deploy já criou o banco sozinho, pule.)
5. Worker → **Settings → Variables and Secrets** → adicione como **Secret**:
   - `ADMIN_PASSWORD` — senha inicial do painel (8+ caracteres)
   - `SECRET` — 32+ caracteres aleatórios (anote num lugar seguro: sem ele não dá para revelar KEYs já geradas)
6. Em `wrangler.jsonc`, ajuste `APP_ORIGINS` para o endereço do app (ex.: `https://jhonata787.github.io`) e faça commit; a Cloudflare reimplanta sozinha.
7. Abra o endereço `https://jhonata-sensi-key-manager.<sua-conta>.workers.dev`, entre com a senha e **troque-a em Ajustes**. O esquema do banco é criado sozinho no primeiro acesso.

## Opção B — pelo terminal
```bash
npm i -g wrangler && wrangler login
wrangler d1 create jhonata-sensi-keys      # copie o database_id para wrangler.jsonc ("database_id": "...")
wrangler secret put ADMIN_PASSWORD
wrangler secret put SECRET
wrangler deploy
```

## Ligar o app
No app: **Minha KEY → Servidor de KEYs** → `https://jhonata-sensi-key-manager.<sua-conta>.workers.dev/api/app` → Salvar → Testar conexão.

## Diferenças em relação ao servidor Node
- Senha do admin com PBKDF2-SHA256 (100 mil iterações, limite do Workers) em vez de scrypt.
- Limite de tentativas (login, ativação, recuperação) guardado no D1.
- D1 não tem transação interativa: a única corrida crítica (duas contas ativando a mesma KEY ao mesmo tempo) é resolvida por um UPDATE condicional atômico; as demais operações são sequenciais.
- Limites do plano grátis (confira na Cloudflare): ~100 mil requisições/dia e 5 GB no D1, muito acima do necessário para este sistema. O progresso salvo por conta tem teto de ~2 MB.
