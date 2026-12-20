import { useEffect, useState } from 'react'
import { apiRequest } from '../lib/api.js'

function Icon({ name, size = 17 }) {
  const paths = {
    alert: <><path d="M10.3 3.9 2.8 17a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4m0 4h.01" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

function JsonPanel({ title, value }) {
  return (
    <section className="content-card json-panel">
      <div className="auth-kicker">{title}</div>
      <pre>{JSON.stringify(value, null, 2)}</pre>
    </section>
  )
}

export function DeliveryLookupPage() {
  const [deliveryId, setDeliveryId] = useState('')
  const [attempts, setAttempts] = useState(null)
  const [timeline, setTimeline] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function lookup(event) {
    event.preventDefault()
    setError('')
    setAttempts(null)
    setTimeline(null)
    setBusy(true)
    try {
      const [attemptResult, timelineResult] = await Promise.all([
        apiRequest(`/deliveries/${encodeURIComponent(deliveryId.trim())}/attempts`),
        apiRequest(`/deliveries/${encodeURIComponent(deliveryId.trim())}/logs`),
      ])
      setAttempts(attemptResult.data)
      setTimeline(timelineResult.data)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="page-heading"><div><div className="auth-kicker">DELIVERY OPERATIONS</div><h1>Delivery lookup</h1><p>Inspect a delivery's attempt history and event timeline by delivery ID.</p></div></div>
      <section className="content-card lookup-card">
        <form className="lookup-form" onSubmit={lookup}>
          <label className="field"><span>Delivery ID</span><input required value={deliveryId} onChange={(event) => setDeliveryId(event.target.value)} placeholder="Paste a delivery ID" /></label>
          <button className="button button--primary" disabled={busy} type="submit"><Icon name="search" />{busy ? 'Loading…' : 'Find delivery'}</button>
        </form>
        <p className="field-hint lookup-hint">The backend exposes attempts and timeline by ID. Delivery IDs are listed in the dead-letter queue when a delivery fails.</p>
        {error && <div className="form-error" role="alert">{error}</div>}
      </section>
      {attempts && timeline && <div className="operations-grid"><JsonPanel title={`ATTEMPTS · ${attempts.totalAttempts}`} value={attempts} /><JsonPanel title="DELIVERY TIMELINE" value={timeline} /></div>}
    </>
  )
}

export function DeadLettersPage() {
  const [deliveries, setDeliveries] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState(null)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const result = await apiRequest('/dlq?limit=100')
        if (active) {
          setDeliveries(result.data ?? [])
          setError('')
        }
      } catch (requestError) {
        if (active) setError(requestError.message)
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [])

  async function refresh() {
    setLoading(true)
    try {
      const result = await apiRequest('/dlq?limit=100')
      setDeliveries(result.data ?? [])
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  async function showDetails(delivery) {
    const id = delivery._id || delivery.id
    try {
      const result = await apiRequest(`/dlq/${encodeURIComponent(id)}`)
      setSelected(result.data)
      setMessage('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function replay(delivery) {
    const id = delivery._id || delivery.id
    if (!window.confirm(`Replay delivery ${id}? This will queue another attempt.`)) return
    try {
      const result = await apiRequest(`/dlq/${encodeURIComponent(id)}/replay`, { method: 'POST' })
      setMessage(result.message || 'Replay queued.')
      setSelected(null)
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return (
    <>
      <div className="page-heading"><div><div className="auth-kicker">FAILED DELIVERIES</div><h1>Dead letter queue</h1><p>Review deliveries that exhausted their automatic retries and replay them when ready.</p></div><button className="button button--secondary" type="button" onClick={refresh}>Refresh</button></div>
      {message && <div className="success-message" role="status">{message}</div>}
      <section className="content-card dlq-card">
        <div className="section-heading"><div><div className="auth-kicker">NEEDS ATTENTION</div><h2>Failed deliveries</h2><p>{deliveries.length} shown · replay is limited by the backend</p></div><span className="dlq-count">{deliveries.length}</span></div>
        {error && <div className="inline-error" role="alert"><span>{error}</span><button type="button" onClick={refresh}>Retry</button></div>}
        {loading ? <div className="loading-state"><span className="spinner" />Loading failed deliveries…</div> : deliveries.length === 0 && !error ? (
          <div className="empty-state"><div className="empty-state__icon"><Icon name="check" size={24} /></div><h3>Queue is clear</h3><p>Deliveries that permanently fail will appear here.</p></div>
        ) : (
          <div className="webhook-table-wrap"><table className="webhook-table">
            <thead><tr><th>Delivery ID</th><th>Attempts</th><th>Last error</th><th>Failed at</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{deliveries.map((delivery) => {
              const id = delivery._id || delivery.id
              return <tr key={id}><td><code className="delivery-id">{id}</code></td><td className="date-cell">{delivery.attempts} / {delivery.maxAttempts}</td><td className="delivery-error">{delivery.lastError || 'No error detail'}</td><td className="date-cell">{delivery.failedAt ? new Date(delivery.failedAt).toLocaleString() : '—'}</td><td><button className="text-action" type="button" onClick={() => showDetails(delivery)}>Details</button><button className="text-action replay-action" type="button" onClick={() => replay(delivery)}>Replay</button></td></tr>
            })}</tbody>
          </table></div>
        )}
      </section>
      {selected && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null) }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="dlq-detail-title"><div className="modal-heading"><div><div className="auth-kicker">DEAD LETTER</div><h2 id="dlq-detail-title">Delivery details</h2></div><button className="icon-button" aria-label="Close dialog" type="button" onClick={() => setSelected(null)}>×</button></div><pre className="detail-json">{JSON.stringify(selected, null, 2)}</pre><div className="modal-actions"><button className="button button--secondary" type="button" onClick={() => setSelected(null)}>Close</button><button className="button button--primary" type="button" onClick={() => replay(selected)}>Replay delivery</button></div></section></div>}
    </>
  )
}

export function SystemHealthPage() {
  const [health, setHealth] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const result = await apiRequest('/health', { allowHttpErrors: true })
        if (active) {
          setHealth(result.data)
          setError('')
        }
      } catch (requestError) {
        if (active) setError(requestError.message)
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [])

  async function refresh() {
    setLoading(true)
    try {
      const result = await apiRequest('/health', { allowHttpErrors: true })
      setHealth(result.data)
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  const components = health?.components ? Object.entries(health.components) : []

  return (
    <>
      <div className="page-heading"><div><div className="auth-kicker">PLATFORM STATUS</div><h1>System health</h1><p>Infrastructure and worker status reported by the Hookflow API.</p></div><button className="button button--secondary" type="button" onClick={refresh}>Refresh checks</button></div>
      {error && <div className="inline-error" role="alert"><span>{error}</span><button type="button" onClick={refresh}>Retry</button></div>}
      {loading ? <div className="loading-state content-card health-loading"><span className="spinner" />Checking system health…</div> : health && (
        <>
          <section className={`health-status-banner${health.status === 'HEALTHY' ? ' health-status-banner--good' : ' health-status-banner--bad'}`}><span className="health-status-mark"><Icon name={health.status === 'HEALTHY' ? 'check' : 'alert'} size={19} /></span><span><strong>{health.status === 'HEALTHY' ? 'All systems operational' : 'System needs attention'}</strong><small>Last checked {health.checkedAt ? new Date(health.checkedAt).toLocaleString() : '—'}</small></span><span className="health-status-value">{health.status}</span></section>
          <section className="health-components">{components.map(([name, component]) => <article className="content-card health-component" key={name}><span className={`health-component-indicator${component.status === 'HEALTHY' ? ' health-component-indicator--good' : ''}`} /><div><h2>{name.replace(/([A-Z])/g, ' $1')}</h2><p>{component.message || (component.counts ? 'Queue is responding' : 'Status reported by backend')}</p>{component.counts && <div className="queue-counts">{Object.entries(component.counts).map(([label, count]) => <span key={label}>{label}: <strong>{count}</strong></span>)}</div>}{component.workers && <div className="worker-list">{component.workers.map((worker) => <span key={worker.name}>{worker.name}: {worker.status}</span>)}</div>}</div><strong className={component.status === 'HEALTHY' ? 'health-label--good' : 'health-label--bad'}>{component.status}</strong></article>)}</section>
          {health.application && <div className="health-app-meta"><span>Environment: {health.application.environment}</span><span>Uptime: {Math.floor(health.application.uptimeSeconds / 60)} min</span><span>Node: {health.application.nodeVersion}</span></div>}
        </>
      )}
    </>
  )
}
