import type { ExplainResult } from '../../shared/contract.ts'
import type { Point, Stroke } from './strokes.ts'

/** Samples are drawn on a page of this size, then scaled to fit the canvas. */
export const SAMPLE_PAGE = { width: 800, height: 460 }

export type Sample = {
  id: string
  name: string
  strokes: Stroke[]
  /** Prepared for the demo, not produced by a live model call. The UI says so. */
  example: ExplainResult
}

const INK = '#132329'
const TEAL = '#1f9e90'
const EMBER = '#ff6b4a'

type Pair = [number, number]

/** Single-line letters on a grid 4 wide and 6 high. Each array is one pen stroke. */
const GLYPHS: Record<string, Pair[][]> = {
  A: [[[0, 6], [2, 0], [4, 6]], [[0.8, 4], [3.2, 4]]],
  B: [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]], [[0, 0], [3, 0], [3.7, 1], [3.7, 2], [3, 3]]],
  C: [[[4, 1], [3, 0], [1, 0], [0, 1.5], [0, 4.5], [1, 6], [3, 6], [4, 5]]],
  D: [[[0, 0], [0, 6], [2.5, 6], [4, 4.5], [4, 1.5], [2.5, 0], [0, 0]]],
  E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3, 3]]],
  G: [[[4, 1], [3, 0], [1, 0], [0, 1.5], [0, 4.5], [1, 6], [3, 6], [4, 5], [4, 3.4], [2.4, 3.4]]],
  H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
  I: [[[2, 0], [2, 6]], [[0.8, 0], [3.2, 0]], [[0.8, 6], [3.2, 6]]],
  K: [[[0, 0], [0, 6]], [[4, 0], [0, 3.4], [4, 6]]],
  L: [[[0, 0], [0, 6], [4, 6]]],
  M: [[[0, 6], [0, 0], [2, 3.5], [4, 0], [4, 6]]],
  N: [[[0, 6], [0, 0], [4, 6], [4, 0]]],
  O: [[[1, 0], [3, 0], [4, 1.5], [4, 4.5], [3, 6], [1, 6], [0, 4.5], [0, 1.5], [1, 0]]],
  P: [[[0, 6], [0, 0], [3, 0], [4, 1], [4, 2.3], [3, 3.3], [0, 3.3]]],
  R: [[[0, 6], [0, 0], [3, 0], [4, 1], [4, 2.2], [3, 3.2], [0, 3.2]], [[2, 3.2], [4, 6]]],
  U: [[[0, 0], [0, 4.7], [1, 6], [3, 6], [4, 4.7], [4, 0]]],
  Y: [[[0, 0], [2, 3], [4, 0]], [[2, 3], [2, 6]]],
}

/** Adds points along each segment and nudges them, so lines look hand drawn. */
function wobble(corners: Pair[], amount: number): Point[] {
  const points: Point[] = []
  corners.forEach(([x, y], index) => {
    const [px, py] = corners[Math.max(0, index - 1)]
    const steps = Math.max(1, Math.round(Math.hypot(x - px, y - py) / 18))
    for (let step = index === 0 ? steps : 1; step <= steps; step += 1) {
      const sx = px + ((x - px) * step) / steps
      const sy = py + ((y - py) * step) / steps
      points.push({
        x: sx + Math.sin(sx * 0.031 + sy * 0.07) * amount,
        y: sy + Math.cos(sy * 0.037 + sx * 0.053) * amount,
      })
    }
  })
  return points
}

const line = (corners: Pair[], color = INK): Stroke => ({
  tool: 'pen',
  color,
  size: 4,
  points: wobble(corners, 2),
})

const box = (x: number, y: number, w: number, h: number, color = INK) =>
  line([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], color)

function arrow(corners: Pair[], color = INK): Stroke[] {
  const [tx, ty] = corners[corners.length - 1]
  const [fx, fy] = corners[corners.length - 2]
  const angle = Math.atan2(ty - fy, tx - fx)
  const barb = (turn: number): Pair => [
    tx - 16 * Math.cos(angle + turn),
    ty - 16 * Math.sin(angle + turn),
  ]
  return [line(corners, color), line([barb(0.5), [tx, ty], barb(-0.5)], color)]
}

/** Writes `text` centred on (cx, cy). */
function label(text: string, cx: number, cy: number, color = INK, unit = 4): Stroke[] {
  const advance = unit * 5.6
  const left = cx - (advance * text.length - unit * 1.6) / 2
  return [...text].flatMap((letter, index) =>
    GLYPHS[letter].map((stroke) => ({
      tool: 'pen' as const,
      color,
      size: 3,
      points: wobble(
        stroke.map(([x, y]) => [
          left + index * advance + x * unit,
          cy - unit * 3 + y * unit,
        ]),
        0.8,
      ),
    })),
  )
}

export const SAMPLES: Sample[] = [
  {
    id: 'login-flow',
    name: 'Login flow',
    strokes: [
      box(40, 90, 170, 90),
      ...label('LOGIN', 125, 135),
      ...arrow([[218, 135], [305, 135]]),
      line([[400, 65], [490, 135], [400, 205], [310, 135], [400, 65]], TEAL),
      ...label('CHECK', 400, 135, TEAL, 3.4),
      ...arrow([[498, 135], [585, 135]]),
      ...label('OK', 540, 108, TEAL, 3.4),
      box(592, 90, 170, 90),
      ...label('HOME', 677, 135),
      ...arrow([[400, 213], [400, 302]], EMBER),
      box(315, 310, 170, 90, EMBER),
      ...label('ERROR', 400, 355, EMBER),
      ...arrow([[307, 355], [125, 355], [125, 190]], EMBER),
    ],
    example: {
      intent:
        'A login flow. The user logs in, the login is checked, and a successful check leads to the home screen. A failed check leads to an error, which sends the user back to log in again.',
      reasoning: [
        '## Sketch type',
        'Flowchart, read left to right, with a failure loop underneath.',
        '',
        '## Elements',
        '- LOGIN: rectangle, top left. The starting point.',
        '- CHECK: teal diamond, top centre. A decision.',
        '- HOME: rectangle, top right. The success outcome.',
        '- ERROR: orange rectangle, below CHECK. The failure outcome.',
        '',
        '## Connections',
        '- LOGIN to CHECK.',
        '- CHECK to HOME, labelled OK.',
        '- CHECK down to ERROR, in orange and unlabelled.',
        '- ERROR left and up to LOGIN, in orange.',
        '',
        '## Ambiguity',
        '- The arrow to ERROR has no label. Failure is inferred from the box name and the OK label on the other branch.',
        '- Nothing shows a limit on how often the loop can repeat.',
      ].join('\n'),
    },
  },
  {
    id: 'web-service',
    name: 'Web service',
    strokes: [
      box(40, 180, 150, 90),
      ...label('APP', 115, 225),
      ...arrow([[198, 225], [310, 225]]),
      box(318, 180, 150, 90, TEAL),
      ...label('API', 393, 225, TEAL),
      ...arrow([[476, 205], [592, 120]]),
      ...arrow([[476, 245], [592, 335]]),
      box(600, 60, 160, 90, EMBER),
      ...label('CACHE', 680, 105, EMBER),
      line([[600, 310], [640, 296], [720, 296], [760, 310], [720, 324], [640, 324], [600, 310]]),
      line([[600, 310], [600, 390], [640, 406], [720, 406], [760, 390], [760, 310]]),
      ...label('DB', 680, 364),
    ],
    example: {
      intent:
        'A small web service. An app sends requests to an API, and the API uses both a cache and a database.',
      reasoning: [
        '## Sketch type',
        'System architecture diagram, read left to right.',
        '',
        '## Elements',
        '- APP: rectangle on the left. The client.',
        '- API: teal rectangle in the centre.',
        '- CACHE: orange rectangle, top right.',
        '- DB: cylinder, bottom right. The usual symbol for a database.',
        '',
        '## Connections',
        '- APP to API.',
        '- API up to CACHE.',
        '- API down to DB.',
        '',
        '## Ambiguity',
        '- Whether the API tries the cache before the database is not drawn.',
        '- CACHE and DB are not connected, so how the cache is filled is unknown.',
      ].join('\n'),
    },
  },
  {
    id: 'shop-page',
    name: 'Shop page',
    strokes: [
      box(140, 30, 520, 400),
      line([[140, 95], [660, 95]]),
      ...label('LOGO', 205, 63, INK, 3.4),
      line([[540, 52], [632, 52]]),
      line([[540, 72], [632, 72]]),
      box(170, 125, 220, 200, TEAL),
      line([[170, 125], [390, 325]], TEAL),
      line([[390, 125], [170, 325]], TEAL),
      line([[425, 145], [630, 145]]),
      line([[425, 180], [630, 180]]),
      line([[425, 215], [560, 215]]),
      box(425, 255, 150, 70, EMBER),
      ...label('BUY', 500, 290, EMBER),
      line([[170, 375], [630, 375]]),
      line([[170, 400], [520, 400]]),
    ],
    example: {
      intent:
        'A wireframe for a product page: a header with a logo and two menu lines, a large product image on the left, and a short description with a prominent Buy button on the right.',
      reasoning: [
        '## Sketch type',
        'Page wireframe inside one large frame.',
        '',
        '## Elements',
        '- Header strip across the top, with LOGO on the left and two short lines on the right.',
        '- Teal box crossed by two diagonals, on the left. The usual symbol for an image.',
        '- Three horizontal lines to its right. Placeholder text, the last one shorter.',
        '- BUY: orange box under those lines. A button.',
        '- Two long lines along the bottom. More text, or a footer.',
        '',
        '## Ambiguity',
        '- The two lines in the header could be menu links or a menu icon.',
        '- The bottom lines could be a longer description or footer text.',
      ].join('\n'),
    },
  },
]
