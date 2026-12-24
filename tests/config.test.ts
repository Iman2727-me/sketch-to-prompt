import { describe, expect, it } from 'vitest'
import { DEFAULT_MODEL, DEFAULT_PORT, readConfig } from '../server/config.ts'

describe('readConfig', () => {
  it('uses Gemini without a key when nothing is set', () => {
    expect(readConfig({})).toEqual({
      provider: 'gemini',
      apiKey: '',
      model: DEFAULT_MODEL,
      baseUrl: '',
      shareKeyOnLan: false,
      port: DEFAULT_PORT,
    })
  })

  it('ignores a VITE_ prefixed key, which would end up in the client bundle', () => {
    expect(readConfig({ VITE_GEMINI_API_KEY: 'test-key' }).apiKey).toBe('')
  })

  it('switches to a compatible service when AI_BASE_URL is set', () => {
    const config = readConfig({
      GEMINI_API_KEY: 'gemini-test-key',
      AI_BASE_URL: 'http://127.0.0.1:11434/v1/',
      AI_MODEL: 'some-model',
    })
    expect(config).toMatchObject({
      provider: 'compatible',
      baseUrl: 'http://127.0.0.1:11434/v1',
      model: 'some-model',
      apiKey: '',
    })
  })

  it('rejects settings that cannot work', () => {
    expect(() => readConfig({ PORT: 'abc' })).toThrow('PORT')
    expect(() => readConfig({ PORT: '70000' })).toThrow('PORT')
    expect(() => readConfig({ AI_BASE_URL: 'localhost:1234', AI_MODEL: 'm' })).toThrow('AI_BASE_URL')
    expect(() => readConfig({ AI_BASE_URL: 'http://127.0.0.1:1234' })).toThrow('AI_MODEL')
  })
})
