import { Router } from 'express';
import db from '../db.js';
import { getClientCount } from '../services/sse.js';
import { isSheetsConfigured } from '../services/sheets-sync.js';

const router = Router();

/**
 * GET /api/dashboard/stats
 * Dashboard statistics
 */
router.get('/stats', (req, res) => {
    try {
        const stats = db.getStats();
        stats.connectedClients = getClientCount();
        stats.sheetsConfigured = isSheetsConfigured();
        res.json({ success: true, data: stats });
    } catch (error) {
        console.error('[Dashboard] Stats error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * GET /api/dashboard/sync-logs
 * Recent sync logs
 */
router.get('/sync-logs', (req, res) => {
    try {
        const logs = db.getRecentSyncLogs();
        res.json({ success: true, data: logs });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

export default router;
