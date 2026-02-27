import { useState, useEffect } from 'react';
import { fetchStats, loadDemoLeads, triggerSync } from '../services/api';

function DashboardPage({ refreshKey, addToast }) {
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);

    useEffect(() => {
        loadStats();
    }, [refreshKey]);

    async function loadStats() {
        try {
            const res = await fetchStats();
            setStats(res.data);
        } catch (err) {
            console.error('Failed to load stats:', err);
        } finally {
            setLoading(false);
        }
    }

    async function handleLoadDemo() {
        setSyncing(true);
        try {
            const res = await loadDemoLeads();
            addToast(`${res.data.added} demo leads loaded!`, 'success');
        } catch (err) {
            addToast(err.message, 'error');
        } finally {
            setSyncing(false);
        }
    }

    async function handleSync() {
        setSyncing(true);
        try {
            const res = await triggerSync();
            addToast(`Synced ${res.data.added} new leads`, 'success');
        } catch (err) {
            addToast(err.message, 'error');
        } finally {
            setSyncing(false);
        }
    }

    if (loading) {
        return (
            <div className="loading-page">
                <div className="loading-spinner"></div>
                <span>Loading dashboard...</span>
            </div>
        );
    }

    const maxSource = stats?.leadsBySource?.length > 0
        ? Math.max(...stats.leadsBySource.map(s => s.count))
        : 1;

    const maxState = stats?.leadsByState?.length > 0
        ? Math.max(...stats.leadsByState.map(s => s.count))
        : 1;

    return (
        <div>
            <div className="page-header">
                <div>
                    <h2>Dashboard</h2>
                    <p>Real-time overview of your sales pipeline</p>
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                        className="btn btn-secondary"
                        onClick={handleLoadDemo}
                        disabled={syncing}
                    >
                        {syncing ? <span className="loading-spinner"></span> : '🎭'}
                        Load Demo Data
                    </button>
                    <button
                        className="btn btn-primary"
                        onClick={handleSync}
                        disabled={syncing}
                    >
                        {syncing ? <span className="loading-spinner"></span> : '🔄'}
                        Sync Sheets
                    </button>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="stats-grid">
                <div className="stat-card stat-accent">
                    <div className="stat-label">Total Leads</div>
                    <div className="stat-value">{stats?.totalLeads || 0}</div>
                    <div className="stat-detail">{stats?.leadsToday || 0} added today</div>
                </div>
                <div className="stat-card stat-success">
                    <div className="stat-label">Assigned</div>
                    <div className="stat-value">{stats?.assignedLeads || 0}</div>
                    <div className="stat-detail">
                        {stats?.totalLeads > 0
                            ? Math.round((stats.assignedLeads / stats.totalLeads) * 100)
                            : 0}% assignment rate
                    </div>
                </div>
                <div className="stat-card stat-warning">
                    <div className="stat-label">Unassigned</div>
                    <div className="stat-value">{stats?.unassignedLeads || 0}</div>
                    <div className="stat-detail">Awaiting caller assignment</div>
                </div>
                <div className="stat-card stat-info">
                    <div className="stat-label">Active Callers</div>
                    <div className="stat-value">{stats?.totalCallers || 0}</div>
                    <div className="stat-detail">
                        {stats?.sheetsConfigured ? '📡 Sheets connected' : '⚠️ Sheets not configured'}
                    </div>
                </div>
            </div>

            {/* Charts */}
            <div className="charts-grid">
                {/* Leads by Source */}
                <div className="chart-card">
                    <h3>📊 Leads by Source</h3>
                    {stats?.leadsBySource?.length > 0 ? (
                        stats.leadsBySource.map((item, i) => (
                            <div className="chart-bar" key={item.lead_source}>
                                <span className="chart-bar-label">{item.lead_source}</span>
                                <div className="chart-bar-track">
                                    <div
                                        className={`chart-bar-fill ${['', 'success', 'warning', 'info'][i % 4]}`}
                                        style={{ width: `${(item.count / maxSource) * 100}%` }}
                                    >
                                        {item.count}
                                    </div>
                                </div>
                            </div>
                        ))
                    ) : (
                        <p className="text-muted">No lead data yet</p>
                    )}
                </div>

                {/* Leads by State */}
                <div className="chart-card">
                    <h3>🗺️ Leads by State</h3>
                    {stats?.leadsByState?.length > 0 ? (
                        stats.leadsByState.map((item, i) => (
                            <div className="chart-bar" key={item.state}>
                                <span className="chart-bar-label">{item.state}</span>
                                <div className="chart-bar-track">
                                    <div
                                        className={`chart-bar-fill ${['info', 'success', 'warning', ''][i % 4]}`}
                                        style={{ width: `${(item.count / maxState) * 100}%` }}
                                    >
                                        {item.count}
                                    </div>
                                </div>
                            </div>
                        ))
                    ) : (
                        <p className="text-muted">No lead data yet</p>
                    )}
                </div>
            </div>

            {/* Caller Workload */}
            {stats?.callerWorkload?.length > 0 && (
                <div style={{ marginBottom: '28px' }}>
                    <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '16px', color: 'var(--text-secondary)' }}>
                        📞 Caller Workload (Today)
                    </h3>
                    <div className="workload-grid">
                        {stats.callerWorkload.map(caller => {
                            const percent = caller.daily_lead_limit > 0
                                ? Math.round((caller.today_count / caller.daily_lead_limit) * 100)
                                : 0;
                            const barClass = percent >= 100 ? 'full' : percent >= 75 ? 'high' : '';

                            return (
                                <div className="workload-card" key={caller.id}>
                                    <div className="workload-card-header">
                                        <h4>{caller.name}</h4>
                                        <span className={`badge ${percent >= 100 ? 'badge-danger' : percent >= 75 ? 'badge-warning' : 'badge-success'}`}>
                                            {caller.today_count}/{caller.daily_lead_limit}
                                        </span>
                                    </div>
                                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                        {caller.total_assigned} total leads assigned
                                    </div>
                                    <div className="workload-progress">
                                        <div
                                            className={`workload-progress-bar ${barClass}`}
                                            style={{ width: `${Math.min(percent, 100)}%` }}
                                        ></div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Connection Status */}
            <div className="chart-card" style={{ marginTop: '8px' }}>
                <h3>⚙️ System Status</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className="text-secondary">Google Sheets</span>
                        <span className={stats?.sheetsConfigured ? 'badge badge-success' : 'badge badge-warning'}>
                            {stats?.sheetsConfigured ? 'Connected' : 'Not Configured'}
                        </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className="text-secondary">Live Connections</span>
                        <span className="badge badge-accent">{stats?.connectedClients || 0} client(s)</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className="text-secondary">Assignment Mode</span>
                        <span className="badge badge-info">Round Robin + State-Based</span>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default DashboardPage;
