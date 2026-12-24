import { useEffect, useRef, useState } from 'react'
import type { ExplainResult, StatusBody } from '../shared/contract'
import { DrawingCanvas, type DrawingCanvasHandle } from './components/DrawingCanvas'
import { KeyDialog } from './components/KeyDialog'
import { copyText } from './lib/clipboard'
import {
  ExplainError,
  explainSketch,
  fetchStatus,
  getStoredApiKey,
  setStoredApiKey,
} from './lib/explain'
import { SAMPLE_PAGE, SAMPLES, type Sample } from './lib/samples'
import type { Tool } from './lib/strokes'
import './App.css'

const COLORS = [
  { name: 'Ink', value: '#132329' },
  { name: 'Teal', value: '#1f9e90' },
  { name: 'Orange', value: '#ff6b4a' },
  { name: 'Blue', value: '#2a6f97' },
  { name: 'Violet', value: '#6c63ff' },
]

type Result = ExplainResult & { isExample: boolean }

export default function App() {
  const [tool, setTool] = useState<Tool>('pen')
  const [color, setColor] = useState(COLORS[0].value)
  const [size, setSize] = useState(8)
  const [allowFingerDrawing, setAllowFingerDrawing] = useState(false)
  const [touchIgnored, setTouchIgnored] = useState(false)
  const [isEmpty, setIsEmpty] = useState(true)
  /** The sample on the canvas, for as long as nobody changes it. */
  const [sample, setSample] = useState<Sample | null>(null)

  const [status, setStatus] = useState<StatusBody | null>(null)
  const [apiKey, setApiKey] = useState(getStoredApiKey)
  const [keyDialogOpen, setKeyDialogOpen] = useState(false)

  const [result, setResult] = useState<Result | null>(null)
  const [showReasoning, setShowReasoning] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  const canvasRef = useRef<DrawingCanvasHandle>(null)
  const requestRef = useRef<AbortController | null>(null)

  useEffect(() => {
    fetchStatus().then(setStatus, () => setStatus(null))
    return () => requestRef.current?.abort()
  }, [])

  const usesGemini = status?.provider !== 'compatible'
  const isLive = Boolean(status?.ready || (usesGemini && apiKey))

  const resetOutput = () => {
    requestRef.current?.abort()
    requestRef.current = null
    setLoading(false)
    setResult(null)
    setShowReasoning(false)
    setError('')
    setCopied(false)
  }

  const loadSample = (next: Sample) => {
    resetOutput()
    canvasRef.current?.load(next.strokes, SAMPLE_PAGE)
    setSample(next)
  }

  const handleExplain = async () => {
    resetOutput()
    if (sample && !isLive) {
      setResult({ ...sample.example, isExample: true })
      return
    }
    const image = canvasRef.current?.exportImage()
    if (!image) {
      setError('Draw something first, then explain it.')
      return
    }

    const request = new AbortController()
    requestRef.current = request
    setLoading(true)
    try {
      const next = await explainSketch(image, usesGemini ? apiKey : '', request.signal)
      if (request.signal.aborted) return
      setResult({ ...next, isExample: false })
    } catch (err) {
      if (request.signal.aborted) return
      setError(err instanceof Error ? err.message : 'Could not explain this sketch.')
      const code = err instanceof ExplainError ? err.code : null
      if (usesGemini && (code === 'missing_key' || code === 'invalid_key')) {
        setKeyDialogOpen(true)
      }
    }
    setLoading(false)
  }

  const handleCopy = async () => {
    if (!result) return
    const text = showReasoning
      ? `${result.intent}\n\n${result.reasoning}`
      : result.intent
    if (await copyText(text)) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } else {
      setError('The browser blocked copying. Select the text and copy it instead.')
    }
  }

  const saveApiKey = (key: string) => {
    setStoredApiKey(key)
    setApiKey(key.trim())
    setKeyDialogOpen(false)
    setError('')
  }

  return (
    <div className="app">
      <header className="topbar">
        <h1 className="brand">Sketch to Prompt</h1>
        <div className="topbar-actions">
          {status && (
            <span className={isLive ? 'mode live' : 'mode'}>
              {isLive ? `Live: ${status.model}` : 'Demo mode: no AI key'}
            </span>
          )}
          {usesGemini && (
            <button
              type="button"
              className="ghost-btn"
              onClick={() => setKeyDialogOpen(true)}
            >
              {apiKey ? 'API key' : 'Add API key'}
            </button>
          )}
          <button
            type="button"
            className="explain-btn"
            onClick={handleExplain}
            disabled={loading || isEmpty}
          >
            {loading ? 'Reading…' : 'Explain for AI'}
          </button>
        </div>
      </header>

      <main className="stage">
        <section className="canvas-shell" aria-label="Drawing area">
          <div className="canvas-frame">
            <DrawingCanvas
              ref={canvasRef}
              tool={tool}
              color={color}
              size={size}
              allowFingerDrawing={allowFingerDrawing}
              onEmptyChange={setIsEmpty}
              onEdit={() => setSample(null)}
              onTouchIgnored={() => setTouchIgnored(true)}
            />
            {isEmpty && (
              <div className="canvas-hint">
                <span>
                  {touchIgnored && !allowFingerDrawing
                    ? 'Touch is ignored so a resting palm does not draw. Turn on "Finger drawing" to use it.'
                    : 'Draw a diagram with a mouse or stylus, or load a sample below'}
                </span>
              </div>
            )}
          </div>

          <div className="toolbar" role="group" aria-label="Drawing tools">
            <div className="tool-group">
              <button
                type="button"
                className={tool === 'pen' ? 'tool active' : 'tool'}
                aria-pressed={tool === 'pen'}
                onClick={() => setTool('pen')}
              >
                Pen
              </button>
              <button
                type="button"
                className={tool === 'eraser' ? 'tool active' : 'tool'}
                aria-pressed={tool === 'eraser'}
                onClick={() => setTool('eraser')}
              >
                Eraser
              </button>
              <button
                type="button"
                className={allowFingerDrawing ? 'tool active' : 'tool'}
                aria-pressed={allowFingerDrawing}
                title="Off by default so resting your hand on a tablet does not draw"
                onClick={() => setAllowFingerDrawing((value) => !value)}
              >
                Finger drawing
              </button>
            </div>

            <div className="tool-group" role="group" aria-label="Stroke color">
              {COLORS.map(({ name, value }) => (
                <button
                  key={value}
                  type="button"
                  className={color === value ? 'swatch active' : 'swatch'}
                  style={{ background: value }}
                  aria-label={name}
                  aria-pressed={color === value}
                  onClick={() => {
                    setColor(value)
                    setTool('pen')
                  }}
                />
              ))}
            </div>

            <label className="size-control">
              <span>Size</span>
              <input
                type="range"
                aria-label="Brush size"
                min={2}
                max={24}
                value={size}
                onChange={(event) => setSize(Number(event.target.value))}
              />
            </label>

            <div className="tool-group">
              <button
                type="button"
                className="tool"
                onClick={() => canvasRef.current?.undo()}
              >
                Undo
              </button>
              <button
                type="button"
                className="tool"
                onClick={() => {
                  resetOutput()
                  canvasRef.current?.clear()
                  setSample(null)
                }}
              >
                Clear
              </button>
            </div>

            <div className="tool-group samples" role="group" aria-label="Samples">
              <span>Samples</span>
              {SAMPLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={sample === item ? 'tool active' : 'tool'}
                  onClick={() => loadSample(item)}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="output-shell" aria-label="AI explanation">
          <div className="output-header">
            <h2>Intent</h2>
            <div className="output-actions">
              {result && (
                <button
                  type="button"
                  className="ghost-btn"
                  aria-expanded={showReasoning}
                  onClick={() => setShowReasoning((value) => !value)}
                >
                  {showReasoning ? 'Hide reasoning' : 'Show reasoning'}
                </button>
              )}
              <button
                type="button"
                className="ghost-btn"
                onClick={handleCopy}
                disabled={!result}
              >
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          <div className="result-stack" aria-live="polite">
            {result ? (
              <>
                {result.isExample && (
                  <p className="example-note">
                    Example output, prepared in advance for this sample. No AI
                    was called.
                  </p>
                )}
                <p className="intent">{result.intent}</p>
                {showReasoning && (
                  <pre className="explanation">{result.reasoning}</pre>
                )}
              </>
            ) : (
              <p className="output-placeholder">
                After you explain a sketch, its meaning shows here.
              </p>
            )}
          </div>
        </section>
      </main>

      {keyDialogOpen && (
        <KeyDialog
          storedKey={apiKey}
          onSave={saveApiKey}
          onClose={() => setKeyDialogOpen(false)}
        />
      )}
    </div>
  )
}
