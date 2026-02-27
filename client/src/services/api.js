const API_BASE = '/api';

async function request(endpoint, options = {}) {
    const url = `${API_BASE}${endpoint}`;
    const config = {
        headers: { 'Content-Type': 'application/json' },
        ...options,
    };

    const response = await fetch(url, config);
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || 'Request failed');
    }

    return data;
}

// ─── Leads API ─────────────────────────────────────────────────────────
export async function fetchLeads() {
    return request('/leads');
}

export async function fetchUnassignedLeads() {
    return request('/leads/unassigned');
}

export async function reassignLeads() {
    return request('/leads/reassign', { method: 'POST' });
}

// ─── Callers API ───────────────────────────────────────────────────────
export async function fetchCallers() {
    return request('/callers');
}

export async function fetchCaller(id) {
    return request(`/callers/${id}`);
}

export async function createCaller(callerData) {
    return request('/callers', {
        method: 'POST',
        body: JSON.stringify(callerData),
    });
}

export async function updateCaller(id, callerData) {
    return request(`/callers/${id}`, {
        method: 'PUT',
        body: JSON.stringify(callerData),
    });
}

export async function deleteCaller(id) {
    return request(`/callers/${id}`, { method: 'DELETE' });
}

// ─── Dashboard API ─────────────────────────────────────────────────────
export async function fetchStats() {
    return request('/dashboard/stats');
}

export async function fetchSyncLogs() {
    return request('/dashboard/sync-logs');
}

// ─── Sync API ──────────────────────────────────────────────────────────
export async function triggerSync() {
    return request('/sync', { method: 'POST' });
}

export async function loadDemoLeads() {
    return request('/sync/demo', { method: 'POST' });
}

// ─── Health API ────────────────────────────────────────────────────────
export async function checkHealth() {
    return request('/health');
}
