# Bloc Sales CRM — Founding AI & Automation Developer Assignment

A real-time Sales CRM web application with intelligent lead management, automated Google Sheets ingestion, and smart round-robin lead assignment.

---

## 📸 Screenshots

### Dashboard
![Dashboard](docs/dashboard.png)

### Dashboard — State Breakdown & Caller Workload
![Dashboard Bottom](docs/dashboard_bottom.png)

### Leads Table
![Leads](docs/leads.png)

### Sales Callers Management
![Callers](docs/callers.png)

### Edit Caller Modal
![Edit Modal](docs/edit_modal.png)

---

## 🔄 Automation Workflow

![Automation Workflow Diagram](docs/automation_workflow.png)

### How Automation Is Triggered

There are **three ways** leads enter the system:

#### 1. Google Sheets Auto-Sync (Polling)
```
Google Sheets → Backend polls every 30s → New rows detected → Insert to DB → Auto-assign → SSE push to UI
```
- The backend runs a **polling service** (`sheets-sync.js`) that calls the Google Sheets API every 30 seconds
- It reads all rows, maps columns intelligently (Name, Phone, Timestamp, Lead Source, City, State)
- Uses a **composite dedup key** (`row_index + phone + name`) to prevent duplicate imports
- Each new lead is immediately passed to the **Lead Assignment Engine**
- Connected browser clients receive **real-time SSE updates** and the UI refreshes instantly

#### 2. Webhook (n8n / Zapier / Make)
```
External Automation Tool → POST /api/webhook/lead → Insert to DB → Auto-assign → SSE push to UI
```
```bash
# Example webhook call from n8n/Zapier:
curl -X POST http://your-server/api/webhook/lead \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Doe",
    "phone": "9876543210",
    "lead_source": "Meta Forms",
    "city": "Mumbai",
    "state": "Maharashtra"
  }'
```
- Any automation platform can `POST` to `/api/webhook/lead`
- The lead is inserted, auto-assigned to a caller, and broadcast to all connected clients

#### 3. Manual Demo Data
```
Dashboard "Load Demo Data" button → POST /api/sync/demo → 15 sample leads inserted → Auto-assigned
```

### Automation Workflow (n8n Example)
To connect with n8n:
1. Create a new **Workflow** in n8n
2. Add a **Google Sheets Trigger** node → Configure to watch for new rows
3. Add an **HTTP Request** node → `POST` to `http://your-server:3001/api/webhook/lead`
4. Map fields: `name`, `phone`, `timestamp`, `lead_source`, `city`, `state`
5. Activate the workflow → Every new Google Sheets row triggers the webhook automatically

---

## 🧠 Development Logic — Smart Lead Assignment

### The Assignment Algorithm (Step-by-Step)

```
For each new lead:
  ┌─────────────────────────────────────────────────┐
  │ 1. Extract lead's STATE (e.g., "Maharashtra")   │
  │                                                  │
  │ 2. Query callers assigned to that state          │
  │    SELECT callers WHERE state = lead.state       │
  │                                                  │
  │ 3. IF state-specific callers exist:              │
  │    → Round Robin among them                      │
  │    → Get round_robin_index for "state:maha..."   │
  │    → Pick next caller in rotation                │
  │    → Check: daily_count < daily_lead_limit?      │
  │      ✅ Yes → ASSIGN lead to this caller         │
  │      ❌ No  → Skip, try next in rotation         │
  │                                                  │
  │ 4. IF no state callers OR all at capacity:       │
  │    → FALLBACK to Global Round Robin              │
  │    → Get round_robin_index for "_global_"        │
  │    → Rotate through ALL callers                  │
  │    → Check daily cap for each                    │
  │    → Assign to first available                   │
  │                                                  │
  │ 5. Update round_robin_state table                │
  │ 6. Broadcast SSE event to all clients            │
  └─────────────────────────────────────────────────┘
```

### Example with Test Data

**3 Callers Configured:**
| Caller | States | Daily Limit |
|--------|--------|-------------|
| Amit Kulkarni | Maharashtra | 5/day |
| Priya Menon | Karnataka, Kerala | 5/day |
| Rajesh Gupta | _(Global — no state restriction)_ | 5/day |

**15 Leads Assigned:**
| Lead | State | Assigned To | Why |
|------|-------|-------------|-----|
| Aarav Sharma | Maharashtra | **Amit** | State match: Maharashtra → Amit |
| Priya Patel | Gujarat | **Amit** | No Gujarat caller → Global RR → Amit's turn |
| Rahul Kumar | Karnataka | **Priya** | State match: Karnataka → Priya |
| Sneha Reddy | Telangana | **Priya** | No Telangana caller → Global RR → Priya's turn |
| Vikram Singh | Delhi | **Rajesh** | No Delhi caller → Global RR → Rajesh's turn |
| Anita Desai | Maharashtra | **Amit** | State match: Maharashtra → Amit (3rd lead) |
| Karthik Nair | Kerala | **Priya** | State match: Kerala → Priya |
| ... | ... | ... | Round robin continues... |

**Result:** Each caller gets exactly **5 leads** (daily cap enforced). All 15 leads assigned. 0 unassigned.

### Key Design Decisions

1. **State-First Routing**: Leads are first matched to callers by state for regional expertise
2. **Global Fallback**: If no state-specific caller exists, any caller can handle the lead
3. **Daily Cap Hard Limit**: Once a caller reaches their limit, they are skipped entirely
4. **Round Robin Persistence**: The rotation index is stored in the database, surviving server restarts
5. **Auto-Reassignment**: When callers are added/edited/deleted, unassigned leads are automatically reprocessed

---

## 🗄️ Database Structure

### Entity Relationship Diagram

```
┌──────────────────┐     ┌─────────────────────┐     ┌───────────────────┐
│     callers       │────<│  caller_languages    │     │  caller_states     │
│──────────────────│     │─────────────────────│     │───────────────────│
│ id (PK)          │     │ id (PK)             │     │ id (PK)           │
│ name             │     │ caller_id (FK)      │>────│ caller_id (FK)    │
│ role             │     │ language            │     │ state             │
│ daily_lead_limit │     └─────────────────────┘     └───────────────────┘
│ created_at       │
│ updated_at       │
└────────┬─────────┘
         │ 1:N
         │
┌────────┴─────────┐     ┌─────────────────────┐     ┌───────────────────┐
│      leads        │     │  round_robin_state   │     │     sync_log       │
│──────────────────│     │─────────────────────│     │───────────────────│
│ id (PK)          │     │ id (PK)             │     │ id (PK)           │
│ sheet_row_id (UQ)│     │ state_key (UQ)      │     │ synced_at         │
│ name             │     │ last_caller_index   │     │ rows_added        │
│ phone            │     └─────────────────────┘     │ status            │
│ timestamp        │                                  │ error_message     │
│ lead_source      │      state_key examples:         └───────────────────┘
│ city             │      • "_global_"
│ state            │      • "state:maharashtra"
│ metadata (JSON)  │      • "state:karnataka"
│ assigned_caller_id│
│ assigned_at      │
│ status           │
│ created_at       │
└──────────────────┘
```

### Table Details

| Table | Purpose | Key Fields |
|-------|---------|-----------|
| `callers` | Sales team members | name, role, daily_lead_limit |
| `caller_languages` | Languages each caller knows | caller_id → language (M:N) |
| `caller_states` | States each caller handles | caller_id → state (M:N) |
| `leads` | All ingested leads | name, phone, state, assigned_caller_id |
| `round_robin_state` | Tracks round robin rotation | state_key, last_caller_index |
| `sync_log` | Google Sheets sync history | synced_at, rows_added, status |

### Why SQLite?
- **Zero configuration** — no database server to install
- **Single file** — easy to backup, share, and deploy
- **Fast enough** — handles thousands of leads with sub-millisecond queries
- **ACID compliant** — data integrity guaranteed

---

## ⚙️ Setup Instructions

### Prerequisites
- **Node.js** v18+ (with npm)

### 1. Clone & Install

```bash
git clone <your-repo-url>
cd bloc-sales-crm

# Install server dependencies
cd server
npm install

# Install client dependencies
cd ../client
npm install
```

### 2. Configure Google Sheets (Optional — app works without it)

Create a `server/.env` file:

```env
# Google Sheets Configuration
GOOGLE_SHEETS_ID=your_google_sheet_id_here
GOOGLE_SERVICE_ACCOUNT_EMAIL=your-service-account@project.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYOUR_KEY_HERE\n-----END PRIVATE KEY-----"

# Server Configuration
PORT=3001
SYNC_INTERVAL_MS=30000
FRONTEND_URL=http://localhost:5173
```

**Google Sheets Setup Steps:**
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project → Enable **Google Sheets API**
3. Create a **Service Account** → Download JSON key
4. Copy `client_email` and `private_key` from the JSON to your `.env`
5. Share your Google Sheet with the `client_email` (Editor access)
6. Copy the Sheet ID from the URL: `https://docs.google.com/spreadsheets/d/{SHEET_ID}/edit`

**Required Sheet Columns:** Name | Phone | Timestamp | Lead Source | City | State

### 3. Run the Application

```bash
# Terminal 1: Start the backend
cd server
node index.js
# → Server runs at http://localhost:3001

# Terminal 2: Start the frontend
cd client
npm run dev
# → Frontend runs at http://localhost:5173
```

### 4. Quick Test (No Google Sheets Needed)

1. Open `http://localhost:5173`
2. Go to **Sales Callers** → Add 2-3 callers with different states
3. Click **"Load Demo Data"** on the Dashboard
4. Watch leads get auto-assigned in real-time!

---

## 🏗️ Architecture

```
┌──────────────────────────────────────────────────────┐
│                    Frontend (React + Vite)            │
│  ┌─────────┐  ┌──────────┐  ┌────────────────────┐   │
│  │Dashboard │  │Leads Page│  │Sales Callers Page  │   │
│  └─────────┘  └──────────┘  └────────────────────┘   │
│         ↑ SSE (real-time updates)                     │
├──────────────────────────────────────────────────────┤
│                 Backend (Express.js)                   │
│  ┌────────────────┐  ┌─────────────────────────┐      │
│  │  REST API       │  │  SSE Event Broadcaster  │     │
│  │  /api/leads     │  └─────────────────────────┘     │
│  │  /api/callers   │                                   │
│  │  /api/dashboard │  ┌─────────────────────────┐     │
│  │  /api/webhook   │  │  Lead Assignment Engine  │    │
│  └────────────────┘  │  (Round Robin + State)    │    │
│                       └─────────────────────────┘     │
├──────────────────────────────────────────────────────┤
│            Google Sheets Sync Service                 │
│  ┌─────────────────────────────────────────────┐      │
│  │  Polling (every 30s) / Webhook Receiver      │     │
│  │  → Parse rows → Insert to DB → Auto-Assign   │    │
│  └─────────────────────────────────────────────┘      │
├──────────────────────────────────────────────────────┤
│                  SQLite Database                       │
│  ┌────────┐ ┌────────────────┐ ┌──────────────────┐  │
│  │callers │ │caller_languages│ │  caller_states    │  │
│  └────────┘ └────────────────┘ └──────────────────┘  │
│  ┌────────┐ ┌────────────────┐ ┌──────────────────┐  │
│  │ leads  │ │round_robin_state│ │    sync_log      │  │
│  └────────┘ └────────────────┘ └──────────────────┘  │
└──────────────────────────────────────────────────────┘
```

---

## 📁 Project Structure

```
bloc-sales-crm/
├── server/
│   ├── index.js              # Express server entry + webhook + sync routes
│   ├── db.js                 # SQLite database (schema, queries, interface)
│   ├── routes/
│   │   ├── leads.js          # GET /api/leads, /api/leads/unassigned
│   │   ├── callers.js        # CRUD /api/callers (with auto-reassignment)
│   │   └── dashboard.js      # GET /api/dashboard/stats, /sync-logs
│   ├── services/
│   │   ├── lead-assignment.js # Smart Round Robin + State-based assignment
│   │   ├── sheets-sync.js    # Google Sheets API polling + demo data
│   │   └── sse.js            # Server-Sent Events broadcaster
│   ├── data/                 # SQLite DB file (auto-created, gitignored)
│   └── .env.example          # Environment variables template
├── client/
│   ├── src/
│   │   ├── App.jsx           # Main app (routing, SSE, toasts)
│   │   ├── index.css         # Full design system (dark theme)
│   │   ├── services/api.js   # API client with fetch wrapper
│   │   ├── hooks/useSSE.js   # Real-time SSE React hook
│   │   └── pages/
│   │       ├── DashboardPage.jsx  # Stats, charts, workload
│   │       ├── LeadsPage.jsx      # Table with search/filters
│   │       └── CallersPage.jsx    # CRUD with modal form
│   ├── vite.config.js        # Vite config with API proxy
│   └── index.html
├── docs/                     # Screenshots for README
├── README.md
└── .gitignore
```

---

## 📄 API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/leads` | Get all leads with assigned caller names |
| `GET` | `/api/leads/unassigned` | Get unassigned leads only |
| `POST` | `/api/leads/reassign` | Re-process all unassigned leads |
| `GET` | `/api/callers` | Get all callers with languages + states |
| `POST` | `/api/callers` | Create a new caller |
| `PUT` | `/api/callers/:id` | Update a caller (triggers reassignment) |
| `DELETE` | `/api/callers/:id` | Delete a caller |
| `GET` | `/api/dashboard/stats` | Dashboard statistics |
| `GET` | `/api/events` | SSE endpoint for real-time updates |
| `POST` | `/api/sync` | Trigger Google Sheets sync |
| `POST` | `/api/sync/demo` | Load 15 demo test leads |
| `POST` | `/api/webhook/lead` | Webhook for n8n/Zapier/Make |
| `GET` | `/api/health` | Health check with config status |

---

## 🔮 What I Would Improve With More Time

1. **Live Deployment**: Deploy to Railway/Render with a PostgreSQL database for production scalability
2. **n8n Workflow Screenshot**: Set up a full n8n instance with Google Sheets Trigger → Webhook pipeline and document the visual workflow
3. **Lead Status Workflow**: Add stages like "Contacted", "Interested", "Converted", "Lost" with drag-and-drop Kanban
4. **Caller Performance Metrics**: Track conversion rates, average response times, and daily performance per caller
5. **Google Sheets Webhook**: Replace polling with Google Apps Script triggers for true real-time sync (< 1s latency)
6. **Authentication & RBAC**: Login system with Admin / Manager / Caller roles and permissions
7. **Lead Reassignment UI**: Drag-and-drop manual reassignment and bulk operations
8. **WebSocket Upgrade**: Replace SSE with WebSocket for bidirectional communication
9. **Automated Testing**: Unit tests for round-robin logic, integration tests for the API
10. **Docker Compose**: One-command deployment with `docker compose up`
11. **Mobile Responsive**: Full mobile support for callers accessing the CRM on the go
12. **Duplicate Lead Detection**: Smart matching on phone + name to merge duplicate entries

---

## 🛠️ Tech Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| Frontend | React 19 + Vite 7 | Fast HMR, modern React with hooks |
| Routing | React Router v7 | Client-side SPA navigation |
| Backend | Node.js + Express.js | Lightweight, async, perfect for real-time |
| Database | SQLite (sql.js) | Zero-config, portable, ACID compliant |
| Real-Time | Server-Sent Events | Native browser support, auto-reconnect |
| Sheets API | Google Sheets API v4 | Direct server-to-sheets communication |
| Styling | Custom CSS Design System | Dark theme, glassmorphism, micro-animations |

---

Built with ❤️ for the Bloc Founding AI & Automation Developer Assignment.
