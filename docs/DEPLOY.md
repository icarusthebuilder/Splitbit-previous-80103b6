# Deploying Splitbit

Netlify serves the web assets. One Node process on the Linux VPS serves the dynamic HTML, API and collector. That process serves the site, the `/api/v1` routes and the share cards, and runs the data collector, all on a local SQLite file. Its configuration and its database live only on the server.

```
                      VPS
 internet ──443──▶ nginx (TLS, Let's Encrypt) ──▶ 127.0.0.1:8870  splitbit.service (systemd)
                                                    ├─ site + API (Nuxt / Nitro)
                                                    ├─ collector jobs (CoinGecko API)
                                                    ├─ SQLite /opt/splitbit/shared/data/splitbit.db
                                                    └─ Memo commit of each report (Solana mainnet)
```

## 1. Layout

```
/opt/splitbit/
  releases/<id>/      one folder per release (the repository plus node_modules and the build)
  current -> releases/<id>
  shared/data/        splitbit.db (kept across releases)
  config/splitbit.env configuration and secrets (root:splitbit, mode 0640)
```

The service runs as a dedicated system user `splitbit` with no login shell.

```bash
sudo useradd --system --home /opt/splitbit --shell /usr/sbin/nologin splitbit
sudo install -d -o splitbit -g splitbit -m 0750 /opt/splitbit /opt/splitbit/releases /opt/splitbit/shared /opt/splitbit/shared/data
sudo install -d -o root -g splitbit -m 0750 /opt/splitbit/config
```

## 2. Configuration (`/opt/splitbit/config/splitbit.env`)

| Variable | Value |
|---|---|
| `APP_ENV` | `production` |
| `HOST` / `PORT` | `127.0.0.1` / `8870` (nginx is the only public entry) |
| `TRUST_PROXY` | `true` |
| `JOBS_ENABLED` | `true` (this process is the collector) |
| `DATABASE_URL` | `file:/opt/splitbit/shared/data/splitbit.db` |
| `COINGECKO_API_KEY` | the Analyst key (secret) |
| `SOLANA_CLUSTER` | `mainnet` |
| `MEMO_SECRET_KEY` | secret key of the dedicated Memo wallet (secret, never a personal wallet) |
| `PUBLIC_URL` | the final public URL, e.g. `https://splitbit.xyz` |

Only one process may hold the Memo key. Keep `MEMO_ENABLED=false` until the canonical site has been verified. Deploy the same build to both hosts. Set `SPLITBIT_API_ORIGIN` to the public HTTPS origin of the VPS without a trailing slash, run `node apps/app/scripts/netlify.mjs` after building, then publish only `apps/app/dist` to the Splitbit Netlify project. Never supply collector secrets to Netlify. Check that the public API, deep links, static assets and share metadata all work.

Use the canonical HTTPS origin without a trailing slash as `PUBLIC_URL`. Back up SQLite using its online backup API. With the VPS service environment loaded and Memo disabled, run these commands from the release's apps/app folder.

```bash
node --import tsx scripts/publish-links.ts
node --import tsx scripts/publish-links.ts --apply
```

The second command updates only uncommitted local links and hashes inside one transaction. Check the public reports, then enable `MEMO_ENABLED=true` and restart the service. Each transaction checks the cluster, fee, balance and simulation before submission. Monitor commitReports and verify each hash on Solscan. Disable Memo before rolling back. Older releases may ignore the flag, so remove the signing key from their environment before starting them.

## 3. Release

Install dependencies on the server, so native modules (`@libsql`, `@resvg`) match Linux. Build on a development machine: the Nuxt build needs more than 1 GB of memory, too much for a small shared VPS.

```bash
# on the development machine
npm ci && npm run build
tar -czf output.tar.gz -C apps/app ./.output            # the build
# (the repository itself, without node_modules, .env, data and .git, goes in splitbit.tar.gz)

# on the server
ID=$(date -u +%Y%m%d%H%M)
sudo -u splitbit mkdir /opt/splitbit/releases/$ID
sudo tar -xzf splitbit.tar.gz -C /opt/splitbit/releases/$ID
sudo tar -xzf output.tar.gz -C /opt/splitbit/releases/$ID/apps/app
sudo chown -R splitbit:splitbit /opt/splitbit/releases/$ID
sudo -u splitbit bash -c "cd /opt/splitbit/releases/$ID && npm ci"
sudo ln -sfn /opt/splitbit/releases/$ID /opt/splitbit/current
sudo systemctl restart splitbit
```

The build's own `node_modules` holds the pure-JS packages; platform-specific binaries are resolved from the server's `npm ci` install. Remove `*-win32-*` or `*-darwin-*` folders from `.output/server/node_modules` before packing.

To roll back, point `current` at the previous release and restart.

## 4. Service (`/etc/systemd/system/splitbit.service`)

```ini
[Unit]
Description=Splitbit: daily profit attribution for Solana launches (site, API and collector, 127.0.0.1:8870)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=splitbit
Group=splitbit
WorkingDirectory=/opt/splitbit/current/apps/app
EnvironmentFile=/opt/splitbit/config/splitbit.env
Environment=TZ=UTC NODE_ENV=production
ExecStart=/usr/bin/node .output/server/index.mjs
Restart=always
RestartSec=5
MemoryMax=450M
CPUQuota=80%
UMask=0027
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload && sudo systemctl enable --now splitbit
journalctl -u splitbit -f
```

## 5. nginx and TLS

`/etc/nginx/sites-available/splitbit` (enable it with a symlink in `sites-enabled`):

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name splitbit.xyz;
    server_tokens off;
    location ^~ /.well-known/acme-challenge/ { root /var/www/letsencrypt; default_type text/plain; try_files $uri =404; }
    location / { return 301 https://$host$request_uri; }
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name splitbit.xyz;
    ssl_certificate /etc/letsencrypt/live/splitbit.xyz/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/splitbit.xyz/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    include snippets/splitbit-site.conf;
}
```

`/etc/nginx/snippets/splitbit-site.conf`:

```nginx
server_tokens off;
client_max_body_size 64k;
access_log off;
error_log /var/log/nginx/splitbit.error.log warn;

add_header X-Content-Type-Options nosniff always;
add_header Referrer-Policy strict-origin-when-cross-origin always;

proxy_http_version 1.1;
proxy_set_header Host $host;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_read_timeout 60s;
proxy_hide_header X-Powered-By;

location / { proxy_pass http://127.0.0.1:8870; }
```

Issue the certificate first through the port-80 block, then enable the 443 block:

```bash
sudo certbot certonly --webroot -w /var/www/letsencrypt -d splitbit.xyz
sudo nginx -t && sudo systemctl reload nginx
```

## 6. Check after deploying

| Check | Expect |
|---|---|
| `systemctl status splitbit` | `active (running)` |
| `/api/v1/health/ready` | `200` |
| `/api/v1/status` | every job `lastOk: true` |
| `/api/v1/reports/latest` | `200` with the newest report |
| `/api/v1/og/latest.png` | a PNG share card |
| `/r/<date>` | page source contains `og:image` |
| `/`, `/launchpads`, `/stand`, `/t/<mint>`, `/methodology` | pages load; "Powered by CoinGecko API" appears once in the footer |
| `npm run health` (as `splitbit`, with the env file) | launches per hour, queue, job errors, Memo wallet balance, credits left |

## Optional: separate site and collector

The collector can also copy the published data to an online libSQL database (Turso) every 15 minutes: set `SYNC_DATABASE_URL` and `SYNC_DATABASE_AUTH_TOKEN` on the collector, and run a second, key-less copy of the app elsewhere with `DATABASE_URL`/`DATABASE_AUTH_TOKEN` pointing at that database and `JOBS_ENABLED=false`. Only derived data is copied (reports, scores, measured tokens, wallet roles), never raw CoinGecko responses or early trades.

## Data policy

Only derived data is published, never raw CoinGecko responses. The API has no bulk export, so it is not a data resale service. The CoinGecko key and the Memo wallet key exist only in the server's env file.
