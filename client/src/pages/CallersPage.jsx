import { useState, useEffect } from 'react';
import { fetchCallers, createCaller, updateCaller, deleteCaller } from '../services/api';

const INDIAN_LANGUAGES = [
    'Hindi', 'English', 'Kannada', 'Marathi', 'Tamil', 'Telugu',
    'Malayalam', 'Bengali', 'Gujarati', 'Punjabi', 'Odia', 'Urdu', 'Assamese'
];

const INDIAN_STATES = [
    'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh',
    'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand',
    'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
    'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan',
    'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
    'Uttarakhand', 'West Bengal'
];

function CallerFormModal({ caller, onClose, onSave }) {
    const [form, setForm] = useState({
        name: caller?.name || '',
        role: caller?.role || 'Sales Caller',
        daily_lead_limit: caller?.daily_lead_limit || 60,
        languages: caller?.languages || [],
        states: caller?.states || [],
    });
    const [saving, setSaving] = useState(false);

    function toggleLanguage(lang) {
        setForm(f => ({
            ...f,
            languages: f.languages.includes(lang)
                ? f.languages.filter(l => l !== lang)
                : [...f.languages, lang],
        }));
    }

    function toggleState(state) {
        setForm(f => ({
            ...f,
            states: f.states.includes(state)
                ? f.states.filter(s => s !== state)
                : [...f.states, state],
        }));
    }

    async function handleSubmit(e) {
        e.preventDefault();
        if (!form.name.trim()) return;

        setSaving(true);
        try {
            if (caller) {
                await updateCaller(caller.id, form);
            } else {
                await createCaller(form);
            }
            onSave();
        } catch (err) {
            alert(err.message);
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h3>{caller ? 'Edit Caller' : 'Add Sales Caller'}</h3>
                    <button className="btn btn-ghost btn-icon" onClick={onClose}>✕</button>
                </div>
                <form onSubmit={handleSubmit}>
                    <div className="modal-body">
                        <div className="form-group">
                            <label>Name *</label>
                            <input
                                type="text"
                                className="form-input"
                                placeholder="Enter caller name"
                                value={form.name}
                                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                                required
                                autoFocus
                            />
                        </div>

                        <div className="form-group">
                            <label>Role</label>
                            <input
                                type="text"
                                className="form-input"
                                placeholder="e.g. Sales Caller, Senior Sales Executive"
                                value={form.role}
                                onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
                            />
                        </div>

                        <div className="form-group">
                            <label>Daily Lead Limit</label>
                            <input
                                type="number"
                                className="form-input"
                                placeholder="60"
                                min="1"
                                max="500"
                                value={form.daily_lead_limit}
                                onChange={e => setForm(f => ({ ...f, daily_lead_limit: parseInt(e.target.value) || 60 }))}
                            />
                            <div className="form-help">Maximum number of leads this caller can handle per day</div>
                        </div>

                        <div className="form-group">
                            <label>Languages Known</label>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                                {INDIAN_LANGUAGES.map(lang => (
                                    <button
                                        key={lang}
                                        type="button"
                                        className={`tag ${form.languages.includes(lang) ? '' : ''}`}
                                        style={{
                                            cursor: 'pointer',
                                            background: form.languages.includes(lang) ? 'var(--accent-subtle)' : 'var(--bg-hover)',
                                            color: form.languages.includes(lang) ? 'var(--accent-hover)' : 'var(--text-secondary)',
                                            borderColor: form.languages.includes(lang) ? 'var(--accent)' : 'var(--border)',
                                        }}
                                        onClick={() => toggleLanguage(lang)}
                                    >
                                        {lang}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="form-group">
                            <label>Assigned States</label>
                            <div className="form-help" style={{ marginBottom: '6px' }}>
                                Leads from these states will be preferentially assigned to this caller
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                {INDIAN_STATES.map(state => (
                                    <button
                                        key={state}
                                        type="button"
                                        className="tag"
                                        style={{
                                            cursor: 'pointer',
                                            background: form.states.includes(state) ? 'var(--success-subtle)' : 'var(--bg-hover)',
                                            color: form.states.includes(state) ? 'var(--success)' : 'var(--text-secondary)',
                                            borderColor: form.states.includes(state) ? 'var(--success)' : 'var(--border)',
                                        }}
                                        onClick={() => toggleState(state)}
                                    >
                                        {state}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="modal-footer">
                        <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
                        <button type="submit" className="btn btn-primary" disabled={saving || !form.name.trim()}>
                            {saving ? <span className="loading-spinner"></span> : null}
                            {caller ? 'Save Changes' : 'Add Caller'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}


function CallersPage({ refreshKey, addToast }) {
    const [callers, setCallers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [editingCaller, setEditingCaller] = useState(null);

    useEffect(() => {
        loadCallers();
    }, [refreshKey]);

    async function loadCallers() {
        try {
            const res = await fetchCallers();
            setCallers(res.data);
        } catch (err) {
            console.error('Failed to load callers:', err);
        } finally {
            setLoading(false);
        }
    }

    function handleAdd() {
        setEditingCaller(null);
        setShowModal(true);
    }

    function handleEdit(caller) {
        setEditingCaller(caller);
        setShowModal(true);
    }

    async function handleDelete(caller) {
        if (!confirm(`Delete caller "${caller.name}"? Their leads will become unassigned.`)) return;
        try {
            await deleteCaller(caller.id);
            addToast(`${caller.name} deleted`, 'info');
            loadCallers();
        } catch (err) {
            addToast(err.message, 'error');
        }
    }

    function handleModalSave() {
        setShowModal(false);
        addToast(editingCaller ? 'Caller updated' : 'Caller added', 'success');
        loadCallers();
    }

    if (loading) {
        return (
            <div className="loading-page">
                <div className="loading-spinner"></div>
                <span>Loading callers...</span>
            </div>
        );
    }

    return (
        <div>
            <div className="page-header">
                <div>
                    <h2>Sales Callers</h2>
                    <p>{callers.length} active callers configured</p>
                </div>
                <button className="btn btn-primary" onClick={handleAdd}>
                    ➕ Add Caller
                </button>
            </div>

            <div className="table-container">
                <div className="table-scroll">
                    <table>
                        <thead>
                            <tr>
                                <th>Name</th>
                                <th>Role</th>
                                <th>Languages</th>
                                <th>Assigned States</th>
                                <th>Daily Limit</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {callers.length === 0 ? (
                                <tr>
                                    <td colSpan="6">
                                        <div className="table-empty">
                                            <div className="icon">📞</div>
                                            <div>No sales callers configured</div>
                                            <div className="text-muted" style={{ fontSize: '12px', marginTop: '4px' }}>
                                                Add callers to start auto-assigning leads
                                            </div>
                                            <button className="btn btn-primary btn-sm" style={{ marginTop: '12px' }} onClick={handleAdd}>
                                                ➕ Add First Caller
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                callers.map(caller => (
                                    <tr key={caller.id}>
                                        <td style={{ fontWeight: 600 }}>{caller.name}</td>
                                        <td className="text-secondary">{caller.role}</td>
                                        <td>
                                            <div className="tag-group">
                                                {caller.languages.length > 0 ? (
                                                    caller.languages.map(lang => (
                                                        <span key={lang} className="tag">{lang}</span>
                                                    ))
                                                ) : (
                                                    <span className="text-muted" style={{ fontSize: '12px' }}>None</span>
                                                )}
                                            </div>
                                        </td>
                                        <td>
                                            <div className="tag-group">
                                                {caller.states.length > 0 ? (
                                                    caller.states.map(state => (
                                                        <span key={state} className="badge badge-info" style={{ marginRight: '4px' }}>
                                                            {state}
                                                        </span>
                                                    ))
                                                ) : (
                                                    <span className="text-muted" style={{ fontSize: '12px' }}>Global (all states)</span>
                                                )}
                                            </div>
                                        </td>
                                        <td>
                                            <span className="badge badge-accent">{caller.daily_lead_limit}/day</span>
                                        </td>
                                        <td>
                                            <div className="action-buttons">
                                                <button
                                                    className="btn btn-ghost btn-sm"
                                                    onClick={() => handleEdit(caller)}
                                                    title="Edit"
                                                >
                                                    ✏️
                                                </button>
                                                <button
                                                    className="btn btn-danger btn-sm"
                                                    onClick={() => handleDelete(caller)}
                                                    title="Delete"
                                                >
                                                    🗑️
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {showModal && (
                <CallerFormModal
                    caller={editingCaller}
                    onClose={() => setShowModal(false)}
                    onSave={handleModalSave}
                />
            )}
        </div>
    );
}

export default CallersPage;
