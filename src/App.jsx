import { useCallback, useEffect, useState } from 'react'
import {
  apiRequest,
  clearAccessToken,
  clearSessionHint,
  hasSessionHint,
  refreshAccessToken,
  setAccessToken,
} from './lib/api.js'
import { ApiKeysPage, EventPlayground } from './components/ApiKeyEventPages.jsx'
import { DeadLettersPage, DeliveryLookupPage, SystemHealthPage } from './components/OperationsPages.jsx'
import AIChatPage from './components/AIChatPage.jsx'
import './App.css'

const navigation = [
  { id: 'overview', label: 'Overview', icon: 'grid' },
  { id: 'ai-assistant', label: 'AI assistant', icon: 'spark' },
  { id: 'webhooks', label: 'Webhooks', icon: 'webhook' },
  { id: 'api-keys', label: 'API keys', icon: 'lock' },
  { id: 'events', label: 'Send event', icon: 'arrow' },
  { id: 'deliveries', label: 'Delivery lookup', icon: 'clock' },
  { id: 'dead-letters', label: 'Dead letters', icon: 'alert' },
  { id: 'system-health', label: 'System health', icon: 'check' },
]

const pageTitles = Object.fromEntries(navigation.map(({ id, label }) => [id, label]))

const formatNumber = (value) => new Intl.NumberFormat().format(value ?? 0)

const formatDate = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function Icon({ name, size = 18 }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" /></>,
    webhook: <><circle cx="12" cy="12" r="2.5" /><path d="M10 10 7.8 6.2a2.5 2.5 0 1 0-2.2 1.3h1.2M14 10l2.2-3.8a2.5 2.5 0 1 1 2.2 1.3h-1.2M10 14l-2.2 3.8a2.5 2.5 0 1 1-2.2-1.3h1.2M14 14l2.2 3.8a2.5 2.5 0 1 0 2.2-1.3h-1.2" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.5 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.5-3" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    alert: <><path d="M10.3 3.9 2.8 17a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4m0 4h.01" /></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    copy: <><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
    lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
  }

  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  )
}

function Brand({ compact = false }) {
  return (
    <div className={`brand${compact ? ' brand--compact' : ''}`}>
      <span className="brand-mark"><Icon name="webhook" size={21} /></span>
      <span>hook<span>flow</span></span>
    </div>
  )
}

function AuthScreen({ onAuthenticated, initialError }) {
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState(initialError || '')
  const [busy, setBusy] = useState(false)

  const isRegister = mode === 'register'

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)

    try {
      if (isRegister) {
        await apiRequest('/auth/register', {
          method: 'POST',
          auth: false,
          body: { name: form.name, email: form.email, password: form.password },
        })
      }

      const result = await apiRequest('/auth/login', {
        method: 'POST',
        auth: false,
        headers: { 'X-Auth-Transport': 'cookie' },
        body: { email: form.email, password: form.password },
      })

      setAccessToken(result.data.tokens.accessToken)
      onAuthenticated(result.data.user)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-story">
        <Brand />
        <div className="auth-story__content">
          <div className="eyebrow"><span className="eyebrow-dot" /> WEBHOOK DELIVERY, IN FOCUS</div>
          <h1>Every event.<br />Right on time.</h1>
          <p>One clear place to manage your endpoints, follow delivery health, and keep integrations moving.</p>
          <div className="auth-proof">
            <div className="proof-avatars"><span>JD</span><span>MK</span><span>AL</span></div>
            <span>Built for teams shipping reliable events</span>
          </div>
        </div>
        <div className="auth-story__footer">Reliable event delivery starts here.</div>
      </div>

      <section className="auth-panel">
        <div className="auth-panel__mobile-brand"><Brand /></div>
        <div className="auth-form-wrap">
          <div className="auth-kicker">YOUR WORKSPACE</div>
          <h2>{isRegister ? 'Create your account' : 'Welcome back'}</h2>
          <p className="auth-intro">{isRegister ? 'Start building dependable webhook workflows.' : 'Sign in to pick up where you left off.'}</p>

          <form className="auth-form" onSubmit={handleSubmit}>
            {isRegister && (
              <label className="field">
                <span>Your name</span>
                <input autoComplete="name" minLength="2" maxLength="80" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Jordan Lee" />
              </label>
            )}
            <label className="field">
              <span>Email address</span>
              <input autoComplete="email" type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="you@company.com" />
            </label>
            <label className="field">
              <span>Password</span>
              <input autoComplete={isRegister ? 'new-password' : 'current-password'} type="password" minLength={isRegister ? 8 : undefined} required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder={isRegister ? 'At least 8 characters' : 'Enter your password'} />
            </label>

            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="button button--primary button--wide" disabled={busy} type="submit">
              {busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
              {!busy && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <p className="auth-switch">
            {isRegister ? 'Already have an account?' : 'New to Hookflow?'}
            <button type="button" onClick={() => { setMode(isRegister ? 'login' : 'register'); setError('') }}>
              {isRegister ? 'Sign in' : 'Create an account'}
            </button>
          </p>
          <div className="auth-security"><Icon name="lock" size={14} /> Your session is protected with secure, httpOnly cookies.</div>
        </div>
      </section>
    </main>
  )
}

function StatCard({ label, value, detail, icon, tone }) {
  return (
    <article className="stat-card">
      <div className={`stat-icon stat-icon--${tone}`}><Icon name={icon} /></div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-detail">{detail}</div>
    </article>
  )
}

function WebhookForm({ onClose, onCreated }) {
  const [form, setForm] = useState({ name: '', url: '', description: '', events: 'order.created' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const events = form.events.split(/[,\n]/).map((eventName) => eventName.trim()).filter(Boolean)
      const result = await apiRequest('/webhooks', {
        method: 'POST',
        body: { name: form.name, url: form.url, description: form.description || undefined, events },
      })
      onCreated(result.data)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="create-webhook-title">
        <div className="modal-heading">
          <div>
            <div className="auth-kicker">NEW DESTINATION</div>
            <h2 id="create-webhook-title">Add a webhook</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close dialog" onClick={onClose}><Icon name="close" /></button>
        </div>
        <p className="modal-intro">Choose where Hookflow should deliver your events.</p>
        <form className="webhook-form" onSubmit={handleSubmit}>
          <label className="field"><span>Name</span><input autoFocus minLength="2" maxLength="100" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Production API" /></label>
          <label className="field"><span>Endpoint URL</span><input type="url" required value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} placeholder="https://api.example.com/webhooks" /></label>
          <label className="field"><span>Events <span className="field-hint">Separate multiple events with commas</span></span><textarea required value={form.events} onChange={(event) => setForm({ ...form, events: event.target.value })} placeholder="order.created, payment.succeeded" rows="2" /></label>
          <label className="field"><span>Description <span className="field-hint">Optional</span></span><textarea maxLength="500" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What this endpoint is used for" rows="2" /></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="modal-actions">
            <button className="button button--secondary" type="button" onClick={onClose}>Cancel</button>
            <button className="button button--primary" disabled={busy} type="submit">{busy ? 'Creating…' : 'Create webhook'}{!busy && <span aria-hidden="true">→</span>}</button>
          </div>
        </form>
      </section>
    </div>
  )
}

function SecretDialog({ secret, title, description, onClose }) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState('')

  async function copySecret() {
    try {
      await navigator.clipboard.writeText(secret)
      setCopied(true)
      setCopyError('')
    } catch {
      setCopyError('Clipboard access failed. Select the secret above and copy it manually.')
    }
  }

  return (
    <div className="modal-backdrop">
      <section className="modal-card secret-dialog" role="dialog" aria-modal="true" aria-labelledby="secret-title">
        <div className="secret-icon"><Icon name="lock" size={22} /></div>
        <div className="auth-kicker">SAVE THIS SECRET NOW</div>
        <h2 id="secret-title">{title}</h2>
        <p className="modal-intro">{description}</p>
        <div className="secret-value">{secret}</div>
        {copyError && <div className="form-error" role="alert">{copyError}</div>}
        <div className="modal-actions">
          <button className="button button--secondary" type="button" onClick={onClose}>Done</button>
          <button className="button button--primary" type="button" onClick={copySecret}><Icon name="copy" size={16} />{copied ? 'Copied' : 'Copy secret'}</button>
        </div>
      </section>
    </div>
  )
}

function WebhookList({ webhooks, loading, error, onCreate, onRefresh, onChange, onDelete }) {
  return (
    <section className="content-card webhook-list-card">
      <div className="section-heading">
        <div>
          <div className="auth-kicker">DESTINATIONS</div>
          <h2>Your webhooks</h2>
          <p>Endpoints receiving your subscribed events.</p>
        </div>
        <button className="button button--primary" type="button" onClick={onCreate}><Icon name="plus" />Add endpoint</button>
      </div>

      {error && <div className="inline-error" role="alert"><span>{error}</span><button type="button" onClick={onRefresh}>Try again</button></div>}
      {loading ? (
        <div className="loading-state"><span className="spinner" />Loading endpoints…</div>
      ) : webhooks.length === 0 && !error ? (
        <div className="empty-state">
          <div className="empty-state__icon"><Icon name="webhook" size={24} /></div>
          <h3>No webhooks yet</h3>
          <p>Add your first endpoint to start receiving events from Hookflow.</p>
          <button className="button button--primary" type="button" onClick={onCreate}><Icon name="plus" />Create your first webhook</button>
        </div>
      ) : (
        <div className="webhook-table-wrap">
          <table className="webhook-table">
            <thead><tr><th>Endpoint</th><th>Subscribed events</th><th>Status</th><th>Added</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {webhooks.map((webhook) => (
                <tr key={webhook.id}>
                  <td>
                    <div className="endpoint-name"><span className="endpoint-avatar"><Icon name="webhook" size={16} /></span><span><strong>{webhook.name}</strong><small>{webhook.url}</small></span></div>
                  </td>
                  <td><div className="event-tags">{webhook.events.slice(0, 2).map((eventName) => <span className="event-tag" key={eventName}>{eventName}</span>)}{webhook.events.length > 2 && <span className="event-tag event-tag--more">+{webhook.events.length - 2}</span>}</div></td>
                  <td><button className={`status-pill status-pill--${webhook.status.toLowerCase()}`} type="button" onClick={() => onChange(webhook)} aria-label={`Set ${webhook.name} ${webhook.status === 'ACTIVE' ? 'inactive' : 'active'}`}><span />{webhook.status === 'ACTIVE' ? 'Active' : 'Paused'}</button></td>
                  <td className="date-cell">{formatDate(webhook.createdAt)}</td>
                  <td><button className="text-action" type="button" onClick={() => onDelete(webhook)} aria-label={`Delete ${webhook.name}`}>Delete</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function Dashboard({ user, onLogout }) {
  const [page, setPage] = useState('overview')
  const [metrics, setMetrics] = useState(null)
  const [webhooks, setWebhooks] = useState([])
  const [metricsError, setMetricsError] = useState('')
  const [webhooksError, setWebhooksError] = useState('')
  const [metricsLoading, setMetricsLoading] = useState(true)
  const [webhooksLoading, setWebhooksLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [newSecret, setNewSecret] = useState('')
  const [secretTitle, setSecretTitle] = useState('')
  const [secretDescription, setSecretDescription] = useState('')
  const [secretFollowUp, setSecretFollowUp] = useState(false)
  const [eventApiKey, setEventApiKey] = useState('')
  const [toast, setToast] = useState('')

  const loadMetrics = useCallback(async () => {
    try {
      const result = await apiRequest('/metrics/deliveries')
      setMetrics(result.data)
      setMetricsError('')
    } catch (error) {
      setMetricsError(error.message)
    } finally {
      setMetricsLoading(false)
    }
  }, [])

  const loadWebhooks = useCallback(async () => {
    try {
      const result = await apiRequest('/webhooks?limit=100')
      setWebhooks(result.data ?? [])
      setWebhooksError('')
    } catch (error) {
      setWebhooksError(error.message)
    } finally {
      setWebhooksLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true

    async function loadInitialData() {
      const [metricsResult, webhooksResult] = await Promise.allSettled([
        apiRequest('/metrics/deliveries'),
        apiRequest('/webhooks?limit=100'),
      ])

      if (!active) return

      if (metricsResult.status === 'fulfilled') {
        setMetrics(metricsResult.value.data)
      } else {
        setMetricsError(metricsResult.reason.message)
      }
      setMetricsLoading(false)

      if (webhooksResult.status === 'fulfilled') {
        setWebhooks(webhooksResult.value.data ?? [])
      } else {
        setWebhooksError(webhooksResult.reason.message)
      }
      setWebhooksLoading(false)
    }

    loadInitialData()
    return () => { active = false }
  }, [])

  function retryMetrics() {
    setMetricsLoading(true)
    loadMetrics()
  }

  function retryWebhooks() {
    setWebhooksLoading(true)
    loadWebhooks()
  }

  function refreshOverview() {
    setMetricsLoading(true)
    setWebhooksLoading(true)
    loadMetrics()
    loadWebhooks()
  }

  function notify(message) {
    setToast(message)
    window.setTimeout(() => setToast(''), 3200)
  }

  async function changeWebhookStatus(webhook) {
    const status = webhook.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
    try {
      const result = await apiRequest(`/webhooks/${webhook.id}/status`, { method: 'PATCH', body: { status } })
      setWebhooks((current) => current.map((item) => item.id === webhook.id ? result.data : item))
      notify(`${webhook.name} ${status === 'ACTIVE' ? 'activated' : 'paused'}.`)
    } catch (error) {
      setWebhooksError(error.message)
    }
  }

  async function deleteWebhook(webhook) {
    if (!window.confirm(`Delete "${webhook.name}"? This cannot be undone.`)) return
    try {
      await apiRequest(`/webhooks/${webhook.id}`, { method: 'DELETE' })
      setWebhooks((current) => current.filter((item) => item.id !== webhook.id))
      notify(`${webhook.name} deleted.`)
    } catch (error) {
      setWebhooksError(error.message)
    }
  }

  function handleCreated(result) {
    setWebhooks((current) => [result.webhook, ...current])
    setShowCreate(false)
    setNewSecret(result.secret)
    setSecretTitle('Webhook created')
    setSecretDescription('This webhook signing secret is shown only once. Store it somewhere safe before closing this window.')
    setSecretFollowUp(false)
    notify('Webhook endpoint created.')
  }

  function handleApiKeyCreated(secret) {
    setEventApiKey(secret)
    setNewSecret(secret)
    setSecretTitle('API key created')
    setSecretDescription('This API key is shown only once. It is also ready in the event playground for this tab.')
    setSecretFollowUp(true)
  }

  function closeSecretDialog() {
    setNewSecret('')
    if (secretFollowUp) setPage('events')
    setSecretFollowUp(false)
  }

  const totalDeliveries = metrics?.totalDeliveries ?? 0
  const failedDeliveries = metrics?.failed ?? 0
  const pendingDeliveries = (metrics?.pending ?? 0) + (metrics?.processing ?? 0) + (metrics?.retrying ?? 0)

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand"><Brand /></div>
        <div className="workspace-switcher">
          <span className="workspace-mark">W</span>
          <span className="workspace-copy"><strong>My workspace</strong><small>Personal workspace</small></span>
          <span className="workspace-chevron">⌄</span>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navigation.map((item) => (
            <button className={`nav-item${page === item.id ? ' nav-item--active' : ''}`} key={item.id} type="button" onClick={() => setPage(item.id)}>
              <Icon name={item.icon} size={17} />{item.label}
              {item.id === 'webhooks' && <span className="nav-count">{webhooks.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-card__icon">?</span><span><strong>Need a hand?</strong><small>Read the Hookflow docs</small></span><Icon name="arrow" size={14} /></div>
          <button className="user-menu" type="button" onClick={onLogout}>
            <span className="user-avatar">{(user.name || user.email).slice(0, 1).toUpperCase()}</span>
            <span className="user-copy"><strong>{user.name || 'Hookflow user'}</strong><small>{user.email}</small></span>
            <Icon name="logout" size={16} />
          </button>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="breadcrumb-separator">/</span><strong>{pageTitles[page]}</strong></div>
          <div className="topbar-right"><span className="api-indicator"><span />API connected</span><span className="topbar-divider" /><span className="topbar-avatar">{(user.name || user.email).slice(0, 1).toUpperCase()}</span></div>
        </header>

        <div className="page-content">
          {page === 'overview' ? (
            <>
              <div className="page-heading">
                <div><div className="auth-kicker">{new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date()).toUpperCase()}</div><h1>Good to see you, {user.name?.split(' ')[0] || 'there'} <span className="heading-wave">✳</span></h1><p>Here’s what’s happening across your webhook workspace.</p></div>
                <div className="page-actions">
                  <button className="button button--secondary" type="button" onClick={refreshOverview}><Icon name="refresh" size={15} />Refresh data</button>
                  <button className="button button--primary" type="button" onClick={() => { setPage('webhooks'); setShowCreate(true) }}><Icon name="plus" />Add endpoint</button>
                </div>
              </div>

              {metricsError && <div className="inline-error metrics-error" role="alert"><span>Couldn’t load delivery metrics: {metricsError}</span><button type="button" onClick={retryMetrics}>Retry</button></div>}
              <section className="stats-grid" aria-label="Delivery metrics">
                <StatCard label="Total deliveries" value={metricsLoading ? '—' : formatNumber(totalDeliveries)} detail="Across all your endpoints" icon="arrow" tone="blue" />
                <StatCard label="Successful" value={metricsLoading ? '—' : `${metrics?.successRate ?? 0}%`} detail={`${formatNumber(metrics?.succeeded)} delivered successfully`} icon="check" tone="green" />
                <StatCard label="Needs attention" value={metricsLoading ? '—' : formatNumber(failedDeliveries)} detail="Failed delivery attempts" icon="alert" tone="orange" />
                <StatCard label="In progress" value={metricsLoading ? '—' : formatNumber(pendingDeliveries)} detail="Pending, processing or retrying" icon="clock" tone="purple" />
              </section>

              <div className="overview-grid">
                <section className="content-card activity-card">
                  <div className="section-heading section-heading--compact"><div><div className="auth-kicker">DELIVERY HEALTH</div><h2>At a glance</h2></div><span className="live-tag"><span />LIVE DATA</span></div>
                  <div className="health-summary">
                    <div className="health-rate">{metricsLoading ? '—' : `${metrics?.successRate ?? 0}`}<span>%</span></div>
                    <div className="health-copy"><strong>Delivery success rate</strong><span>Overall success rate across your deliveries</span></div>
                  </div>
                  <div className="health-bar" role="img" aria-label={`${metrics?.successRate ?? 0}% delivery success rate`}><span style={{ width: `${Math.min(100, Math.max(0, metrics?.successRate ?? 0))}%` }} /></div>
                  <div className="health-legend"><span><i className="legend-dot legend-dot--green" />{formatNumber(metrics?.succeeded)} successful</span><span><i className="legend-dot legend-dot--red" />{formatNumber(metrics?.failed)} failed</span></div>
                  <div className="activity-footer"><span>{formatNumber(metrics?.totalAttempts)} total delivery attempts</span><button type="button" onClick={() => setPage('webhooks')}>Manage endpoints <Icon name="arrow" size={14} /></button></div>
                </section>

                <section className="content-card endpoint-summary">
                  <div className="section-heading section-heading--compact"><div><div className="auth-kicker">YOUR INTEGRATIONS</div><h2>Endpoints</h2></div><button className="icon-button" aria-label="View all webhooks" type="button" onClick={() => setPage('webhooks')}><Icon name="arrow" size={17} /></button></div>
                  <div className="endpoint-total"><strong>{webhooksLoading ? '—' : webhooks.length}</strong><span>configured endpoints</span></div>
                  {webhooksError ? <div className="compact-error" role="alert">{webhooksError}<button type="button" onClick={retryWebhooks}>Retry</button></div> : webhooks.length ? (
                    <div className="endpoint-preview">{webhooks.slice(0, 3).map((webhook) => <div className="preview-row" key={webhook.id}><span className="preview-mark"><Icon name="webhook" size={15} /></span><span className="preview-copy"><strong>{webhook.name}</strong><small>{webhook.url}</small></span><span className={`mini-status${webhook.status === 'ACTIVE' ? ' mini-status--active' : ''}`} title={webhook.status} /></div>)}</div>
                  ) : !webhooksLoading && <div className="no-endpoints">Create your first endpoint to get started.</div>}
                  <button className="endpoint-link" type="button" onClick={() => setPage('webhooks')}>View all endpoints <Icon name="arrow" size={14} /></button>
                </section>
              </div>

              <section className="content-card getting-started">
                <div className="getting-started__badge">QUICK START</div>
                <div className="getting-started__copy"><h2>Connect your first endpoint</h2><p>Create a destination for your events and choose which event types it should receive.</p></div>
                <button className="button button--secondary" type="button" onClick={() => { setPage('webhooks'); setShowCreate(true) }}>Set up an endpoint <Icon name="arrow" size={15} /></button>
                <div className="getting-started__decoration" aria-hidden="true"><span /><span /><span /></div>
              </section>
            </>
          ) : page === 'webhooks' ? (
            <>
              <div className="page-heading page-heading--webhooks">
                <div><div className="auth-kicker">INTEGRATIONS</div><h1>Webhooks</h1><p>Manage the endpoints that receive your events.</p></div>
                <button className="button button--primary" type="button" onClick={() => setShowCreate(true)}><Icon name="plus" />Add endpoint</button>
              </div>
              <WebhookList webhooks={webhooks} loading={webhooksLoading} error={webhooksError} onCreate={() => setShowCreate(true)} onRefresh={retryWebhooks} onChange={changeWebhookStatus} onDelete={deleteWebhook} />
              <div className="webhook-note"><Icon name="lock" size={15} /><span>Webhook signing secrets are only shown once. Keep them somewhere secure.</span></div>
            </>
          ) : page === 'api-keys' ? (
            <ApiKeysPage onKeyCreated={handleApiKeyCreated} />
          ) : page === 'ai-assistant' ? (
            <AIChatPage />
          ) : page === 'events' ? (
            <EventPlayground apiKey={eventApiKey} webhooks={webhooks} onEventCreated={() => { loadMetrics(); loadWebhooks() }} />
          ) : page === 'deliveries' ? (
            <DeliveryLookupPage />
          ) : page === 'dead-letters' ? (
            <DeadLettersPage />
          ) : (
            <SystemHealthPage />
          )}
          <footer className="page-footer"><span>Hookflow <span className="footer-dot">·</span> Reliable event delivery</span><span>API v1</span></footer>
        </div>
      </main>

      {showCreate && <WebhookForm onClose={() => setShowCreate(false)} onCreated={handleCreated} />}
      {newSecret && <SecretDialog secret={newSecret} title={secretTitle} description={secretDescription} onClose={closeSecretDialog} />}
      {toast && <div className="toast" role="status"><span className="toast-check"><Icon name="check" size={14} /></span>{toast}</div>}
    </div>
  )
}

function App() {
  const [user, setUser] = useState(null)
  const [checkingSession, setCheckingSession] = useState(hasSessionHint)
  const [sessionMessage, setSessionMessage] = useState('')

  useEffect(() => {
    if (!hasSessionHint()) return

    let active = true
    async function restoreSession() {
      try {
        const token = await refreshAccessToken()
        if (!token) return
        const result = await apiRequest('/users/me')
        if (active) setUser(result.data)
      } catch (error) {
        clearAccessToken()
        if (active) setSessionMessage(`Could not restore your session: ${error.message}`)
      } finally {
        if (active) setCheckingSession(false)
      }
    }
    restoreSession()
    return () => { active = false }
  }, [])

  async function logout() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' })
    } catch (error) {
      setSessionMessage(`Signed out on this device, but the server could not invalidate the session: ${error.message}`)
    } finally {
      clearAccessToken()
      clearSessionHint()
      setUser(null)
    }
  }

  if (checkingSession) {
    return <main className="session-loading"><Brand /><span className="spinner" />Restoring your workspace…</main>
  }

  return user ? <Dashboard user={user} onLogout={logout} /> : <AuthScreen onAuthenticated={setUser} initialError={sessionMessage} />
}

export default App
