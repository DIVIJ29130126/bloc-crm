import { Router } from 'express';
import db from '../db.js';

const router = Router();

/**
 * GET /api/leads
 * Fetch all leads with assigned caller info
 */
router.get('/', (req, res) => {
    try {
        const leads = db.getAllLeads();
        res.json({ success: true, data: leads });
    } catch (error) {
        console.error('[Leads] Error fetching leads:', error.message);
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * GET /api/leads/unassigned
 * Fetch unassigned leads
 */
router.get('/unassigned', (req, res) => {
    try {
        const leads = db.getUnassignedLeads();
        res.json({ success: true, data: leads });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * GET /api/leads/:id
 * Fetch a single lead
 */
router.get('/:id', (req, res) => {
    try {
        const lead = db.getLeadById(parseInt(req.params.id));
        if (!lead) {
            return res.status(404).json({ success: false, error: 'Lead not found' });
        }
        res.json({ success: true, data: lead });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

export default router;
