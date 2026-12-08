import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from '../store'
import { ClaudeChat, type ChatMessage } from '../claudeChat'
import { ClaudeSettings } from './ClaudeSettings'
import { Orb, type OrbMode } from './Orb'
import { useDismiss } from './dismiss'
import { isEnter } from '../keys'

/*
 * The Claude chat panel: a text-only sibling of the Gemini voice and chat panel (Assistant.tsx),
 * which it is modelled on. The two are kept apart on purpose; only one panel is open at a time.
 */

/** Things to try, each one a tool the page offers. */
const TRY = [
  'What do we have on for today?',
  'Let’s add prep time for my meetings each day this week',
  'Which goals got nothing this week?',
  'Close out my day',
  'Create a workback from my board, two months from now',
]

function Icon({ d, size = 16, weight = 1.5 }: { d: ReactNode; size?: number; weight?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d}
    </svg>
  )
}
const CLOSE = <path d="M4 4l8 8M12 4l-8 8" />
const RETURN = <path d="M13 3v5a2 2 0 0 1-2 2H4M6.5 7.5 4 10l2.5 2.5" />
const SEND = <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
const STOP = <rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor" stroke="none" />
const MORE = (
  <>
    <circle cx="3" cy="8" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="13" cy="8" r="1.4" fill="currentColor" stroke="none" />
  </>
)

/** A small glyph for what a tool did, read off the first word of its report. */
function receiptGlyph(line: string): ReactNode {
  if (/^(Added|Created|Planned|Set up|Scheduled)/.test(line)) return <path d="M8 3v10M3 8h10" />
  if (/^Moved/.test(line)) return <path d="M2.5 8h11M9.5 4l4 4-4 4" />
  if (/^(Checked|Completed|Closed|Reopened|Reviewed)/.test(line))
    return (
      <>
        <circle cx="8" cy="8" r="6.5" />
        <path d="M5.2 8.2 7.2 10.2 10.8 6.2" />
      </>
    )
  if (/^(Deleted|Removed|Cleared)/.test(line))
    return (
      <>
        <circle cx="8" cy="8" r="6.5" />
        <path d="M5 8h6" />
      </>
    )
  if (/^(Updated|Renamed|Changed|Set|Edited|Snoozed|Started)/.test(line)) return <path d="M11.5 2.5l2 2-8 8H3.5v-2zM9.5 4.5l2 2" />
  if (/^(Undid|Redid|Restored)/.test(line)) return <path d="M3 7h7a3 3 0 0 1 0 6H8M6 4 3 7l3 3" />
  return <circle cx="8" cy="8" r="2.2" fill="currentColor" stroke="none" />
}

/** Quoted names in a tool's sentence stand out; the rest stays muted. */
function emphasize(line: string): ReactNode[] {
  return line.split(/("[^"]+"|“[^”]+”)/).map((part, i) =>
    i % 2 ? <strong key={i}>{part.slice(1, -1)}</strong> : <span key={i}>{part}</span>,
  )
}

function Message({ m, undoable, onUndo }: { m: ChatMessage; undoable: boolean; onUndo: () => void }) {
  if (m.role === 'system') return <p className="assistant-msg system">{m.text}</p>
  if (m.role === 'tool') {
    const [first, ...rest] = m.text.split('\n')
    return (
      <div className={'assistant-receipt' + (m.tool?.error ? ' error' : '')} title={rest.length ? m.text : undefined}>
        <Icon d={receiptGlyph(first)} size={14} weight={1.7} />
        <span className="assistant-receipt-text">{emphasize(first)}</span>
        {undoable && (
          <button className="assistant-receipt-undo" onClick={onUndo}>
            Undo
          </button>
        )}
      </div>
    )
  }
  if (m.role === 'user') return <div className="assistant-msg user">{m.text}</div>
  return <p className="assistant-msg model">{m.text}</p>
}

export function ClaudeAssistant() {
  const open = useStore((s) => s.claudeOpen)
  const setOpen = useStore((s) => s.setClaudeOpen)
  const geminiOpen = useStore((s) => s.assistantOpen)
  const view = useStore((s) => s.view)
  const setView = useStore((s) => s.setView)
  const anthropicKey = useStore((s) => s.data.settings.anthropicKey)
  const historyHas = useStore((s) => s.historyHas)
  const historySince = useStore((s) => s.historySince)
  const undo = useStore((s) => s.undo)
  // Any change to the document re-renders, so a receipt's Undo goes away once something else changed.
  useStore((s) => s.data)

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [modelDraft, setModelDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const clientRef = useRef<ClaudeChat | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  useDismiss(menuRef, menuOpen, () => setMenuOpen(false))

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, modelDraft])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  // A new key means a new conversation with Claude; unmounting stops the current one.
  useEffect(
    () => () => {
      clientRef.current?.reset()
      clientRef.current = null
    },
    [anthropicKey],
  )

  /** The chat, made on first use; without a key the setup opens instead. */
  const client = (): ClaudeChat | null => {
    if (!anthropicKey) {
      setSettingsOpen(true)
      return null
    }
    if (clientRef.current) return clientRef.current
    const c = new ClaudeChat(anthropicKey, {
      onMessage: (m) => setMessages((prev) => [...prev, m]),
      onDraft: setModelDraft,
      onBusy: setBusy,
      onError: setFailed,
    })
    clientRef.current = c
    return c
  }

  const ask = (text: string) => client()?.send(text)

  const send = () => {
    const t = draft.trim()
    if (!t) return
    ask(t)
    setDraft('')
  }

  /** Forget the conversation: the log here and Claude's memory of it. */
  const clearHistory = () => {
    clientRef.current?.reset()
    clientRef.current = null
    setMessages([])
    setModelDraft('')
    setFailed(false)
  }

  const pick = (fn: () => void) => () => {
    setMenuOpen(false)
    fn()
  }

  const mode: OrbMode = busy && !modelDraft ? 'thinking' : modelDraft ? 'speaking' : 'idle'
  const statusLabel = !anthropicKey ? 'Not set up' : failed ? 'Something went wrong' : mode === 'thinking' ? 'Thinking' : mode === 'speaking' ? 'Replying' : 'Ready'
  const empty = messages.length === 0 && !modelDraft

  if (!open) {
    // The Gemini panel takes the corner while it is open.
    if (geminiOpen) return settingsOpen ? <ClaudeSettings onClose={() => setSettingsOpen(false)} /> : null
    return (
      <>
        <button className="assistant-launcher claude-launcher" title="Chat with Claude (⌘J)" onClick={() => setOpen(true)}>
          <Orb size={26} still />
          <span>Ask Claude…</span>
          <kbd className="key" aria-hidden="true">
            ⌘J
          </kbd>
        </button>
        {settingsOpen && <ClaudeSettings onClose={() => setSettingsOpen(false)} />}
      </>
    )
  }

  return (
    <>
      <aside
        className="assistant-panel"
        aria-label="Claude chat"
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          if (menuOpen) setMenuOpen(false)
          else setOpen(false)
        }}
      >
        <header className="assistant-head">
          <Orb size={22} mode={mode} />
          <span className={'assistant-status' + (failed ? ' error' : '')} role="status">
            {statusLabel}
          </span>
          <span className="assistant-spacer" />
          <div className="more-wrap" ref={menuRef}>
            <button
              className={'more-btn' + (menuOpen ? ' open' : '')}
              aria-label="Claude chat options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <Icon d={MORE} />
            </button>
            {menuOpen && (
              <div className="head-menu" role="menu">
                <button role="menuitem" disabled={empty} onClick={() => pick(clearHistory)()}>
                  Clear conversation history
                </button>
                <div className="menu-sep" role="separator" />
                <button role="menuitem" onClick={pick(() => setSettingsOpen(true))}>
                  {anthropicKey ? 'API key…' : 'Set up an API key…'}
                </button>
              </div>
            )}
          </div>
          <button className="more-btn" aria-label="Close" onClick={() => setOpen(false)}>
            <Icon d={CLOSE} size={14} weight={1.6} />
          </button>
        </header>

        <div className={'assistant-body' + (empty ? ' empty' : '')}>
          {empty ? (
            <>
              <div className="assistant-hero">
                <Orb size={168} mode={mode} halo />
                <h2>Ask Claude.</h2>
                <p>It works the page the way you would.</p>
              </div>
              <div className="assistant-try">
                <span className="assistant-try-label">Try</span>
                {TRY.map((t) => (
                  <button key={t} className="assistant-try-row" onClick={() => ask(t)}>
                    <span>{t}</span>
                    <Icon d={RETURN} size={14} />
                  </button>
                ))}
                <p className="assistant-try-hint">
                  See Settings ›{' '}
                  <button className="assistant-try-link" onClick={() => setView({ name: 'guide', from: view.name === 'guide' ? view.from : view })}>
                    How this works
                  </button>{' '}
                  for more suggestions.
                </p>
              </div>
            </>
          ) : (
            <div className="assistant-log">
              {messages.map((m) => (
                <Message key={m.id} m={m} undoable={!!m.tool?.changed && historyHas(m.tool.history) && historySince(m.tool.history) === 0} onUndo={() => undo()} />
              ))}
              {modelDraft && <p className="assistant-msg model live">{modelDraft}</p>}
              <div ref={endRef} />
            </div>
          )}
        </div>

        <footer className="assistant-dock">
          {anthropicKey ? (
            <div className="assistant-input-row">
              <input
                ref={inputRef}
                className="assistant-input"
                type="text"
                value={draft}
                placeholder="Ask Claude…"
                aria-label="Ask Claude something"
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (isEnter(e)) send()
                }}
              />
              {busy && !draft.trim() ? (
                <button className="assistant-mic" aria-label="Stop" title="Stop" onClick={() => clientRef.current?.stop()}>
                  <Icon d={STOP} size={16} />
                </button>
              ) : (
                <button className="assistant-mic" aria-label="Send" title="Send" disabled={!draft.trim()} onClick={send}>
                  <Icon d={SEND} size={18} weight={1.6} />
                </button>
              )}
            </div>
          ) : (
            <>
              <button className="primary-btn assistant-connect" onClick={() => setSettingsOpen(true)}>
                Connect Claude
              </button>
              <p className="assistant-connect-hint">
                Needs an Anthropic API key.{' '}
                <a className="assistant-try-link" href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener noreferrer">
                  Get one in the Claude Console
                </a>
              </p>
            </>
          )}
        </footer>
      </aside>
      {settingsOpen && <ClaudeSettings onClose={() => setSettingsOpen(false)} />}
    </>
  )
}
