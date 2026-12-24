import { describe, expect, it } from 'vitest'
import { validateExplainRequest } from '../server/validate.ts'
import { PNG, PNG_BASE64 } from './helpers.ts'

describe('validateExplainRequest', () => {
  it('returns the image parts and a trimmed key', () => {
    expect(validateExplainRequest({ image: PNG, apiKey: ' test-key ' })).toEqual({
      mimeType: 'image/png',
      data: PNG_BASE64,
      apiKey: 'test-key',
    })
  })

  it.each([
    ['no body', null],
    ['an array', []],
    ['no image', {}],
    ['a remote image', { image: 'https://example.com/a.png' }],
    ['an SVG', { image: 'data:image/svg+xml;base64,PHN2Zy8+' }],
    ['broken base64', { image: 'data:image/png;base64,@@@@' }],
    ['a mislabelled image', { image: PNG.replace('png', 'jpeg') }],
    ['a non-text key', { image: PNG, apiKey: 5 }],
    ['a key with a line break', { image: PNG, apiKey: 'a\r\nX-Header: b' }],
  ])('rejects %s', (_name, body) => {
    expect(() => validateExplainRequest(body)).toThrow()
  })
})
