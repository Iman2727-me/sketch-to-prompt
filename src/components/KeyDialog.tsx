import { useEffect, useRef, useState } from 'react'

type KeyDialogProps = {
  storedKey: string
  onSave: (key: string) => void
  onClose: () => void
}

export function KeyDialog({ storedKey, onSave, onClose }: KeyDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(storedKey)

  useEffect(() => {
    const dialog = dialogRef.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="modal"
      aria-labelledby="key-title"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSave(draft)
        }}
      >
        <h2 id="key-title">Gemini API key</h2>
        <p>
          Your sketch is sent to Google Gemini, which writes the description.
          Create a key in{' '}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
            Google AI Studio
          </a>{' '}
          and paste it here. It is saved in this browser and sent with each
          request to this app's own server, which passes it to Google and does
          not store it.
        </p>
        <input
          type="password"
          aria-label="Gemini API key"
          value={draft}
          placeholder="Paste your key"
          autoComplete="off"
          onChange={(event) => setDraft(event.target.value)}
        />
        <div className="modal-actions">
          {storedKey && (
            <button type="button" className="ghost-btn" onClick={() => onSave('')}>
              Remove key
            </button>
          )}
          <button type="button" className="ghost-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="explain-btn">
            Save key
          </button>
        </div>
      </form>
    </dialog>
  )
}
