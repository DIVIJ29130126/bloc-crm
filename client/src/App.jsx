import { useState, useCallback } from 'react';
import { BrowserRouter, Routes, Route, NavLink, useLocation } from 'react-router-dom';
import { useSSE } from './hooks/useSSE';
import DashboardPage from './pages/DashboardPage';
import LeadsPage from './pages/LeadsPage';
import CallersPage from './pages/CallersPage';

function AppContent() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [toasts, setToasts] = useState([]);
  const location = useLocation();

  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  }, []);

  const handleSSEEvent = useCallback((data) => {
    if (data.type === 'leads_updated') {
      setRefreshKey(k => k + 1);
      if (data.count) {
        addToast(`${data.count} new lead(s) synced`, 'success');
      }
    } else if (data.type === 'callers_updated') {
      setRefreshKey(k => k + 1);
    } else if (data.type === 'stats_updated') {
      setRefreshKey(k => k + 1);
    }
  }, [addToast]);

  const { connected } = useSSE(handleSSEEvent);

  return (
    <div className="app-layout">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <h1>Bloc CRM</h1>
          <p>Sales Intelligence</p>
        </div>

        <nav className="sidebar-nav">
          <NavLink to="/" end className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
            <span className="icon">📊</span>
            Dashboard
          </NavLink>
          <NavLink to="/leads" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
            <span className="icon">👥</span>
            Leads
          </NavLink>
          <NavLink to="/callers" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
            <span className="icon">📞</span>
            Sales Callers
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <div className="sync-status">
            <div className={`sync-dot ${connected ? '' : 'disconnected'}`}></div>
            <span>{connected ? 'Live Connected' : 'Reconnecting...'}</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-content">
        <Routes>
          <Route path="/" element={<DashboardPage refreshKey={refreshKey} addToast={addToast} />} />
          <Route path="/leads" element={<LeadsPage refreshKey={refreshKey} addToast={addToast} />} />
          <Route path="/callers" element={<CallersPage refreshKey={refreshKey} addToast={addToast} />} />
        </Routes>
      </main>

      {/* Toast Notifications */}
      <div className="toast-container">
        {toasts.map(toast => (
          <div key={toast.id} className={`toast ${toast.type}`}>
            <span>{toast.type === 'success' ? '✅' : toast.type === 'error' ? '❌' : 'ℹ️'}</span>
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

export default App;
