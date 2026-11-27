import { useEffect, useRef, useState } from 'react'
import { Bot, MessageCircle, Phone, Send, Sparkles, X } from 'lucide-react'
import { apiRequest } from '../../services/api.js'
import { assistantSupport } from '../../config/siteDetails.js'

const WELCOME_MESSAGE = 'Hi! I am the MyBestResort assistant. I can help you explore resorts, activities, facilities and current pricing. You can chat in English, Hindi, Hinglish or Marathi. How can I help?'

function phoneDigits(value) {
  return String(value || '').replace(/\D/g, '')
}


function renderInlineFormatting(line, keyPrefix) {
  const normalized = line.replace(/\\([*_`])/g, '$1');
  return normalized.split(/(\*\*.*?\*\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={`${keyPrefix}-bold-${index}`}>{part.slice(2, -2)}</strong>;
    }
    return <span key={`${keyPrefix}-text-${index}`}>{part}</span>;
  });
}

function renderMessageContent(content) {
  const normalized = String(content || '')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n');
  return normalized.split('\n').map((line, index) => {
    const bullet = line.match(/^\s*[-•]\s+(.*)$/);
    if (bullet) {
      return <div className="ai-chat-bullet" key={`line-${index}`}>• {renderInlineFormatting(bullet[1], `line-${index}`)}</div>;
    }
    return <div key={`line-${index}`}>{renderInlineFormatting(line, `line-${index}`)}</div>;
  });
}

function SupportActions() {
  const phone = phoneDigits(assistantSupport.phone)
  const whatsapp = phoneDigits(assistantSupport.whatsapp || assistantSupport.phone)
  const validPhone = /^\d{10,15}$/.test(phone)
  const validWhatsApp = /^\d{10,15}$/.test(whatsapp)
  const whatsappUrl = validWhatsApp
    ? `https://wa.me/${whatsapp}?text=${encodeURIComponent('Hi, I need help with MyBestResort.')}`
    : undefined

  return (
    <div className="ai-support-actions">
      {validWhatsApp ? (
        <a className="ai-support-button ai-support-whatsapp" href={whatsappUrl} target="_blank" rel="noreferrer">
          <MessageCircle size={17} /> WhatsApp Us
        </a>
      ) : (
        <span className="ai-support-button ai-support-disabled" title="Configure VITE_SUPPORT_WHATSAPP in frontend/.env">
          <MessageCircle size={17} /> WhatsApp (not configured)
        </span>
      )}
      {validPhone ? (
        <a className="ai-support-button ai-support-call" href={`tel:${phone}`}>
          <Phone size={17} /> Call Now
        </a>
      ) : (
        <span className="ai-support-button ai-support-disabled" title="Configure VITE_SUPPORT_PHONE in frontend/.env">
          <Phone size={17} /> Call (not configured)
        </span>
      )}
    </div>
  )
}

export default function AIChatWidget() {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState([{ role: 'assistant', content: WELCOME_MESSAGE, isWelcome: true }])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [remainingReplies, setRemainingReplies] = useState(5)
  const [limitReached, setLimitReached] = useState(false)
  const [supportVisible, setSupportVisible] = useState(false)
  const [statusError, setStatusError] = useState(false)
  const listRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    let active = true
    apiRequest('/assistant/status', { credentials: 'include' })
      .then((payload) => {
        if (!active) return
        setRemainingReplies(Number(payload.remainingReplies ?? 5))
        setLimitReached(Boolean(payload.limitReached))
        if (payload.limitReached) setSupportVisible(true)
      })
      .catch(() => {
        if (active) setStatusError(true)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages, loading, supportVisible])

  useEffect(() => {
    if (isOpen) inputRef.current?.focus()
  }, [isOpen])

  async function handleSend(event) {
    event?.preventDefault()
    const content = input.trim()
    if (!content || loading || limitReached || remainingReplies <= 0) return

    const history = messages
      .filter((message) => !message.isWelcome && ['user', 'assistant'].includes(message.role))
      .slice(-6)
      .map(({ role, content: messageContent }) => ({ role, content: messageContent }))
    const nextMessages = [...messages, { role: 'user', content }]
    setMessages(nextMessages)
    setInput('')
    setLoading(true)
    setSupportVisible(false)

    try {
      const payload = await apiRequest('/assistant/chat', {
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify({ messages: [...history, { role: 'user', content }] }),
      })
      setMessages((current) => [...current, { role: 'assistant', content: payload.reply }])
      setRemainingReplies(Number(payload.remainingReplies ?? Math.max(0, remainingReplies - 1)))
      setLimitReached(Boolean(payload.limitReached))
      if (payload.limitReached) setSupportVisible(true)
    } catch (error) {
      const reachedLimit = error.payload?.code === 'ASSISTANT_SESSION_LIMIT_REACHED';
      if (reachedLimit) {
        setRemainingReplies(0)
        setLimitReached(true)
      }
      setMessages((current) => [...current, {
        role: 'assistant',
        content: reachedLimit
          ? 'You have reached the five-reply AI limit for this browser session. Our support team can help you further.'
          : 'Sorry, the AI assistant is temporarily unavailable. Please contact our support team for help.',
      }])
      setSupportVisible(true)
    } finally {
      setLoading(false)
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      handleSend()
    }
  }

  return (
    <div className="ai-widget-root">
      {isOpen && (
        <section className="ai-chat-panel" aria-label="MyBestResort AI assistant">
          <header className="ai-chat-header">
            <div className="ai-chat-brand-icon"><Bot size={21} /></div>
            <div className="ai-chat-heading">
              <strong>MyBestResort Assistant</strong>
              <span><i /> Online assistance</span>
            </div>
            <button className="ai-chat-close" type="button" aria-label="Close chat" onClick={() => setIsOpen(false)}><X size={20} /></button>
          </header>

          <div className="ai-chat-limit-row">
            <span><Sparkles size={13} /> AI replies remaining</span>
            <strong>{remainingReplies}/5</strong>
          </div>

          <div className="ai-chat-messages" ref={listRef}>
            {messages.map((message, index) => (
              <div className={`ai-chat-message ai-chat-${message.role}`} key={`${message.role}-${index}`}>
                {renderMessageContent(message.content)}
              </div>
            ))}
            {loading && <div className="ai-chat-message ai-chat-assistant ai-chat-typing">Thinking…</div>}
            {supportVisible && (
              <div className="ai-chat-support-card">
                <strong>{limitReached ? 'Need more help?' : 'Talk to our team'}</strong>
                <p>{limitReached
                  ? 'Your five AI replies are used. Our team can help with the next step.'
                  : 'Our AI service is temporarily unavailable. Human support is available.'}</p>
                <SupportActions />
              </div>
            )}
            {statusError && <p className="ai-chat-note">Your chat limit will be checked when you send your first message.</p>}
          </div>

          <form className="ai-chat-composer" onSubmit={handleSend}>
            <textarea
              ref={inputRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={limitReached ? 'AI reply limit reached' : 'Ask about resorts, activities or prices…'}
              rows={1}
              maxLength={1200}
              disabled={loading || limitReached}
              aria-label="Type your message"
            />
            <button type="submit" disabled={!input.trim() || loading || limitReached} aria-label="Send message">
              <Send size={17} />
            </button>
          </form>
          <div className="ai-chat-footnote">Please do not share phone, payment or booking details in chat.</div>
        </section>
      )}

      <button
        className={`ai-chat-launcher ${isOpen ? 'ai-chat-launcher-open' : ''}`}
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        aria-label={isOpen ? 'Close assistant' : 'Open AI assistant'}
      >
        {isOpen ? <X size={23} /> : <><MessageCircle size={22} /><span>Ask AI</span></>}
      </button>
    </div>
  )
}
