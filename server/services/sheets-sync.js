import { google } from 'googleapis';
import db from '../db.js';
import { assignLead } from './lead-assignment.js';
import { broadcast } from './sse.js';

let syncInterval = null;
let isConfigured = false;

/**
 * Initialize the Google Sheets sync service
 * Uses a Service Account for authentication
 */
export function initSheetsSync() {
    const sheetId = process.env.GOOGLE_SHEETS_ID;
    const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    const privateKey = process.env.GOOGLE_PRIVATE_KEY;

    if (!sheetId || !email || !privateKey) {
        console.log('[Sheets] Google Sheets not configured. Running in demo mode.');
        console.log('[Sheets] Set GOOGLE_SHEETS_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, and GOOGLE_PRIVATE_KEY in .env');
        isConfigured = false;
        return;
    }

    isConfigured = true;
    const intervalMs = parseInt(process.env.SYNC_INTERVAL_MS) || 30000;

    console.log(`[Sheets] Sync configured. Polling every ${intervalMs / 1000}s`);
    console.log(`[Sheets] Sheet ID: ${sheetId}`);

    // Initial sync
    syncFromSheets().catch(err => console.error('[Sheets] Initial sync failed:', err.message));

    // Periodic sync
    syncInterval = setInterval(() => {
        syncFromSheets().catch(err => console.error('[Sheets] Sync failed:', err.message));
    }, intervalMs);
}

/**
 * Fetch data from Google Sheets and sync to database
 */
export async function syncFromSheets() {
    if (!isConfigured) {
        console.log('[Sheets] Not configured, skipping sync');
        return { added: 0, total: 0 };
    }

    try {
        const auth = new google.auth.JWT(
            process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
            null,
            process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
            ['https://www.googleapis.com/auth/spreadsheets.readonly']
        );

        const sheets = google.sheets({ version: 'v4', auth });
        const sheetId = process.env.GOOGLE_SHEETS_ID;

        // Fetch all rows (assumes first row is header)
        const response = await sheets.spreadsheets.values.get({
            spreadsheetId: sheetId,
            range: 'Sheet1!A:Z', // Grab all columns
        });

        const rows = response.data.values;
        if (!rows || rows.length <= 1) {
            console.log('[Sheets] No data rows found');
            db.logSync(0, 'success');
            return { added: 0, total: 0 };
        }

        const headers = rows[0].map(h => h.toLowerCase().trim());
        const dataRows = rows.slice(1);

        // Map column indices
        const colMap = {
            name: headers.findIndex(h => h.includes('name')),
            phone: headers.findIndex(h => h.includes('phone') || h.includes('mobile') || h.includes('number')),
            timestamp: headers.findIndex(h => h.includes('timestamp') || h.includes('date') || h.includes('time')),
            leadSource: headers.findIndex(h => h.includes('source') || h.includes('lead source') || h.includes('lead_source')),
            city: headers.findIndex(h => h.includes('city')),
            state: headers.findIndex(h => h.includes('state')),
        };

        let addedCount = 0;
        const newLeadIds = [];

        for (let i = 0; i < dataRows.length; i++) {
            const row = dataRows[i];
            const rowIndex = i + 2; // Sheet row number (1-indexed + header)

            // Create a unique row identifier
            const name = colMap.name >= 0 ? (row[colMap.name] || '') : '';
            const phone = colMap.phone >= 0 ? (row[colMap.phone] || '') : '';
            const timestamp = colMap.timestamp >= 0 ? (row[colMap.timestamp] || '') : '';
            const leadSource = colMap.leadSource >= 0 ? (row[colMap.leadSource] || '') : '';
            const city = colMap.city >= 0 ? (row[colMap.city] || '') : '';
            const state = colMap.state >= 0 ? (row[colMap.state] || '') : '';

            // Use row index + phone + name as unique identifier
            const sheetRowId = `row_${rowIndex}_${phone}_${name}`.replace(/\s+/g, '_');

            // Collect any extra columns as metadata
            const metadata = {};
            headers.forEach((header, idx) => {
                if (!Object.values(colMap).includes(idx) && row[idx]) {
                    metadata[header] = row[idx];
                }
            });

            const leadId = db.insertLead(
                sheetRowId,
                name,
                phone,
                timestamp,
                leadSource,
                city,
                state,
                Object.keys(metadata).length > 0 ? JSON.stringify(metadata) : null
            );

            if (leadId) {
                addedCount++;
                newLeadIds.push(leadId);
            }
        }

        db.logSync(addedCount, 'success');

        // Auto-assign new leads
        if (newLeadIds.length > 0) {
            for (const leadId of newLeadIds) {
                const lead = db.getLeadById(leadId);
                if (lead) {
                    assignLead(lead);
                }
            }
            // Broadcast update to connected clients
            broadcast({ type: 'leads_updated', count: addedCount });
            broadcast({ type: 'stats_updated' });
        }

        console.log(`[Sheets] Synced ${addedCount} new leads from ${dataRows.length} total rows`);
        return { added: addedCount, total: dataRows.length };
    } catch (error) {
        console.error('[Sheets] Sync error:', error.message);
        db.logSync(0, 'error', error.message);
        throw error;
    }
}

/**
 * Add demo/test leads (for when Google Sheets is not configured)
 */
export function addDemoLeads() {
    const demoLeads = [
        { name: 'Aarav Sharma', phone: '9876543210', timestamp: '2026-02-27 09:00:00', source: 'Meta Forms', city: 'Mumbai', state: 'Maharashtra' },
        { name: 'Priya Patel', phone: '9876543211', timestamp: '2026-02-27 09:05:00', source: 'Reels', city: 'Ahmedabad', state: 'Gujarat' },
        { name: 'Rahul Kumar', phone: '9876543212', timestamp: '2026-02-27 09:10:00', source: 'Meta Forms', city: 'Bangalore', state: 'Karnataka' },
        { name: 'Sneha Reddy', phone: '9876543213', timestamp: '2026-02-27 09:15:00', source: 'Website', city: 'Hyderabad', state: 'Telangana' },
        { name: 'Vikram Singh', phone: '9876543214', timestamp: '2026-02-27 09:20:00', source: 'Reels', city: 'Delhi', state: 'Delhi' },
        { name: 'Anita Desai', phone: '9876543215', timestamp: '2026-02-27 09:25:00', source: 'Meta Forms', city: 'Pune', state: 'Maharashtra' },
        { name: 'Karthik Nair', phone: '9876543216', timestamp: '2026-02-27 09:30:00', source: 'Instagram', city: 'Kochi', state: 'Kerala' },
        { name: 'Meera Iyer', phone: '9876543217', timestamp: '2026-02-27 09:35:00', source: 'Meta Forms', city: 'Chennai', state: 'Tamil Nadu' },
        { name: 'Rohan Joshi', phone: '9876543218', timestamp: '2026-02-27 09:40:00', source: 'Reels', city: 'Nagpur', state: 'Maharashtra' },
        { name: 'Deepika Menon', phone: '9876543219', timestamp: '2026-02-27 09:45:00', source: 'Website', city: 'Mangalore', state: 'Karnataka' },
        { name: 'Arjun Rao', phone: '9876543220', timestamp: '2026-02-27 09:50:00', source: 'Meta Forms', city: 'Mysore', state: 'Karnataka' },
        { name: 'Kavitha Sundaram', phone: '9876543221', timestamp: '2026-02-27 09:55:00', source: 'Reels', city: 'Coimbatore', state: 'Tamil Nadu' },
        { name: 'Nikhil Bhat', phone: '9876543222', timestamp: '2026-02-27 10:00:00', source: 'Instagram', city: 'Goa', state: 'Goa' },
        { name: 'Swati Kulkarni', phone: '9876543223', timestamp: '2026-02-27 10:05:00', source: 'Meta Forms', city: 'Kolhapur', state: 'Maharashtra' },
        { name: 'Aditya Verma', phone: '9876543224', timestamp: '2026-02-27 10:10:00', source: 'Website', city: 'Lucknow', state: 'Uttar Pradesh' },
    ];

    let added = 0;
    const newLeadIds = [];

    for (const lead of demoLeads) {
        const sheetRowId = `demo_${lead.phone}`;
        const leadId = db.insertLead(
            sheetRowId, lead.name, lead.phone, lead.timestamp,
            lead.source, lead.city, lead.state, null
        );
        if (leadId) {
            added++;
            newLeadIds.push(leadId);
        }
    }

    // Auto-assign new leads
    for (const leadId of newLeadIds) {
        const lead = db.getLeadById(leadId);
        if (lead) {
            assignLead(lead);
        }
    }

    console.log(`[Demo] Added ${added} demo leads`);
    return added;
}

/**
 * Stop the sync interval
 */
export function stopSync() {
    if (syncInterval) {
        clearInterval(syncInterval);
        syncInterval = null;
    }
}

export function isSheetsConfigured() {
    return isConfigured;
}

export default { initSheetsSync, syncFromSheets, addDemoLeads, stopSync, isSheetsConfigured };
