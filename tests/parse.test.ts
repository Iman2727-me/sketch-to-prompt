import { describe, expect, it } from 'vitest'
import { parseExplainResponse } from '../server/parse.ts'

const expected = { intent: 'A flow', reasoning: 'Two boxes' }

describe('parseExplainResponse', () => {
  it('reads plain and fenced JSON', () => {
    const json = JSON.stringify(expected)
    expect(parseExplainResponse(json)).toEqual(expected)
    expect(parseExplainResponse('```json\n' + json + '\n```')).toEqual(expected)
  })

  it('fills in whichever half is missing', () => {
    expect(parseExplainResponse('{"intent":"A flow"}')).toEqual({
      intent: 'A flow',
      reasoning: 'A flow',
    })
  })

  it('accepts prose', () => {
    expect(parseExplainResponse('Two boxes.').intent).toBe('Two boxes.')
  })

  it.each(['', '   ', '{"intent":', '{}', '[]', '{"intent":5}'])(
    'rejects %j instead of showing it as a result',
    (raw) => {
      expect(() => parseExplainResponse(raw)).toThrow('not in a form')
    },
  )
})
