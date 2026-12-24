export type Tool = 'pen' | 'eraser'
export type Point = { x: number; y: number }
export type Stroke = {
  tool: Tool
  color: string
  size: number
  points: Point[]
}

const PAPER = '#ffffff'

/** The eraser paints paper colour, so erased areas are white in the export too. */
export function applyBrush(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = stroke.size
  ctx.strokeStyle = stroke.tool === 'eraser' ? PAPER : stroke.color
}

function paintStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  const [first, ...rest] = stroke.points
  if (!first) return
  applyBrush(ctx, stroke)
  ctx.beginPath()
  ctx.moveTo(first.x, first.y)
  // A tap has one point. A tiny line makes the round cap draw a dot.
  if (rest.length === 0) ctx.lineTo(first.x + 0.01, first.y + 0.01)
  for (const point of rest) ctx.lineTo(point.x, point.y)
  ctx.stroke()
}

export function paintAll(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: Stroke[],
) {
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, width, height)
  for (const stroke of strokes) paintStroke(ctx, stroke)
}

export const hasInk = (strokes: Stroke[]) =>
  strokes.some((stroke) => stroke.tool === 'pen')

/** Smallest size that holds the canvas and any stroke a window resize pushed outside it. */
export function exportSize(strokes: Stroke[], width: number, height: number) {
  const size = { width, height }
  for (const { tool, size: brush, points } of strokes) {
    if (tool === 'eraser') continue
    for (const { x, y } of points) {
      size.width = Math.max(size.width, Math.ceil(x + brush))
      size.height = Math.max(size.height, Math.ceil(y + brush))
    }
  }
  return size
}

/** Scales a drawing made on a `from`-sized page to fit, centred, inside `to`. */
export function fitStrokes(
  strokes: Stroke[],
  from: { width: number; height: number },
  to: { width: number; height: number },
): Stroke[] {
  const scale = Math.min(to.width / from.width, to.height / from.height)
  const left = (to.width - from.width * scale) / 2
  const top = (to.height - from.height * scale) / 2
  return strokes.map((stroke) => ({
    ...stroke,
    size: Math.max(1, stroke.size * scale),
    points: stroke.points.map(({ x, y }) => ({
      x: left + x * scale,
      y: top + y * scale,
    })),
  }))
}
