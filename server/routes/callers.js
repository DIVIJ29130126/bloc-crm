import { Router } from 'express';
import db from '../db.js';
import { processUnassignedLeads } from '../services/lead-assignment.js';
import { broadcast } from '../services/sse.js';

const router = Router();

/**
 * GET /api/callers
 * Fetch all callers with languages and states
 */
router.get('/', (req, res) => {
    try {
        const callers = db.getAllCallers();
        res.json({ success: true, data: callers });
    } catch (error) {
        console.error('[Callers] Error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * GET /api/callers/:id
 * Fetch a single caller
 */
router.get('/:id', (req, res) => {
    try {
        const caller = db.getCallerById(parseInt(req.params.id));
        if (!caller) {
            return res.status(404).json({ success: false, error: 'Caller not found' });
        }
        res.json({ success: true, data: caller });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * POST /api/callers
 * Create a new sales caller
 */
router.post('/', (req, res) => {
    try {
        const { name, role, daily_lead_limit, languages, states } = req.body;

        if (!name || !name.trim()) {
            return res.status(400).json({ success: false, error: 'Name is required' });
        }

        const callerId = db.createCaller(
            name.trim(),
            role || 'Sales Caller',
            daily_lead_limit || 60,
            languages || [],
            states || []
        );

        const caller = db.getCallerById(callerId);

        // Try to assign any unassigned leads
        const assigned = processUnassignedLeads();
        if (assigned > 0) {
            broadcast({ type: 'leads_updated' });
        }

        broadcast({ type: 'callers_updated' });
        broadcast({ type: 'stats_updated' });

        res.status(201).json({ success: true, data: caller });
    } catch (error) {
        console.error('[Callers] Create error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * PUT /api/callers/:id
 * Update a sales caller
 */
router.put('/:id', (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const existing = db.getCallerById(id);
        if (!existing) {
            return res.status(404).json({ success: false, error: 'Caller not found' });
        }

        const { name, role, daily_lead_limit, languages, states } = req.body;

        db.updateCaller(
            id,
            name || existing.name,
            role || existing.role,
            daily_lead_limit !== undefined ? daily_lead_limit : existing.daily_lead_limit,
            languages || existing.languages,
            states || existing.states
        );

        const caller = db.getCallerById(id);

        // Re-process unassigned leads (state changes might open new assignments)
        const assigned = processUnassignedLeads();
        if (assigned > 0) {
            broadcast({ type: 'leads_updated' });
        }

        broadcast({ type: 'callers_updated' });
        broadcast({ type: 'stats_updated' });

        res.json({ success: true, data: caller });
    } catch (error) {
        console.error('[Callers] Update error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * DELETE /api/callers/:id
 * Delete a sales caller
 */
router.delete('/:id', (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const existing = db.getCallerById(id);
        if (!existing) {
            return res.status(404).json({ success: false, error: 'Caller not found' });
        }

        db.deleteCaller(id);

        // Re-process unassigned leads
        processUnassignedLeads();

        broadcast({ type: 'callers_updated' });
        broadcast({ type: 'leads_updated' });
        broadcast({ type: 'stats_updated' });

        res.json({ success: true, message: 'Caller deleted' });
    } catch (error) {
        console.error('[Callers] Delete error:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

export default router;
