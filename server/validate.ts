import { PublicError } from './errors.ts'

export type ImageType = 'image/png' | 'image/jpeg' | 'image/webp'

export type ExplainRequest = {
  mimeType: ImageType
  /** Base64 image bytes, without the data URL prefix. */
  data: string
  apiKey: string
}

const DATA_URL = /^data:(image\/(?:png|jpeg|webp));base64,/
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/
const MAX_KEY_LENGTH = 512

function looksLike(mimeType: ImageType, bytes: Buffer): boolean {
  switch (mimeType) {
    case 'image/png':
      return bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
    case 'image/jpeg':
      return bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
    case 'image/webp':
      return (
        bytes.toString('latin1', 0, 4) === 'RIFF' &&
        bytes.toString('latin1', 8, 12) === 'WEBP'
      )
  }
}

const badRequest = (message: string) =>
  new PublicError(400, 'bad_request', message)

export function validateExplainRequest(body: unknown): ExplainRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw badRequest('The request body must be a JSON object.')
  }
  const { image, apiKey } = body as { image?: unknown; apiKey?: unknown }

  if (typeof image !== 'string' || image === '') {
    throw badRequest('Missing sketch image.')
  }
  const match = DATA_URL.exec(image)
  if (!match) {
    throw badRequest('The image must be a base64 PNG, JPEG or WebP data URL.')
  }
  const mimeType = match[1] as ImageType
  const data = image.slice(match[0].length)
  if (data.length % 4 !== 0 || !BASE64.test(data)) {
    throw badRequest('The image is not valid base64.')
  }
  if (!looksLike(mimeType, Buffer.from(data.slice(0, 64), 'base64'))) {
    throw badRequest('The image contents do not match its type.')
  }

  if (apiKey !== undefined && typeof apiKey !== 'string') {
    throw badRequest('The API key must be text.')
  }
  const key = apiKey?.trim() ?? ''
  // The key becomes an HTTP header, so only printable ASCII is acceptable.
  if (key.length > MAX_KEY_LENGTH || !/^[\x21-\x7e]*$/.test(key)) {
    throw badRequest('That does not look like an API key.')
  }
  return { mimeType, data, apiKey: key }
}
