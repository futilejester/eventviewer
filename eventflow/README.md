# ⬡ EventFlow

A real-time event monitoring dashboard. Other applications send events to it through a REST API, and you see them appear live in a feed.

![Dashboard preview](https://placehold.co/900x500/09090b/f59e0b?text=EventFlow+Dashboard)

---

## Architecture

| Layer | Technology | Why |
|-------|-----------|-----|
| Database | **Supabase** (Postgres) | Always-on cloud DB + built-in real-time websockets |
| API | **Next.js** API Routes | Serverless, deploys free to Vercel |
| Dashboard | **Next.js** (React) | Real-time updates via Supabase subscription |

---

## Setup (15 minutes)

### Step 1 — Supabase project

1. Go to [supabase.com](https://supabase.com) → **New project**
2. Give it a name and a database password (save the password!) - $=gW/G_#Mns0z(&>bs8+B4~=
3. Wait ~2 minutes for the project to spin up

### Step 2 — Create the database tables

1. In your Supabase project, go to **SQL Editor** (left sidebar)
2. Paste the contents of `supabase/schema.sql` and click **Run**
3. You should see `projects` and `events` tables appear in **Table Editor**

### Step 3 — Enable Realtime

1. Go to **Database** → **Replication** in the Supabase sidebar
2. Under "Tables in public schema", toggle **events** to **ON**

### Step 4 — Get your Supabase keys

Go to **Project Settings** → **API**. You need three values:

- **Project URL** → `NEXT_PUBLIC_SUPABASE_URL` 

https://ertgslnrhkfdfyquztmn.supabase.co

- **anon / public key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY` 

eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVydGdzbG5yaGtmZGZ5cXV6dG1uIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI5NzE5NjIsImV4cCI6MjA4ODU0Nzk2Mn0.zfVtmCzmt1O6uIg8wagVTJj6483RVoxtbONSmZYetPo

- **service_role / secret key** → `SUPABASE_SERVICE_ROLE_KEY`

eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVydGdzbG5yaGtmZGZ5cXV6dG1uIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3Mjk3MTk2MiwiZXhwIjoyMDg4NTQ3OTYyfQ.-iFynea1i6rftrO_u22-x-4gifcuBWl_oWGRRaGm-iY

### Step 5 — Configure environment variables

```bash
cp .env.example .env.local
```

Edit `.env.local` and paste in the three values from above.

### Step 6 — Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Click **+** to create a project and get your API key.

ef_59ca504fb5617fcea2de6abaaa86affb6b7b51e44cfc02db

---

## Deploy to Vercel (so the API is always on)

```bash
npm install -g vercel
vercel
```
Production: https://dashboard-igrw8xi2o-bennrobbo-7084s-projects.vercel.app
Inspect: https://vercel.com/bennrobbo-7084s-projects/dashboard/8GwwgTV2deY3jNYYG2MS4Xj4B5Bp


Follow the prompts. When asked about environment variables, add the same three Supabase values. After deployment you'll get a URL like `https://eventflow-abc123.vercel.app`.

Your API endpoint is then: `https://eventflow-abc123.vercel.app/api/events`

https://dashboard-igrw8xi2o-bennrobbo-7084s-projects.vercel.app/api/events

Production: https://dashboard-dg01ou5e5-bennrobbo-7084s-projects.vercel.app
Aliased: https://dashboard-ashen-ten-je6xgjretw.vercel.app

Inspect: https://vercel.com/bennrobbo-7084s-projects/dashboard/AXn8d866dm72umAXaLTUMVboX5Er 
Production: https://dashboard-a69wt14vv-bennrobbo-7084s-projects.vercel.app 
Production: https://dashboard-a69wt14vv-bennrobbo-7084s-projects.vercel.app 
Aliased: https://dashboard-ashen-ten-je6xgjretw.vercel.app

---

## API Reference

### `POST /api/events`

Send an event to the dashboard.

**Authentication:** Pass your API key in the `X-Api-Key` header.

**Request body:**

```json
{
  "channel": "deploys",
  "title": "v1.2.0 deployed to production",
  "description": "Deployed in 42s. 3 services updated.",
  "emoji": "🚀",
  "tags": ["production", "backend"]
}
```

| Field | Type | Required |
|-------|------|----------|
| `channel` | string | ✅ |
| `title` | string | ✅ |
| `description` | string | — |
| `emoji` | string | — |
| `tags` | string[] | — |

**Response:**

```json
{ "ok": true, "event": { "id": "...", "created_at": "..." } }
```

---

## Usage Examples

### curl

```bash
curl -X POST https://your-app.vercel.app/api/events \
  -H "Content-Type: application/json" \
  -H "X-Api-Key: ef_your_api_key_here" \
  -d '{
    "channel": "orders",
    "title": "New order #1042",
    "description": "£49.99 from london@example.com",
    "emoji": "🛒",
    "tags": ["uk", "standard"]
  }'
```

### Python

```python
import httpx

httpx.post(
    "https://your-app.vercel.app/api/events",
    headers={"X-Api-Key": "ef_your_api_key_here"},
    json={
        "channel": "signups",
        "title": "New user registered",
        "emoji": "👤",
        "tags": ["free-tier"],
    },
)
```

### GitHub Actions (after a deploy)

```yaml
- name: Notify EventFlow
  run: |
    curl -X POST ${{ secrets.EVENTFLOW_URL }}/api/events \
      -H "X-Api-Key: ${{ secrets.EVENTFLOW_KEY }}" \
      -H "Content-Type: application/json" \
      -d "{\"channel\":\"deploys\",\"title\":\"Deployed ${{ github.ref_name }}\",\"emoji\":\"🚀\"}"
```

### Node.js / JavaScript

```js
await fetch("https://your-app.vercel.app/api/events", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Api-Key": "ef_your_api_key_here",
  },
  body: JSON.stringify({
    channel: "payments",
    title: "Payment received",
    description: `$${amount} from ${email}`,
    emoji: "💳",
  }),
});
```

---

## Project structure

```
eventflow/
├── app/
│   ├── api/
│   │   ├── events/route.ts      ← POST /api/events
│   │   └── projects/route.ts    ← GET/POST /api/projects
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                 ← Dashboard UI
├── lib/
│   └── supabase.ts              ← Supabase client + types
├── supabase/
│   └── schema.sql               ← Run this in Supabase SQL Editor
├── .env.example
└── README.md
```
