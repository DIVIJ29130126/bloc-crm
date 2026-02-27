# Bloc Sales CRM — Founding AI & Automation Developer Assignment

A real-time Sales CRM web application with intelligent lead management, automated Google Sheets ingestion, and smart round-robin lead assignment.

---

## 🚀 Live Demo

> **Note:** This application runs locally. See the [Video Demo](#-video-demo) section below.

---

## 📋 Features

### Part 1: Lead Ingestion & Real-Time Visibility
- **Google Sheets Integration**: Automatically polls Google Sheets for new leads every 30 seconds
- **Real-Time Updates**: Uses Server-Sent Events (SSE) for instant UI updates when new leads arrive
- **Webhook Support**: Accepts incoming leads via REST webhook (compatible with n8n, Zapier, Make)
- **Demo Mode**: Built-in demo data for testing without Google Sheets configuration

### Part 2: Sales Caller Management
- **Full CRUD**: Add, edit, and delete sales callers
- **Languages**: Configure languages each caller knows (Hindi, English, Kannada, Marathi, etc.)
- **State Assignment**: Assign callers to specific Indian states for regional lead routing
- **Daily Lead Limit**: Configurable per-caller daily cap (enforced automatically)

### Part 3: Smart Lead Assignment Logic
- **State-Based Routing**: Leads from Maharashtra → callers assigned to Maharashtra
- **Round Robin**: Fair distribution among eligible callers within each state pool
- **Daily Cap Enforcement**: Callers who hit their daily limit are automatically skipped
- **Global Fallback**: If no state-specific caller is available, falls back to global round robin
- **Auto-Reassignment**: When new callers are added or states change, unassigned leads are automatically processed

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

## 🗄️ Database Schema

### `callers`
| Column | Type | Description |
|--------|------|-------------|
| id | INTEGER PK | Auto-increment ID |
| name | TEXT | Caller name |
| role | TEXT | Role (e.g., "Sales Caller") |
| daily_lead_limit | INTEGER | Max leads per day (default: 60) |
| created_at | DATETIME | Timestamp |
| updated_at | DATETIME | Last updated |

### `caller_languages` (Many-to-Many)
| Column | Type | Description |
|--------|------|-------------|
| caller_id | INTEGER FK | References callers.id |
| language | TEXT | Language (e.g., "Hindi", "Marathi") |

### `caller_states` (Many-to-Many)
| Column | Type | Description |
|--------|------|-------------|
| caller_id | INTEGER FK | References callers.id |
| state | TEXT | State (e.g., "Maharashtra", "Karnataka") |

### `leads`
| Column | Type | Description |
|--------|------|-------------|
| id | INTEGER PK | Auto-increment ID |
| sheet_row_id | TEXT UNIQUE | Unique identifier from Google Sheets (dedup key) |
| name | TEXT | Lead name |
| phone | TEXT | Phone number |
| timestamp | TEXT | Lead timestamp |
| lead_source | TEXT | Source (Meta Forms, Reels, etc.) |
| city | TEXT | City |
| state | TEXT | State |
| metadata | TEXT (JSON) | Additional metadata |
| assigned_caller_id | INTEGER FK | Assigned caller |
| assigned_at | DATETIME | When assignment happened |

### `round_robin_state`
| Column | Type | Description |
|--------|------|-------------|
| state_key | TEXT UNIQUE | "\_global\_" or "state:maharashtra" |
| last_caller_index | INTEGER | Last assigned index for round robin |

---

## 🔄 Automation Logic

### Google Sheets Sync Flow
1. **Polling**: Backend polls Google Sheets API every 30 seconds
2. **Column Mapping**: Automatically detects columns (Name, Phone, Timestamp, Lead Source, City, State)
3. **Deduplication**: Uses a composite key (`row_index + phone + name`) to prevent duplicate inserts
4. **Assignment**: Each new lead is immediately assigned via the Smart Assignment Engine
5. **SSE Broadcast**: Connected clients instantly receive updates

### Webhook Integration (n8n / Zapier / Make)
```
POST /api/webhook/lead
Content-Type: application/json

{
  "name": "John Doe",
  "phone": "9876543210",
  "lead_source": "Meta Forms",
  "city": "Mumbai",
  "state": "Maharashtra"
}
```

### Smart Assignment Algorithm
```
For each new lead:
  1. Get lead's state (e.g., "Maharashtra")
  2. Find callers assigned to that state
     → If found: Round Robin among state-specific callers
     → If not found: Round Robin among ALL callers (global fallback)
  3. For each candidate caller:
     → Check daily lead count < daily_lead_limit
     → If at capacity: skip to next
  4. If state callers are all at capacity:
     → Fall back to global round robin
  5. Assign lead to selected caller
  6. Update round robin index
```

---

## ⚙️ Setup Instructions

### Prerequisites
- Node.js (v18+)
- npm

### 1. Clone & Install

```bash
# Clone the repository
git clone <repo-url>
cd bloc-sales-crm

# Install server dependencies
cd server
npm install

# Install client dependencies
cd ../client
npm install
```

### 2. Configure Google Sheets (Optional)

Create a `.env` file in the `server/` directory:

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

**To set up Google Sheets:**
1. Create a Google Cloud project
2. Enable the Google Sheets API
3. Create a Service Account and download the JSON key
4. Share your Google Sheet with the service account email
5. Copy the Sheet ID from the URL

### 3. Run the Application

```bash
# Terminal 1: Start the backend
cd server
npm run dev
# Server runs at http://localhost:3001

# Terminal 2: Start the frontend
cd client
npm run dev
# Frontend runs at http://localhost:5173
```

### 4. Load Demo Data (No Google Sheets needed)

Click **"Load Demo Data"** on the Dashboard, or:

```bash
curl -X POST http://localhost:3001/api/sync/demo
```

---

## 📸 Screenshots

### Dashboard (Top)
![Dashboard showing leads stats, source breakdown](docs/dashboard.png)

### Dashboard (Bottom — State Breakdown & Caller Workload)
![Leads by state chart and caller workload cards showing 5/5 daily cap](docs/dashboard_bottom.png)

### Leads Table
![Leads table with assigned callers, filters, and search](docs/leads.png)

### Sales Callers
![Callers management with languages, states, and daily limits](docs/callers.png)

### Edit Caller Modal
![Edit caller form with language and state tag selectors](docs/edit_modal.png)

---

## 🔮 What I Would Improve With More Time

1. **WebSocket Instead of SSE**: For bidirectional communication (e.g., live caller status updates)
2. **Lead Status Workflow**: Add statuses like "Contacted", "Interested", "Converted", "Lost"
3. **Caller Performance Dashboard**: Track conversion rates per caller
4. **Google Sheets Webhook**: Use Google Apps Script triggers instead of polling for truly instant sync
5. **Authentication & RBAC**: Login system with role-based access (Admin, Manager, Caller)
6. **Lead Reassignment UI**: Drag-and-drop to manually reassign leads between callers
7. **Database Migration to PostgreSQL**: For production deployment with connection pooling
8. **Automated Testing**: Unit tests for the round-robin assignment logic
9. **Docker Deployment**: Containerized deployment with Docker Compose
10. **Mobile Responsive Design**: Full mobile support for callers on the go

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite 7, React Router |
| Backend | Node.js, Express.js |
| Database | SQLite (via sql.js) |
| Real-Time | Server-Sent Events (SSE) |
| Google Sheets | Google Sheets API v4 |
| Styling | Custom CSS (design system) |

---

## 📁 Project Structure

```
bloc-sales-crm/
├── server/
│   ├── index.js              # Express server entry point
│   ├── db.js                 # SQLite database module
│   ├── routes/
│   │   ├── leads.js          # Lead API routes
│   │   ├── callers.js        # Caller CRUD API routes
│   │   └── dashboard.js      # Dashboard stats routes
│   ├── services/
│   │   ├── lead-assignment.js # Smart Round Robin assignment
│   │   ├── sheets-sync.js    # Google Sheets sync service
│   │   └── sse.js            # Server-Sent Events service
│   ├── data/
│   │   └── crm.db            # SQLite database file (auto-created)
│   └── .env.example          # Environment variables template
├── client/
│   ├── src/
│   │   ├── App.jsx           # Main app with routing & SSE
│   │   ├── index.css         # Design system CSS
│   │   ├── services/
│   │   │   └── api.js        # API client service
│   │   ├── hooks/
│   │   │   └── useSSE.js     # Real-time SSE hook
│   │   └── pages/
│   │       ├── DashboardPage.jsx
│   │       ├── LeadsPage.jsx
│   │       └── CallersPage.jsx
│   ├── vite.config.js        # Vite config with API proxy
│   └── index.html
└── README.md
```

---

## 📄 API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/leads` | Get all leads with assigned caller |
| GET | `/api/leads/unassigned` | Get unassigned leads |
| POST | `/api/leads/reassign` | Re-process unassigned leads |
| GET | `/api/callers` | Get all callers |
| POST | `/api/callers` | Create a new caller |
| PUT | `/api/callers/:id` | Update a caller |
| DELETE | `/api/callers/:id` | Delete a caller |
| GET | `/api/dashboard/stats` | Get dashboard statistics |
| GET | `/api/events` | SSE endpoint for real-time updates |
| POST | `/api/sync` | Trigger Google Sheets sync |
| POST | `/api/sync/demo` | Load demo test data |
| POST | `/api/webhook/lead` | Webhook for n8n/Zapier/Make |
| GET | `/api/health` | Health check |

---

Built with ❤️ for the Bloc assignment.
