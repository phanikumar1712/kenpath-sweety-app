import { useEffect, useState } from 'react';

const API = import.meta.env.VITE_API_URL || '';

const SLOTS = [
  { value: 'morning', label: 'Morning (fasting)' },
  { value: 'after_breakfast', label: 'After breakfast' },
  { value: 'after_lunch', label: 'After lunch' },
  { value: 'after_dinner', label: 'After dinner' },
];

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

async function api(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

function StatCard({ title, range, stats }) {
  return (
    <div className="card">
      <h3>{title}</h3>
      <p className="muted">{range}</p>
      {stats.count === 0 ? (
        <p className="empty">No readings in this period yet — add one above and it will show up here.</p>
      ) : (
        <dl className="stats">
          <div><dt>Highest</dt><dd>{stats.highest} mg/dl</dd></div>
          <div><dt>Lowest</dt><dd>{stats.lowest} mg/dl</dd></div>
          <div><dt>Average</dt><dd>{stats.average} mg/dl</dd></div>
          <div><dt>Readings</dt><dd>{stats.count}</dd></div>
        </dl>
      )}
    </div>
  );
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('sweety-token'));
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('sweety-user')); } catch { return null; }
  });
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
  const [authError, setAuthError] = useState('');

  const [date, setDate] = useState(todayStr());
  const [readings, setReadings] = useState([]);
  const [form, setForm] = useState({ slot: 'morning', value: '' });
  const [formError, setFormError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [reports, setReports] = useState(null);
  const [loading, setLoading] = useState(false);

  async function loadAll() {
    if (!token) return;
    setLoading(true);
    try {
      const [list, rep] = await Promise.all([
        api(`/api/readings?date=${date}`, { token }),
        api(`/api/reports?date=${date}`, { token }),
      ]);
      setReadings(list.readings);
      setReports(rep);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { loadAll(); }, [token, date]);

  function saveSession({ token: t, user: u }) {
    setToken(t);
    setUser(u);
    localStorage.setItem('sweety-token', t);
    localStorage.setItem('sweety-user', JSON.stringify(u));
  }

  function logout() {
    setToken(null);
    setUser(null);
    setReadings([]);
    setReports(null);
    localStorage.removeItem('sweety-token');
    localStorage.removeItem('sweety-user');
  }

  async function handleAuth(e) {
    e.preventDefault();
    setAuthError('');
    try {
      const data = await api(
        authMode === 'login' ? '/api/auth/login' : '/api/auth/register',
        { method: 'POST', body: authForm }
      );
      saveSession(data);
    } catch (err) {
      setAuthError(err.message);
    }
  }

  async function handleAdd(e) {
    e.preventDefault();
    setFormError('');
    try {
      await api('/api/readings', {
        token,
        method: 'POST',
        body: { date, slot: form.slot, value: form.value },
      });
      setForm({ slot: 'morning', value: '' });
      await loadAll();
    } catch (err) {
      setFormError(err.message);
    }
  }

  async function handleSaveEdit(id) {
    setFormError('');
    try {
      await api(`/api/readings/${id}`, {
        token,
        method: 'PUT',
        body: { value: editValue },
      });
      setEditingId(null);
      await loadAll();
    } catch (err) {
      setFormError(err.message);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Delete this reading?')) return;
    setFormError('');
    try {
      await api(`/api/readings/${id}`, { token, method: 'DELETE' });
      await loadAll();
    } catch (err) {
      setFormError(err.message);
    }
  }

  if (!token) {
    return (
      <main className="auth-page">
        <h1>Sweety</h1>
        <p className="muted">A simple blood glucose tracker — up to 4 readings a day.</p>
        <div className="card">
          <div className="tabs">
            <button className={authMode === 'login' ? 'active' : ''} onClick={() => setAuthMode('login')}>Log in</button>
            <button className={authMode === 'register' ? 'active' : ''} onClick={() => setAuthMode('register')}>Sign up</button>
          </div>
          <form onSubmit={handleAuth}>
            {authMode === 'register' && (
              <label>Name
                <input required value={authForm.name} onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} />
              </label>
            )}
            <label>Email
              <input type="email" required value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} />
            </label>
            <label>Password
              <input type="password" required minLength={6} value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} />
            </label>
            {authError && <p className="error">{authError}</p>}
            <button type="submit" className="primary">{authMode === 'login' ? 'Log in' : 'Create account'}</button>
          </form>
          <p className="muted small">Demo account: demo@sweety.app / Demo1234 (run <code>npm run seed</code> in server/ first)</p>
        </div>
      </main>
    );
  }

  return (
    <main>
      <header>
        <h1>Sweety</h1>
        <div>
          <span className="muted">Hello, {user?.name}</span>{' '}
          <button onClick={logout}>Log out</button>
        </div>
      </header>

      <section className="card">
        <h2>Your readings</h2>
        <label>Date
          <input type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} />
        </label>
        {loading ? (
          <p className="muted">Loading…</p>
        ) : readings.length === 0 ? (
          <p className="empty">No readings for this date yet — add your first one below.</p>
        ) : (
          <ul className="reading-list">
            {readings.map((r) => (
              <li key={r.id}>
                <span><strong>{r.slotLabel}</strong> — {r.value} mg/dl</span>
                {editingId === r.id ? (
                  <span>
                    <input
                      type="number" min="40" max="600" value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                    />{' '}
                    <button onClick={() => handleSaveEdit(r.id)}>Save</button>{' '}
                    <button onClick={() => setEditingId(null)}>Cancel</button>
                  </span>
                ) : (
                  <span>
                    <button onClick={() => { setEditingId(r.id); setEditValue(String(r.value)); }}>Edit</button>{' '}
                    <button onClick={() => handleDelete(r.id)}>Delete</button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Add a reading</h2>
        <form onSubmit={handleAdd} className="inline-form">
          <label>Time slot
            <select value={form.slot} onChange={(e) => setForm({ ...form, slot: e.target.value })}>
              {SLOTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          <label>Glucose (mg/dl)
            <input type="number" min="40" max="600" placeholder="e.g. 120" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
          </label>
          <button type="submit" className="primary">Add reading</button>
        </form>
        {formError && <p className="error">{formError}</p>}
        <p className="muted small">One reading per slot per day, maximum 4 per day, value between 40 and 600 mg/dl.</p>
      </section>

      {reports && (
        <section>
          <h2>Reports — {reports.date}</h2>
          <div className="report-grid">
            <StatCard title="Daily" range={`${reports.daily.start}`} stats={reports.daily} />
            <StatCard title="Month to date" range={`${reports.monthToDate.start} – ${reports.monthToDate.end}`} stats={reports.monthToDate} />
            <StatCard title="Previous month" range={`${reports.monthly.start} – ${reports.monthly.end}`} stats={reports.monthly} />
          </div>
          {reports.daily.readings.length > 0 && (
            <div className="card">
              <h3>Today's readings</h3>
              <ul className="reading-list">
                {reports.daily.readings.map((r) => (
                  <li key={r.id}><span><strong>{r.slotLabel}</strong> — {r.value} mg/dl</span></li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
