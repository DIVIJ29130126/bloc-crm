import { useState, useEffect } from 'react';
import { fetchLeads, reassignLeads } from '../services/api';

function LeadsPage({ refreshKey, addToast }) {
    const [leads, setLeads] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [filterState, setFilterState] = useState('');
    const [filterSource, setFilterSource] = useState('');
    const [filterAssigned, setFilterAssigned] = useState('');

    useEffect(() => {
        loadLeads();
    }, [refreshKey]);

    async function loadLeads() {
        try {
            const res = await fetchLeads();
            setLeads(res.data);
        } catch (err) {
            console.error('Failed to load leads:', err);
        } finally {
            setLoading(false);
        }
    }

    async function handleReassign() {
        try {
            const res = await reassignLeads();
            addToast(`${res.data.assigned} leads reassigned`, 'success');
        } catch (err) {
            addToast(err.message, 'error');
        }
    }

    // Get unique states and sources for filters
    const states = [...new Set(leads.map(l => l.state).filter(Boolean))].sort();
    const sources = [...new Set(leads.map(l => l.lead_source).filter(Boolean))].sort();

    // Filter leads
    const filtered = leads.filter(lead => {
        const matchesSearch = !search ||
            (lead.name && lead.name.toLowerCase().includes(search.toLowerCase())) ||
            (lead.phone && lead.phone.includes(search)) ||
            (lead.city && lead.city.toLowerCase().includes(search.toLowerCase())) ||
            (lead.caller_name && lead.caller_name.toLowerCase().includes(search.toLowerCase()));

        const matchesState = !filterState || lead.state === filterState;
        const matchesSource = !filterSource || lead.lead_source === filterSource;
        const matchesAssigned = !filterAssigned ||
            (filterAssigned === 'assigned' && lead.assigned_caller_id) ||
            (filterAssigned === 'unassigned' && !lead.assigned_caller_id);

        return matchesSearch && matchesState && matchesSource && matchesAssigned;
    });

    if (loading) {
        return (
            <div className="loading-page">
                <div className="loading-spinner"></div>
                <span>Loading leads...</span>
            </div>
        );
    }

    return (
        <div>
            <div className="page-header">
                <div>
                    <h2>Leads</h2>
                    <p>{leads.length} total leads • {leads.filter(l => !l.assigned_caller_id).length} unassigned</p>
                </div>
                <button className="btn btn-primary" onClick={handleReassign}>
                    🔄 Re-assign Unassigned
                </button>
            </div>

            <div className="table-container">
                <div className="table-header">
                    <div className="table-search">
                        <input
                            type="text"
                            placeholder="Search by name, phone, city, or caller..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <select
                            className="form-input"
                            style={{ width: 'auto', padding: '6px 12px', fontSize: '12px' }}
                            value={filterState}
                            onChange={e => setFilterState(e.target.value)}
                        >
                            <option value="">All States</option>
                            {states.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <select
                            className="form-input"
                            style={{ width: 'auto', padding: '6px 12px', fontSize: '12px' }}
                            value={filterSource}
                            onChange={e => setFilterSource(e.target.value)}
                        >
                            <option value="">All Sources</option>
                            {sources.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <select
                            className="form-input"
                            style={{ width: 'auto', padding: '6px 12px', fontSize: '12px' }}
                            value={filterAssigned}
                            onChange={e => setFilterAssigned(e.target.value)}
                        >
                            <option value="">All Status</option>
                            <option value="assigned">Assigned</option>
                            <option value="unassigned">Unassigned</option>
                        </select>
                    </div>
                </div>

                <div className="table-scroll">
                    <table>
                        <thead>
                            <tr>
                                <th>#</th>
                                <th>Name</th>
                                <th>Phone</th>
                                <th>City</th>
                                <th>State</th>
                                <th>Lead Source</th>
                                <th>Assigned To</th>
                                <th>Timestamp</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.length === 0 ? (
                                <tr>
                                    <td colSpan="9">
                                        <div className="table-empty">
                                            <div className="icon">📋</div>
                                            <div>No leads found</div>
                                            <div className="text-muted" style={{ fontSize: '12px', marginTop: '4px' }}>
                                                {leads.length === 0 ? 'Load demo data or sync from Google Sheets' : 'Try adjusting your filters'}
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                filtered.map((lead, i) => (
                                    <tr key={lead.id}>
                                        <td className="text-muted">{lead.id}</td>
                                        <td style={{ fontWeight: 500 }}>{lead.name || '—'}</td>
                                        <td className="font-mono">{lead.phone || '—'}</td>
                                        <td>{lead.city || '—'}</td>
                                        <td>
                                            {lead.state ? (
                                                <span className="badge badge-info">{lead.state}</span>
                                            ) : '—'}
                                        </td>
                                        <td>
                                            {lead.lead_source ? (
                                                <span className="badge badge-neutral">{lead.lead_source}</span>
                                            ) : '—'}
                                        </td>
                                        <td>
                                            {lead.caller_name ? (
                                                <span className="badge badge-success">{lead.caller_name}</span>
                                            ) : (
                                                <span className="badge badge-warning">Unassigned</span>
                                            )}
                                        </td>
                                        <td className="text-muted" style={{ fontSize: '12px' }}>
                                            {lead.timestamp || lead.created_at || '—'}
                                        </td>
                                        <td>
                                            <span className={`badge ${lead.assigned_caller_id ? 'badge-success' : 'badge-warning'}`}>
                                                {lead.assigned_caller_id ? 'Assigned' : 'Pending'}
                                            </span>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {filtered.length > 0 && (
                    <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border)', fontSize: '12px', color: 'var(--text-muted)' }}>
                        Showing {filtered.length} of {leads.length} leads
                    </div>
                )}
            </div>
        </div>
    );
}

export default LeadsPage;
