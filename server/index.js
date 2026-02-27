import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import leadsRouter from './routes/leads.js';
import callersRouter from './routes/callers.js';
import dashboardRouter from './routes/dashboard.js';
import { sseHandler } from './services/sse.js';
import { initSheetsSync, syncFromSheets, addDemoLeads, isSheetsConfigured } from './services/sheets-sync.js';
import { processUnassignedLeads, assignLead } from './services/lead-assignment.js';
import { broadcast } from './services/sse.js';
import db from './db.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3001;

// ─── Middleware ────────────────────────────────────────────────────────
app.use(cors({
    origin: process.env.FRONTEND_URL || '*',
    credentials: true,
}));
app.use(express.json());

// ─── Serve static frontend (production build) ─────────────────────────
const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir));

// ─── API Routes ────────────────────────────────────────────────────────
app.use('/api/leads', leadsRouter);
app.use('/api/callers', callersRouter);
app.use('/api/dashboard', dashboardRouter);

// ─── SSE Endpoint ──────────────────────────────────────────────────────
app.get('/api/events', sseHandler);

// ─── Manual Sync Trigger ───────────────────────────────────────────────
app.post('/api/sync', async (req, res) => {
    try {
        if (!isSheetsConfigured()) {
            return res.status(400).json({
                success: false,
                error: 'Google Sheets not configured. Use POST /api/sync/demo to add demo leads.'
            });
        }
        const result = await syncFromSheets();
        res.json({ success: true, data: result });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ─── Add Demo Leads ────────────────────────────────────────────────────
app.post('/api/sync/demo', (req, res) => {
    try {
        const added = addDemoLeads();
        broadcast({ type: 'leads_updated', count: added });
        broadcast({ type: 'stats_updated' });
        res.json({ success: true, data: { added } });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ─── Add Single Lead (Webhook for n8n/Zapier/Make) ─────────────────────
app.post('/api/webhook/lead', async (req, res) => { // Made route handler async
    try {
        const { name, phone, timestamp, lead_source, city, state, metadata } = req.body;

        if (!name && !phone) {
            return res.status(400).json({ success: false, error: 'Name or phone is required' });
        }

        const sheetRowId = `webhook_${Date.now()}_${phone || name}`;
        const leadId = db.insertLead(
            sheetRowId, name, phone, timestamp || new Date().toISOString(),
            lead_source, city, state,
            metadata ? JSON.stringify(metadata) : null
        );

        if (leadId) {
            const lead = db.getLeadById(leadId);
            if (lead) {
                // Use the already imported assignLead function
                assignLead(lead);
            }
            broadcast({ type: 'leads_updated', count: 1 });
            broadcast({ type: 'stats_updated' });
            res.status(201).json({ success: true, data: { id: leadId } });
        } else {
            res.json({ success: false, message: 'Lead already exists' });
        }
    } catch (error) {
        console.error('[Webhook] Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ─── Re-assign unassigned leads ────────────────────────────────────────
app.post('/api/leads/reassign', (req, res) => {
    try {
        const assigned = processUnassignedLeads();
        if (assigned > 0) {
            broadcast({ type: 'leads_updated' });
            broadcast({ type: 'stats_updated' });
        }
        res.json({ success: true, data: { assigned } });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ─── Health check ──────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        sheetsConfigured: isSheetsConfigured(),
        timestamp: new Date().toISOString(),
    });
});

// ─── SPA Catch-all (must be AFTER all API routes) ──────────────────────
import fs from 'fs';
const indexPath = path.join(publicDir, 'index.html');
app.get('*', (req, res) => {
    if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
    } else {
        res.json({ message: 'Bloc Sales CRM API. Frontend not built — run: cd client && npm run build' });
    }
});

// ─── Start Server ──────────────────────────────────────────────────────
async function start() {
    // Initialize database first
    await db.init();
    console.log('[DB] Database ready');

    app.listen(PORT, () => {
        console.log(`\n🚀 Bloc Sales CRM Server running on http://localhost:${PORT}`);
        console.log(`📡 SSE endpoint: http://localhost:${PORT}/api/events`);
        console.log(`📊 Health check: http://localhost:${PORT}/api/health\n`);

        // Initialize Google Sheets sync
        initSheetsSync();
    });
}

start().catch(err => {
    console.error('Failed to start server:', err);
    process.exit(1);
});
