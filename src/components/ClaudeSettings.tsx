import { useState } from 'react'
import { useStore } from '../store'
import { Modal } from './Modal'

/** Claude chat setup. The key is the same Anthropic key screenshot import uses, and it stays on this device. */
export function ClaudeSettings({ onClose }: { onClose: () => void }) {
  const anthropicKey = useStore((s) => s.data.settings.anthropicKey)
  const setAnthropicKey = useStore((s) => s.setAnthropicKey)
  const [keyInput, setKeyInput] = useState(anthropicKey ?? '')

  return (
    <Modal label="Claude chat settings" onClose={onClose}>
      <div className="modal">
        <h2>Claude chat</h2>
        <p className="modal-sub">Type to your planner. Claude reads and changes it through the same tools the page offers agents.</p>

        <div className="field">
          <label>Anthropic API key</label>
          <input
            className="text-field"
            type="password"
            value={keyInput}
            placeholder="sk-ant-..."
            autoFocus
            onChange={(e) => setKeyInput(e.target.value)}
          />
          <p className="field-help">
            Create one in the{' '}
            <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
              Claude Console
            </a>
            . Screenshot import uses the same key. It is stored in this browser only and never uploaded to the cloud database.
          </p>
        </div>

        <div className="modal-actions">
          {anthropicKey && (
            <button
              className="ghost-btn danger"
              onClick={() => {
                setAnthropicKey(undefined)
                onClose()
              }}
            >
              Disconnect
            </button>
          )}
          <button className="ghost-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="primary-btn"
            disabled={!keyInput.trim()}
            onClick={() => {
              setAnthropicKey(keyInput.trim() || undefined)
              onClose()
            }}
          >
            Save key
          </button>
        </div>
      </div>
    </Modal>
  )
}
