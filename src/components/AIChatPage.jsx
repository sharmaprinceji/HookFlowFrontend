import { useEffect, useRef, useState } from 'react'
import { apiRequest, apiStream } from '../lib/api.js'

const suggestions = [
  'Why are some webhook deliveries failing?',
  'Show me my delivery success rate',
  'Help me investigate a delivery',
]

function ChatIcon({ name, size = 17 }) {
  const paths = {
    spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    send: <><path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13" /></>,
    message: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" /></>,
    reload: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.5 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.5-3" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    mic: <><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8" /></>,
    speaker: <><path d="M11 5 6 9H3v6h3l5 4V5Z" /><path d="M15.5 8.5a5 5 0 0 1 0 7m3-10a9 9 0 0 1 0 13" /></>,
    edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" /></>,
    trash: <><path d="M3 6h18m-2 0-.9 14H5.9L5 6m4 0V4h6v2m-5 4v6m4-6v6" /></>,
  }

  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

function getId(conversation) {
  return conversation._id || conversation.id
}

function relativeDate(value) {
  if (!value) return ''
  const time = new Date(value).getTime()
  if (Number.isNaN(time)) return ''
  const days = Math.floor((Date.now() - time) / 86_400_000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(time))
}

function visibleMessages(messages) {
  return messages
    .filter((message) => (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string')
    .map((message, index) => ({
      ...message,
      key: message.key || `${message.createdAt || 'message'}-${index}`,
    }))
}

export default function AIChatPage() {
  const [conversations, setConversations] = useState([])
  const [conversationId, setConversationId] = useState(null)
  const [messages, setMessages] = useState([])
  const [question, setQuestion] = useState('')
  const [search, setSearch] = useState('')
  const [listLoading, setListLoading] = useState(true)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [listError, setListError] = useState('')
  const [voiceError, setVoiceError] = useState('')
  const [listening, setListening] = useState(false)
  const [speakReplies, setSpeakReplies] = useState(false)
  const [streamResponses, setStreamResponses] = useState(true)
  const [renamingConversationId, setRenamingConversationId] = useState(null)
  const [voiceLanguage, setVoiceLanguage] = useState(() => {
    const browserLanguage = typeof navigator === 'undefined' ? '' : navigator.language
    if (browserLanguage.toLowerCase().startsWith('hi')) return 'hi-IN'
    return browserLanguage.toLowerCase() === 'en-us' ? 'en-US' : 'en-IN'
  })
  const [speechSupported] = useState(() => typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition))
  const [speechSynthesisSupported] = useState(() => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window)
  const scrollRef = useRef(null)
  const textareaRef = useRef(null)
  const recognitionRef = useRef(null)
  const silenceTimerRef = useRef(null)
  const requestId = useRef(0)
  const historyRequestId = useRef(0)

  async function loadConversations() {
    setListLoading(true)
    setListError('')
    try {
      const result = await apiRequest('/ai/conversations?limit=50')
      setConversations(result.data?.conversations ?? [])
    } catch (requestError) {
      setListError(requestError.message)
    } finally {
      setListLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    async function loadInitialConversations() {
      try {
        const result = await apiRequest('/ai/conversations?limit=50')
        if (active) setConversations(result.data?.conversations ?? [])
      } catch (requestError) {
        if (active) setListError(requestError.message)
      } finally {
        if (active) setListLoading(false)
      }
    }

    loadInitialConversations()
    return () => { active = false }
  }, [])

  useEffect(() => () => {
    const activeRecognition = recognitionRef.current
    recognitionRef.current = null
    activeRecognition?.abort()
    window.clearTimeout(silenceTimerRef.current)
    window.speechSynthesis?.cancel()
  }, [])

  useEffect(() => {
    const element = scrollRef.current
    if (element) element.scrollTop = element.scrollHeight
  }, [messages, sending])

  async function openConversation(id) {
    if (sending || id === conversationId) return
    window.clearTimeout(silenceTimerRef.current)
    silenceTimerRef.current = null
    const activeRecognition = recognitionRef.current
    recognitionRef.current = null
    activeRecognition?.stop()
    setListening(false)
    window.speechSynthesis?.cancel()
    const activeHistoryRequest = ++historyRequestId.current
    setConversationId(id)
    setMessages([])
    setError('')
    setHistoryLoading(true)
    try {
      const result = await apiRequest(`/ai/conversations/${encodeURIComponent(id)}`)
      if (activeHistoryRequest === historyRequestId.current) {
        setMessages(visibleMessages(result.data?.messages ?? []))
      }
    } catch (requestError) {
      if (activeHistoryRequest === historyRequestId.current) setError(requestError.message)
    } finally {
      if (activeHistoryRequest === historyRequestId.current) setHistoryLoading(false)
    }
  }

  async function renameConversation(conversation) {
    const id = getId(conversation)
    const title = window.prompt('Enter a new conversation title', conversation.title || 'New conversation')
    if (title === null || !title.trim()) return
    if (title.trim().length > 100) {
      setError('Conversation titles can be at most 100 characters.')
      return
    }
    setRenamingConversationId(id)
    setError('')
    try {
      const result = await apiRequest(`/ai/conversations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: { title: title.trim() },
      })
      setConversations((current) => current.map((item) => getId(item) === id ? result.data : item))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setRenamingConversationId(null)
    }
  }

  async function deleteConversation(conversation) {
    const id = getId(conversation)
    if (!window.confirm(`Delete "${conversation.title || 'New conversation'}" and its history? This cannot be undone.`)) return
    setRenamingConversationId(id)
    setError('')
    try {
      await apiRequest(`/ai/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' })
      setConversations((current) => current.filter((item) => getId(item) !== id))
      if (conversationId === id) {
        setConversationId(null)
        setMessages([])
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setRenamingConversationId(null)
    }
  }

  function startNewChat() {
    if (sending) return
    window.clearTimeout(silenceTimerRef.current)
    silenceTimerRef.current = null
    const activeRecognition = recognitionRef.current
    recognitionRef.current = null
    activeRecognition?.stop()
    setListening(false)
    window.speechSynthesis?.cancel()
    historyRequestId.current += 1
    setConversationId(null)
    setMessages([])
    setError('')
    setQuestion('')
    textareaRef.current?.focus()
  }

  function toggleVoiceInput() {
    if (listening) {
      window.clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
      recognitionRef.current?.stop()
      recognitionRef.current = null
      setListening(false)
      return
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setVoiceError('Voice input is not supported in this browser. Try a supported browser over HTTPS.')
      return
    }

    const recognition = new SpeechRecognition()
    const prefix = question.trim() ? `${question.trim()} ` : ''
    let transcript = ''
    recognition.lang = voiceLanguage
    recognition.interimResults = true
    recognition.continuous = false
    recognition.onresult = (event) => {
      if (recognitionRef.current !== recognition) return
      transcript = ''
      for (let index = 0; index < event.results.length; index += 1) {
        transcript += event.results[index][0].transcript
      }
      const spokenQuestion = `${prefix}${transcript}`.slice(0, 2000)
      setQuestion(spokenQuestion)
      window.clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = window.setTimeout(() => {
        silenceTimerRef.current = null
        const activeRecognition = recognitionRef.current
        recognitionRef.current = null
        activeRecognition?.stop()
        setListening(false)
        if (spokenQuestion.trim().length < 5) {
          setVoiceError('Your spoken question is too short to send. Add a few words and try again.')
          return
        }
        submitQuestion(spokenQuestion)
      }, 3000)
    }
    recognition.onerror = (event) => {
      if (recognitionRef.current !== recognition) return
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setVoiceError('Microphone access was blocked. Allow microphone access in your browser settings and try again.')
      } else if (event.error === 'no-speech') {
        setVoiceError('No speech was detected. Try speaking a little closer to your microphone.')
      } else if (event.error !== 'aborted') {
        setVoiceError('Voice input could not start. Check your microphone and try again.')
      }
    }
    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return
      recognitionRef.current = null
      if (!transcript) setListening(false)
    }
    recognitionRef.current = recognition
    setVoiceError('')
    setListening(true)
    try {
      recognition.start()
    } catch {
      recognitionRef.current = null
      setListening(false)
      setVoiceError('Voice input could not start. Check your microphone and try again.')
    }
  }

  function toggleSpokenReplies() {
    if (speakReplies) window.speechSynthesis?.cancel()
    setSpeakReplies((current) => !current)
  }

  function speakReply(text) {
    if (!speakReplies || !speechSynthesisSupported || !text.trim()) return
    window.speechSynthesis.cancel()
    const utterance = new window.SpeechSynthesisUtterance(text)
    utterance.lang = voiceLanguage
    window.speechSynthesis.speak(utterance)
  }

  async function submitQuestion(rawQuestion = question) {
    const text = rawQuestion.trim()
    if (sending || text.length < 5 || text.length > 2000) return

    window.clearTimeout(silenceTimerRef.current)
    silenceTimerRef.current = null
    const activeRecognition = recognitionRef.current
    recognitionRef.current = null
    activeRecognition?.stop()
    setListening(false)
    setVoiceError('')
    const activeRequest = ++requestId.current
    historyRequestId.current += 1
    const userMessage = { key: `user-${activeRequest}`, role: 'user', content: text, createdAt: new Date().toISOString() }
    const assistantKey = `assistant-${activeRequest}`
    setMessages((current) => [...current, userMessage, { key: assistantKey, role: 'assistant', content: '', streaming: true }])
    setQuestion('')
    setSending(true)
    setError('')
    let activeConversationId = conversationId
    let assistantText = ''

    try {
      try {
        const body = { question: text, ...(activeConversationId ? { conversationId: activeConversationId } : {}) }
        if (streamResponses) {
          await apiStream('/ai/ask/stream', {
            body,
            onEvent: (eventName, data) => {
              if (eventName === 'conversation' || eventName === 'done') {
                activeConversationId = data.conversationId || activeConversationId
                if (activeConversationId) setConversationId(activeConversationId)
              }
              if (eventName === 'chunk' && typeof data.content === 'string') {
                assistantText += data.content
                setMessages((current) => current.map((message) => message.key === assistantKey
                  ? { ...message, content: message.content + data.content }
                  : message))
              }
            },
          })
        } else {
          const result = await apiRequest('/ai/ask', { method: 'POST', body })
          assistantText = typeof result.data?.answer === 'string' ? result.data.answer : ''
          activeConversationId = result.data?.conversationId || activeConversationId
          if (activeConversationId) setConversationId(activeConversationId)
          setMessages((current) => current.map((message) => message.key === assistantKey
            ? { ...message, content: assistantText, streaming: false }
            : message))
        }
      } catch (requestError) {
        setMessages((current) => current.map((message) => message.key === assistantKey ? { ...message, streaming: false } : message))
        setError(requestError.message)
        await loadConversations()
        return
      }

      setMessages((current) => current.map((message) => message.key === assistantKey ? { ...message, streaming: false } : message))
      if (activeConversationId) {
        setConversationId(activeConversationId)
        try {
          const history = await apiRequest(`/ai/conversations/${encodeURIComponent(activeConversationId)}`)
          setMessages(visibleMessages(history.data?.messages ?? []))
        } catch (requestError) {
          setError(`Response received, but conversation history could not be refreshed: ${requestError.message}`)
        }
      }
      speakReply(assistantText)
      await loadConversations()
    } finally {
      setSending(false)
      textareaRef.current?.focus()
    }
  }

  function handleComposerKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      submitQuestion()
    }
  }

  const filteredConversations = conversations.filter((conversation) =>
    (conversation.title || 'New conversation').toLowerCase().includes(search.trim().toLowerCase()))
  const hasMessages = messages.length > 0

  return (
    <div className="ai-workspace">
      <aside className="ai-history">
        <div className="ai-history-heading">
          <div><span className="auth-kicker">HOOKFLOW ASSISTANT</span><h2>Conversations</h2></div>
          <button className="ai-new-button" type="button" onClick={startNewChat} disabled={sending} aria-label="Start a new chat" title="New chat"><ChatIcon name="plus" size={16} /></button>
        </div>
        <label className="ai-search">
          <span className="sr-only">Search conversations</span>
          <span aria-hidden="true">⌕</span>
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search conversations" />
        </label>
        <div className="ai-history-list">
          {listLoading ? <div className="ai-list-placeholder"><span className="spinner" />Loading chats…</div>
            : listError ? <div className="ai-list-error" role="alert">{listError}<button type="button" onClick={loadConversations}>Try again</button></div>
              : filteredConversations.length ? filteredConversations.map((conversation) => {
                const id = getId(conversation)
                return (
                  <div className={`ai-conversation${conversationId === id ? ' ai-conversation--active' : ''}`} key={id}>
                    <button className="ai-conversation-open" type="button" onClick={() => openConversation(id)} disabled={sending || renamingConversationId === id}>
                      <span className="ai-conversation-icon"><ChatIcon name="message" size={15} /></span>
                      <span className="ai-conversation-copy"><strong>{conversation.title || 'New conversation'}</strong><small>{relativeDate(conversation.updatedAt || conversation.createdAt)}</small></span>
                      <ChatIcon name="chevron" size={14} />
                    </button>
                    <span className="ai-conversation-actions">
                      <button type="button" aria-label={`Rename ${conversation.title || 'conversation'}`} title="Rename conversation" disabled={sending || renamingConversationId === id} onClick={() => renameConversation(conversation)}><ChatIcon name="edit" size={13} /></button>
                      <button type="button" aria-label={`Delete ${conversation.title || 'conversation'}`} title="Delete conversation" disabled={sending || renamingConversationId === id} onClick={() => deleteConversation(conversation)}><ChatIcon name="trash" size={13} /></button>
                    </span>
                  </div>
                )
              }) : <div className="ai-history-empty">{search ? 'No conversations match your search.' : 'Your saved conversations will appear here.'}</div>}
        </div>
        <div className="ai-history-foot"><span className="ai-status-dot" />Private to your Hookflow account</div>
      </aside>

      <section className="ai-chat-panel" aria-label="Hookflow AI chat">
        <header className="ai-chat-header">
          <span className="ai-avatar"><ChatIcon name="spark" size={19} /></span>
          <span><strong>Hookflow AI</strong><small>Webhook delivery assistant</small></span>
          <label className="sr-only" htmlFor="ai-response-mode">AI response mode</label>
          <select id="ai-response-mode" className="ai-response-mode" value={streamResponses ? 'stream' : 'complete'} onChange={(event) => setStreamResponses(event.target.value === 'stream')} disabled={sending}>
            <option value="stream">Live stream</option>
            <option value="complete">Complete answer</option>
          </select>
          <span className="ai-online"><i />Ready</span>
        </header>

        <div className={`ai-messages${hasMessages ? ' ai-messages--active' : ''}`} ref={scrollRef} aria-live="polite">
          {historyLoading ? <div className="ai-history-loading"><span className="spinner" />Loading conversation…</div>
            : !hasMessages ? (
              <div className="ai-welcome">
                <span className="ai-welcome-icon"><ChatIcon name="spark" size={25} /></span>
                <div className="auth-kicker">YOUR DELIVERY COPILOT</div>
                <h1>What can I help you<br />figure out?</h1>
                <p>Ask about delivery health, failed webhooks, or a specific delivery. I’ll use your Hookflow data to help investigate.</p>
                <div className="ai-suggestions">{suggestions.map((suggestion) => <button key={suggestion} type="button" onClick={() => submitQuestion(suggestion)} disabled={sending}><span>{suggestion}</span><ChatIcon name="chevron" size={14} /></button>)}</div>
              </div>
            ) : (
              <div className="ai-message-list">
                {messages.map((message) => (
                  <article className={`ai-message ai-message--${message.role}`} key={message.key}>
                    {message.role === 'assistant' && <span className="ai-message-avatar"><ChatIcon name="spark" size={14} /></span>}
                    <div className="ai-message-body">
                      <div className="ai-message-label">{message.role === 'user' ? 'You' : 'Hookflow AI'}</div>
                      <div className="ai-message-content">
                        {message.content ? <p>{message.content}</p> : message.streaming ? <span className="ai-thinking"><i /><i /><i /></span> : <p className="ai-empty-answer">No response text was returned.</p>}
                        {message.streaming && message.content && <span className="ai-cursor" aria-hidden="true" />}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
        </div>

        <div className="ai-composer-area">
          {error && <div className="ai-error" role="alert"><span>{error}</span><button type="button" onClick={() => setError('')}>Dismiss</button></div>}
          <form className="ai-composer" onSubmit={(event) => { event.preventDefault(); submitQuestion() }}>
            <label htmlFor="ai-question" className="sr-only">Ask Hookflow AI a question</label>
            <textarea id="ai-question" ref={textareaRef} rows="1" maxLength="2000" value={question} onChange={(event) => { setQuestion(event.target.value); setVoiceError('') }} onKeyDown={handleComposerKeyDown} placeholder="Ask about your webhook deliveries…" disabled={sending || historyLoading} />
            <div className="ai-composer-footer">
              <span><kbd>Enter</kbd> to send <span className="ai-composer-separator">·</span> <kbd>Shift + Enter</kbd> for a new line</span>
              <span className="ai-composer-actions">
                <label className="sr-only" htmlFor="ai-voice-language">Voice input language</label>
                <select id="ai-voice-language" className="ai-voice-language" value={voiceLanguage} onChange={(event) => setVoiceLanguage(event.target.value)} disabled={listening} title="Choose the language you'll speak">
                  <option value="en-IN">English (India)</option>
                  <option value="en-US">English (US)</option>
                  <option value="hi-IN">हिंदी / Hinglish</option>
                </select>
                <button className={`ai-voice-button${listening ? ' ai-voice-button--active' : ''}`} type="button" onClick={toggleVoiceInput} disabled={!speechSupported || sending || historyLoading} aria-label={listening ? 'Stop voice input' : 'Start voice input'} aria-pressed={listening} title={speechSupported ? (listening ? 'Stop listening' : 'Speak your question') : 'Voice input is not supported in this browser'}><ChatIcon name="mic" size={15} /></button>
                <button className={`ai-speak-button${speakReplies ? ' ai-speak-button--active' : ''}`} type="button" onClick={toggleSpokenReplies} disabled={!speechSynthesisSupported} aria-label={speakReplies ? 'Turn off spoken replies' : 'Read AI replies aloud'} aria-pressed={speakReplies} title={speechSynthesisSupported ? 'Toggle spoken AI replies' : 'Spoken replies are not supported in this browser'}><ChatIcon name="speaker" size={14} /><span>{speakReplies ? 'Replies on' : 'Read replies'}</span></button>
                <small>{question.length}/2000</small><button className="ai-send-button" type="submit" disabled={sending || question.trim().length < 5 || question.length > 2000} aria-label={sending ? 'AI is responding' : 'Send message'}>{sending ? <span className="ai-send-spinner" /> : <ChatIcon name="send" size={16} />}</button>
              </span>
            </div>
          </form>
          {(listening || voiceError || !speechSupported) && <div className={`ai-voice-status${voiceError ? ' ai-voice-status--error' : ''}`} role={voiceError ? 'alert' : 'status'}>
            {voiceError || (listening ? 'Speak naturally; your question will send automatically after 3 seconds of silence.' : 'Voice input is unavailable in this browser.')}
          </div>}
          <p className="ai-disclaimer">AI can make mistakes. Verify critical delivery details in your Hookflow dashboard.</p>
        </div>
      </section>
    </div>
  )
}
