import db from '../db.js';

/**
 * Smart Lead Assignment Service
 * 
 * Assignment Logic:
 * 1. State-Based: If lead has a state → find callers assigned to that state
 * 2. Fallback: If no state-specific callers → use all callers (global pool)
 * 3. Daily Cap: Skip callers who have reached their daily lead limit
 * 4. Round Robin: Distribute fairly among eligible callers
 */

/**
 * Assign a single lead to the best available caller
 * @param {Object} lead - The lead to assign
 * @returns {Object|null} - The assigned caller, or null if no eligible caller
 */
export function assignLead(lead) {
    const leadState = lead.state ? lead.state.trim() : '';

    // Step 1: Find callers for this lead's state
    let eligibleCallers = [];
    let roundRobinKey = '_global_';

    if (leadState) {
        eligibleCallers = db.getCallersForState(leadState);
        if (eligibleCallers.length > 0) {
            roundRobinKey = `state:${leadState.toLowerCase()}`;
        }
    }

    // Step 2: Fallback to all callers if no state-specific callers
    if (eligibleCallers.length === 0) {
        eligibleCallers = db.getAllCallers();
        roundRobinKey = '_global_';
    }

    if (eligibleCallers.length === 0) {
        console.log(`[Assignment] No callers available for lead #${lead.id}`);
        return null;
    }

    // Step 3: Filter out callers who have hit their daily limit
    const availableCallers = eligibleCallers.filter(caller => {
        const dailyCount = db.getCallerDailyLeadCount(caller.id);
        return dailyCount < caller.daily_lead_limit;
    });

    if (availableCallers.length === 0) {
        console.log(`[Assignment] All callers at daily capacity for lead #${lead.id} (state: ${leadState || 'any'})`);

        // If state-specific callers are all at capacity, try global fallback
        if (roundRobinKey !== '_global_') {
            console.log(`[Assignment] Falling back to global pool for lead #${lead.id}`);
            const allCallers = db.getAllCallers();
            const globalAvailable = allCallers.filter(caller => {
                const dailyCount = db.getCallerDailyLeadCount(caller.id);
                return dailyCount < caller.daily_lead_limit;
            });

            if (globalAvailable.length === 0) {
                console.log(`[Assignment] All callers at capacity globally for lead #${lead.id}`);
                return null;
            }

            // Use global round robin
            return performRoundRobin(lead, globalAvailable, '_global_');
        }

        return null;
    }

    // Step 4: Round Robin assignment
    return performRoundRobin(lead, availableCallers, roundRobinKey);
}

/**
 * Perform round robin assignment among eligible callers
 */
function performRoundRobin(lead, callers, roundRobinKey) {
    const lastIndex = db.getRoundRobinIndex(roundRobinKey);
    const nextIndex = lastIndex % callers.length;
    const assignedCaller = callers[nextIndex];

    // Update lead assignment
    db.assignLead(lead.id, assignedCaller.id);

    // Update round robin state
    db.setRoundRobinIndex(roundRobinKey, (nextIndex + 1) % callers.length);

    console.log(`[Assignment] Lead #${lead.id} (${lead.name}, ${lead.state || 'no state'}) → Caller: ${assignedCaller.name} (via ${roundRobinKey})`);

    return assignedCaller;
}

/**
 * Process all unassigned leads
 * Called after sync or when new callers are added
 * @returns {number} Number of leads assigned
 */
export function processUnassignedLeads() {
    const unassigned = db.getUnassignedLeads();
    let assignedCount = 0;

    for (const lead of unassigned) {
        const result = assignLead(lead);
        if (result) {
            assignedCount++;
        }
    }

    if (assignedCount > 0) {
        console.log(`[Assignment] Processed ${assignedCount}/${unassigned.length} unassigned leads`);
    }

    return assignedCount;
}

export default { assignLead, processUnassignedLeads };
