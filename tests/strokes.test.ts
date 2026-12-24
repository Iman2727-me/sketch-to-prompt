import { describe, expect, it } from 'vitest'
import { SAMPLE_PAGE, SAMPLES } from '../src/lib/samples.ts'
import { exportSize, fitStrokes, hasInk, type Stroke } from '../src/lib/strokes.ts'

const stroke = (tool: Stroke['tool'], x: number, y: number): Stroke => ({
  tool,
  color: '#000000',
  size: 4,
  points: [{ x, y }],
})

describe('strokes', () => {
  it('counts only pen strokes as ink', () => {
    expect(hasInk([stroke('eraser', 1, 1)])).toBe(false)
    expect(hasInk([stroke('eraser', 1, 1), stroke('pen', 1, 1)])).toBe(true)
  })

  it('grows the export to include ink outside a shrunken canvas', () => {
    expect(exportSize([stroke('pen', 900, 50)], 400, 300)).toEqual({ width: 904, height: 300 })
    expect(exportSize([stroke('eraser', 900, 50)], 400, 300)).toEqual({ width: 400, height: 300 })
  })

  it('centres a drawing when fitting it', () => {
    const [fitted] = fitStrokes([stroke('pen', 50, 50)], { width: 100, height: 100 }, { width: 400, height: 200 })
    expect(fitted.points).toEqual([{ x: 200, y: 100 }])
  })
})

describe('samples', () => {
  it.each(SAMPLES)('$name stays on its page', ({ strokes }) => {
    for (const { x, y } of strokes.flatMap((item) => item.points)) {
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(SAMPLE_PAGE.width)
      expect(y).toBeGreaterThan(0)
      expect(y).toBeLessThan(SAMPLE_PAGE.height)
    }
  })
})
