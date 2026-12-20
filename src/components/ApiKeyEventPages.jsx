import { useEffect, useState } from 'react'
import { apiRequest } from '../lib/api.js'

function Icon({ name, size = 17 }) {
  const paths = {
    lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    copy: <><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

const formatDate = (value) => {
  if (!value) return 'Never'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)
}

function ApiKeyForm({ onClose, onCreated }) {
  const [name, setName] = useState('')
  const [expiresInDays, setExpiresInDays] = useState('30')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const body = { name }
      if (expiresInDays) body.expiresInDays = Number(expiresInDays)
      const result = await apiRequest('/api-keys', { method: 'POST', body })
      onCreated(result.data)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="create-key-title">
        <div className="modal-heading">
          <div><div className="auth-kicker">EVENT INGESTION</div><h2 id="create-key-title">Create an API key</h2></div>
          <button className="icon-button" type="button" aria-label="Close dialog" onClick={onClose}>×</button>
        </div>
        <p className="modal-intro">This key authorizes event ingestion. It is separate from your webhook signing secret.</p>
        <form className="webhook-form" onSubmit={submit}>
          <label className="field"><span>Key name</span><input autoFocus minLength="2" maxLength="100" required value={name} onChange={(event) => setName(event.target.value)} placeholder="Frontend flow test" /></label>
          <label className="field"><span>Expires in</span><select value={expiresInDays} onChange={(event) => setExpiresInDays(event.target.value)}><option value="1">1 day</option><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option><option value="">Never</option></select></label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="modal-actions"><button className="button button--secondary" type="button" onClick={onClose}>Cancel</button><button className="button button--primary" disabled={busy} type="submit">{busy ? 'Creating…' : 'Create API key'}</button></div>
        </form>
      </section>
    </div>
  )
}

export function ApiKeysPage({ onKeyCreated }) {
  const [keys, setKeys] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showCreate, setShowCreate] = useState(false)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const result = await apiRequest('/api-keys?limit=100')
        if (active) {
          setKeys(result.data ?? [])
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

  async function refreshKeys() {
    setLoading(true)
    try {
      const result = await apiRequest('/api-keys?limit=100')
      setKeys(result.data ?? [])
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  function handleCreated(result) {
    setKeys((current) => [result.apiKey, ...current])
    setShowCreate(false)
    onKeyCreated(result.secret)
  }

  async function revokeKey(key) {
    if (!window.confirm(`Revoke "${key.name}"? This API key will stop working immediately.`)) return
    try {
      await apiRequest(`/api-keys/${key.id}`, { method: 'DELETE' })
      setKeys((current) => current.map((item) => item.id === key.id ? { ...item, status: 'REVOKED' } : item))
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const activeCount = keys.filter((key) => key.status === 'ACTIVE').length

  return (
    <>
      <div className="page-heading">
        <div><div className="auth-kicker">DEVELOPER ACCESS</div><h1>API keys</h1><p>Create and revoke credentials used to send events to Hookflow.</p></div>
        <button className="button button--primary" type="button" onClick={() => setShowCreate(true)}><Icon name="plus" />Create API key</button>
      </div>

      <section className="content-card api-key-card">
        <div className="section-heading">
          <div><div className="auth-kicker">CREDENTIALS</div><h2>Managed keys</h2><p>{activeCount} active key{activeCount === 1 ? '' : 's'} · full key values are never stored or shown again</p></div>
          <span className="key-count">{keys.length}</span>
        </div>
        {error && <div className="inline-error" role="alert"><span>{error}</span><button type="button" onClick={refreshKeys}>Retry</button></div>}
        {loading ? <div className="loading-state"><span className="spinner" />Loading API keys…</div> : keys.length === 0 ? (
          <div className="empty-state api-key-empty"><div className="empty-state__icon"><Icon name="lock" size={23} /></div><h3>No API keys yet</h3><p>Create a key to authenticate event ingestion. The full value is only shown once.</p><button className="button button--primary" type="button" onClick={() => setShowCreate(true)}><Icon name="plus" />Create your first key</button></div>
        ) : (
          <div className="webhook-table-wrap">
            <table className="webhook-table">
              <thead><tr><th>Name</th><th>Key prefix</th><th>Last used</th><th>Expires</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{keys.map((key) => (
                <tr key={key.id}>
                  <td><strong className="key-name">{key.name}</strong></td>
                  <td><code className="key-prefix">hf_live_{key.keyPrefix}_••••••</code></td>
                  <td className="date-cell">{formatDate(key.lastUsedAt)}</td>
                  <td className="date-cell">{formatDate(key.expiresAt)}</td>
                  <td><span className={`key-status${key.status === 'ACTIVE' ? ' key-status--active' : ''}`}>{key.status === 'ACTIVE' ? 'Active' : 'Revoked'}</span></td>
                  <td>{key.status === 'ACTIVE' && <button className="text-action" type="button" onClick={() => revokeKey(key)}>Revoke</button>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      <section className="content-card key-guide">
        <div className="auth-kicker">AUTHORIZATION</div>
        <h2>Use an API key to ingest an event</h2>
        <p>Send the full key as a bearer token to the event endpoint. Never use your webhook signing secret here.</p>
        <pre><code>Authorization: Bearer hf_live_…</code></pre>
        <div className="key-guide__foot"><span>Full API key values are displayed only at creation.</span><span>Use HTTPS in production.</span></div>
      </section>

      {showCreate && <ApiKeyForm onClose={() => setShowCreate(false)} onCreated={handleCreated} />}
    </>
  )
}

function makeIdempotencyKey() {
  return `ui:${Date.now()}:${Math.random().toString(36).slice(2, 9)}`
}

export function EventPlayground({ apiKey, webhooks, onEventCreated }) {
  const [secret, setSecret] = useState(apiKey || '')
  const [eventName, setEventName] = useState('order.created')
  const [payload, setPayload] = useState('{\n  "orderId": "ord_demo_001",\n  "amount": 42.5,\n  "currency": "USD"\n}')
  const [idempotencyKey, setIdempotencyKey] = useState(makeIdempotencyKey)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function sendEvent(event) {
    event.preventDefault()
    setError('')
    setResult(null)
    let parsedPayload

    try {
      parsedPayload = JSON.parse(payload)
    } catch {
      setError('Payload must be valid JSON.')
      return
    }

    if (!secret.trim()) {
      setError('Enter an active API key or create one in API keys.')
      return
    }
    if (!parsedPayload || Array.isArray(parsedPayload) || typeof parsedPayload !== 'object' || Object.keys(parsedPayload).length === 0) {
      setError('Payload must be a non-empty JSON object.')
      return
    }

    setBusy(true)
    try {
      const response = await apiRequest('/events', {
        method: 'POST',
        auth: false,
        headers: { Authorization: `Bearer ${secret.trim()}` },
        body: { event: eventName.trim(), payload: parsedPayload, idempotencyKey: idempotencyKey.trim() },
      })
      setResult(response.data)
      setIdempotencyKey(makeIdempotencyKey())
      onEventCreated()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const matchingWebhooks = webhooks.filter((webhook) => webhook.status === 'ACTIVE' && webhook.events.includes(eventName.trim()))

  return (
    <>
      <div className="page-heading">
        <div><div className="auth-kicker">EVENT INGESTION</div><h1>Send a test event</h1><p>Submit an event to the backend with your API key and inspect its ingestion response.</p></div>
      </div>

      <div className="event-playground-grid">
        <section className="content-card event-form-card">
          <div className="section-heading"><div><div className="auth-kicker">REQUEST</div><h2>Event payload</h2></div><span className="request-method">POST</span></div>
          <form className="event-form" onSubmit={sendEvent}>
            <label className="field"><span>API key <span className="field-hint">Only kept in this tab's memory</span></span><input autoComplete="off" type="password" value={secret} onChange={(event) => setSecret(event.target.value)} placeholder="hf_live_…" /></label>
            <label className="field"><span>Event name</span><input required maxLength="150" value={eventName} onChange={(event) => setEventName(event.target.value)} placeholder="order.created" /></label>
            <label className="field"><span>Payload <span className="field-hint">Non-empty JSON object</span></span><textarea className="payload-editor" spellCheck="false" required value={payload} onChange={(event) => setPayload(event.target.value)} rows="8" /></label>
            <label className="field"><span>Idempotency key</span><input required minLength="8" maxLength="255" value={idempotencyKey} onChange={(event) => setIdempotencyKey(event.target.value)} /></label>
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="button button--primary" disabled={busy} type="submit">{busy ? 'Sending event…' : 'Send event'}<Icon name="arrow" size={15} /></button>
          </form>
        </section>

        <div className="event-side">
          <section className={`event-match-card${matchingWebhooks.length ? ' event-match-card--ready' : ' event-match-card--empty'}`}>
            <div className="auth-kicker">DELIVERY MATCH</div>
            <h2>{matchingWebhooks.length ? `${matchingWebhooks.length} active endpoint${matchingWebhooks.length === 1 ? '' : 's'} match` : 'No active endpoint matches'}</h2>
            <p>{matchingWebhooks.length ? 'The event consumer can create deliveries for the endpoints subscribed to this event.' : 'The event can still be ingested, but no delivery will be queued until an active webhook subscribes to this exact event name.'}</p>
            <span className="event-match-name">{eventName || 'event.name'}</span>
          </section>

          <section className="content-card event-result-card">
            <div className="auth-kicker">RESPONSE</div>
            <h2>Ingestion result</h2>
            {result ? (
              <div className="event-success" role="status">
                <span className="event-success__badge">{result.duplicate ? 'DUPLICATE' : 'ACCEPTED'}</span>
                <div><strong>{result.event?.event}</strong><small>Event ID: <code>{result.event?.id}</code></small><small>Received: {new Date(result.event?.createdAt).toLocaleString()}</small></div>
                <pre>{JSON.stringify(result.event?.payload, null, 2)}</pre>
              </div>
            ) : <div className="event-result-empty"><span className="result-dot" /><p>Send an event to see the API response here.</p><small>The full API key is never included in the response.</small></div>}
          </section>

          <section className="event-flow-note"><Icon name="lock" size={15} /><span>Event ingestion uses an API key. The <code>whsec_…</code> webhook secret is for verifying signatures on delivered requests.</span></section>
        </div>
      </div>
    </>
  )
}
