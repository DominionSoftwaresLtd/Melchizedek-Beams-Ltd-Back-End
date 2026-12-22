# Deploying Melchizedeck Beams

The site has two parts:

| Part | Repo | Recommended host |
|---|---|---|
| API (Express + MongoDB) | `Melchizedek-Beams-Ltd-Back-End` | **Render** (web service) |
| Website (React + Vite) | `Melchizedek-Beams-Ltd-Front-End` | **Vercel** (or Netlify) |
| Database | — | **MongoDB Atlas** (free M0 cluster is enough to start) |
| Uploaded images | — | **Cloudinary** (free tier) |

A single-VPS alternative is at the bottom.

---

## 1. MongoDB Atlas

1. Create a free cluster at <https://cloud.mongodb.com>.
2. **Database Access** → add a user with a long random password.
3. **Network Access** → allow `0.0.0.0/0` (Render's IPs change), or Render's static outbound IPs on paid plans.
4. **Connect → Drivers** → copy the connection string and add the database name:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/melchizedek_beams?retryWrites=true&w=majority`

## 2. Cloudinary (image uploads)

Render's disk is wiped on every deploy, so images uploaded from the admin dashboard must go to Cloudinary.
Sign up at <https://cloudinary.com>, open the dashboard and copy the **API environment variable**
(`cloudinary://KEY:SECRET@CLOUD_NAME`). That is your `CLOUDINARY_URL`.

## 3. API on Render

1. Push this repo to GitHub.
2. Render → **New → Blueprint** → pick the repo. `render.yaml` sets up the service and generates `JWT_SECRET`.
3. Fill in the prompted variables:

| Variable | Value |
|---|---|
| `MONGODB_URI` | Atlas string from step 1 |
| `FRONTEND_URL` | Your site origin(s), comma-separated, e.g. `https://melchizedeckbeams.co.ke,https://www.melchizedeckbeams.co.ke` (the first is used in email links) |
| `CLOUDINARY_URL` | From step 2 |
| `EMAIL_USER` / `EMAIL_PASSWORD` | Gmail address + an **App Password** (Google Account → Security → 2-Step Verification → App passwords) |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | The first admin account (password 10+ characters) |

> `NODE_ENV` **must** be `production` (the blueprint sets it). It enables strict CORS, hides internal errors and disables dev shortcuts.

4. After the first deploy, open the service **Shell** and create the admin + sample content **once**:
   ```bash
   npm run seed -- --force
   ```
   ⚠️ Seeding replaces programmes, articles, team, testimonials and gallery. Never run it again once real content exists.
   Then remove `ADMIN_PASSWORD` from the environment and sign in to change nothing else.
5. Check `https://<your-api>.onrender.com/api/health` returns `{"status":"OK"}`.
6. Optional: add a custom domain such as `api.melchizedeckbeams.co.ke` under **Settings → Custom Domains**.

> The Render **free** plan sleeps after 15 minutes idle (first request then takes ~30 s). Use **Starter** for a live ministry site.

## 4. Website on Vercel

See `DEPLOY.md` in the front-end repo. In short: import the repo, set
`VITE_API_URL=https://<your-api-domain>/api`, deploy, and add your domain.

## 5. After going live

- Sign in at `/admin/login`, then add real programmes, articles and gallery photos.
- Replace the `href="#"` social links in `src/components/layout/Footer.jsx` (front-end) with real profiles.
- Keep `DONATIONS_ENABLED=false` until a real Safaricom Daraja integration is in place.

---

## Alternative: one VPS (Ubuntu + Nginx + PM2)

```bash
# On the server
sudo apt install -y nginx nodejs npm && sudo npm i -g pm2
git clone <backend-repo> /srv/mb-api && cd /srv/mb-api
cp .env.example .env   # fill in values; NODE_ENV=production; CLOUDINARY_URL may stay empty (uploads go to ./uploads)
npm ci --omit=dev && npm run seed -- --force   # once only
pm2 start server.js --name mb-api && pm2 save && pm2 startup

git clone <frontend-repo> /srv/mb-web && cd /srv/mb-web
echo "VITE_API_URL=https://melchizedeckbeams.co.ke/api" > .env.production
npm ci && npm run build      # output in /srv/mb-web/dist
```

`/etc/nginx/sites-available/melchizedek`:

```nginx
server {
  server_name melchizedeckbeams.co.ke www.melchizedeckbeams.co.ke;
  root /srv/mb-web/dist;
  client_max_body_size 12m;

  location /api/     { proxy_pass http://127.0.0.1:5000; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }
  location /uploads/ { proxy_pass http://127.0.0.1:5000; }
  location /assets/  { expires 1y; add_header Cache-Control "public, immutable"; }
  location /         { try_files $uri /index.html; }
}
```

Then `sudo ln -s /etc/nginx/sites-available/melchizedek /etc/nginx/sites-enabled/ && sudo nginx -t && sudo systemctl reload nginx`
and add HTTPS with `sudo apt install certbot python3-certbot-nginx && sudo certbot --nginx`.
On a single domain, set `FRONTEND_URL=https://melchizedeckbeams.co.ke,https://www.melchizedeckbeams.co.ke`.
