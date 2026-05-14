# DFIMS — Rondes IE APTIV M7N

Web app for industrial control rounds, backed by MongoDB Atlas, hosted on Netlify (free tier).

---

## Architecture

```
Browser (index.html)
    │  DB.setItem / DB.getItem  (in-memory cache → async sync)
    ▼
Netlify Function  (netlify/functions/storage.js)
    │  mongodb Node.js driver
    ▼
MongoDB Atlas  (free M0 cluster)
```

Data is kept in-memory in the browser for instant UI response.  
Every write is asynchronously persisted to MongoDB.  
On login, all data is fetched fresh from MongoDB — so all devices share the same data.

---

## Step 1 — Create a MongoDB Atlas account (free)

1. Go to https://www.mongodb.com/cloud/atlas/register
2. Create a **free M0 cluster** (shared, always free)
3. Under **Database Access** → add a database user with a strong password
4. Under **Network Access** → add `0.0.0.0/0` (allow all IPs — needed for Netlify Functions)
5. Under **Connect** → choose **Drivers** → Node.js → copy the connection string

It looks like:
```
mongodb+srv://youruser:yourpassword@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority
```

---

## Step 2 — Deploy to Netlify

### Option A: Drag & Drop (simplest)

1. Go to https://app.netlify.com
2. Click **Add new site → Deploy manually**
3. Drag the entire `DFIMS/` folder into the deploy area
4. Wait for deploy to finish

### Option B: GitHub (recommended for updates)

1. Push this folder to a GitHub repository
2. In Netlify: **Add new site → Import from Git**
3. Select your repo, keep build settings as-is (no build command needed)

---

## Step 3 — Set environment variables in Netlify

In Netlify dashboard → **Site configuration → Environment variables** → **Add a variable**:

| Key | Value |
|-----|-------|
| `MONGODB_URI` | `mongodb+srv://youruser:yourpassword@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority` |
| `MONGODB_DB` | `dfims` *(optional, default is `dfims`)* |

Then **trigger a new deploy** (Deploys → Trigger deploy → Deploy site).

---

## Step 4 — Test locally (optional)

```bash
# Install dependencies
npm install

# Install Netlify CLI
npm install -g netlify-cli

# Create local .env file
copy .env.example .env
# Edit .env and fill in your MONGODB_URI

# Start local dev server
netlify dev
```

Open http://localhost:8888

---

## Data model

All data is stored in MongoDB collection `storage`:

```json
{
  "site":      "M7N",
  "key":       "rnd_sessions",
  "value":     [...],
  "updatedAt": "2024-01-15T10:30:00.000Z"
}
```

### Keys used

| Key | Purpose |
|-----|---------|
| `rnd_technicians` | Technician list (managed by manager) |
| `rnd_S` | Current round state |
| `rnd_sessions` | Completed session history |
| `rnd_daily_history` | Daily performance chart data |
| `rnd_custom_tasks` | Custom tasks added by manager |
| `rnd_inbox` | Message inbox |
| `rnd_live_tech_data` | Live technician data (manager dashboard) |
| `M7N_BACKUP` | Auto-backup snapshot |

---

## Multi-device sync

- **Technician** writes data → synced to MongoDB within ~800ms
- **Manager dashboard** fetches fresh data from MongoDB every 2 seconds
- All devices see the same data after one refresh cycle

---

## Security notes

- The app uses password + PIN authentication (no JWT/session cookies)
- MongoDB URI is stored only in Netlify environment variables (never in code)
- API endpoint does not restrict by site name — add auth middleware if deploying publicly
- For production use, consider adding an API key header check in `netlify/functions/storage.js`
