import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import {
  applyBrush,
  exportSize,
  fitStrokes,
  hasInk,
  paintAll,
  type Point,
  type Stroke,
  type Tool,
} from '../lib/strokes'

export type DrawingCanvasHandle = {
  /** PNG data URL, or null when nothing is drawn. */
  exportImage: () => string | null
  undo: () => void
  clear: () => void
  /** Replaces the drawing with strokes made on a page of the given size. */
  load: (strokes: Stroke[], page: { width: number; height: number }) => void
}

type DrawingCanvasProps = {
  tool: Tool
  color: string
  size: number
  /** When false, touches are ignored so a resting palm does not draw. */
  allowFingerDrawing: boolean
  onEmptyChange: (empty: boolean) => void
  /** The visitor drew, erased or undid something. */
  onEdit: () => void
  onTouchIgnored: () => void
  ref: Ref<DrawingCanvasHandle>
}

export function DrawingCanvas({ ref, ...props }: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const strokesRef = useRef<Stroke[]>([])
  const activePointerIdRef = useRef<number | null>(null)
  const sizeRef = useRef({ width: 1, height: 1, dpr: 1 })

  // The pointer listeners are attached once, so they read current props from here.
  const propsRef = useRef(props)
  useEffect(() => {
    propsRef.current = props
  })

  const getCtx = () => {
    const ctx = canvasRef.current?.getContext('2d', {
      alpha: false,
      desynchronized: true,
    })
    const { dpr } = sizeRef.current
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
    return ctx
  }

  const repaint = () => {
    const ctx = getCtx()
    const { width, height } = sizeRef.current
    if (ctx) paintAll(ctx, width, height, strokesRef.current)
  }

  const replaceStrokes = (strokes: Stroke[]) => {
    activePointerIdRef.current = null
    strokesRef.current = strokes
    repaint()
    propsRef.current.onEmptyChange(!hasInk(strokes))
  }

  useImperativeHandle(ref, () => ({
    exportImage: () => {
      const strokes = strokesRef.current
      if (!hasInk(strokes)) return null
      const { width, height } = exportSize(
        strokes,
        sizeRef.current.width,
        sizeRef.current.height,
      )
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      paintAll(ctx, width, height, strokes)
      return canvas.toDataURL('image/png')
    },
    undo: () => {
      if (strokesRef.current.length === 0) return
      replaceStrokes(strokesRef.current.slice(0, -1))
      propsRef.current.onEdit()
    },
    clear: () => replaceStrokes([]),
    load: (strokes, page) =>
      replaceStrokes(fitStrokes(strokes, page, sizeRef.current)),
  }))

  useEffect(() => {
    const canvas = canvasRef.current
    const parent = canvas?.parentElement
    if (!canvas || !parent) return

    const resize = () => {
      const width = Math.max(1, parent.clientWidth)
      const height = Math.max(1, parent.clientHeight)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      sizeRef.current = { width, height, dpr }
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      repaint()
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(parent)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    let origin = { left: 0, top: 0 }
    let last: Point = { x: 0, y: 0 }

    const toPoint = (event: PointerEvent): Point => ({
      x: event.clientX - origin.left,
      y: event.clientY - origin.top,
    })

    const drawTo = (ctx: CanvasRenderingContext2D, stroke: Stroke, to: Point) => {
      applyBrush(ctx, stroke)
      ctx.beginPath()
      ctx.moveTo(last.x, last.y)
      ctx.lineTo(to.x, to.y)
      ctx.stroke()
    }

    const onPointerDown = (event: PointerEvent) => {
      event.preventDefault()
      const { tool, color, size, allowFingerDrawing, onEmptyChange, onEdit, onTouchIgnored } =
        propsRef.current
      if (event.pointerType === 'touch' && !allowFingerDrawing) {
        onTouchIgnored()
        return
      }
      if (activePointerIdRef.current !== null) return

      activePointerIdRef.current = event.pointerId
      origin = canvas.getBoundingClientRect()
      canvas.setPointerCapture(event.pointerId)

      last = toPoint(event)
      const stroke: Stroke = { tool, color, size, points: [last] }
      strokesRef.current = [...strokesRef.current, stroke]
      const ctx = getCtx()
      if (ctx) drawTo(ctx, stroke, { x: last.x + 0.01, y: last.y + 0.01 })
      onEmptyChange(!hasInk(strokesRef.current))
      onEdit()
    }

    const onPointerMove = (event: PointerEvent) => {
      if (activePointerIdRef.current !== event.pointerId) return
      event.preventDefault()
      const stroke = strokesRef.current.at(-1)
      const ctx = getCtx()
      if (!stroke || !ctx) return

      // Styluses report faster than the screen refreshes. Use every sample.
      const samples = event.getCoalescedEvents?.() ?? []
      for (const sample of samples.length > 0 ? samples : [event]) {
        const point = toPoint(sample)
        const dx = point.x - last.x
        const dy = point.y - last.y
        if (dx * dx + dy * dy < 0.2) continue
        stroke.points.push(point)
        drawTo(ctx, stroke, point)
        last = point
      }
    }

    const endStroke = (event: PointerEvent) => {
      if (activePointerIdRef.current === event.pointerId) {
        activePointerIdRef.current = null
      }
    }

    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', endStroke)
    canvas.addEventListener('pointercancel', endStroke)
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', endStroke)
      canvas.removeEventListener('pointercancel', endStroke)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      className="sketch-canvas"
      role="img"
      aria-label="Sketch canvas"
    />
  )
}
