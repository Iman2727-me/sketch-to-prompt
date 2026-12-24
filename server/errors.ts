import type { ErrorCode } from '../shared/contract.ts'

/** An error whose message is written for the user and safe to send to them. */
export class PublicError extends Error {
  readonly status: number
  readonly code: ErrorCode

  constructor(status: number, code: ErrorCode, message: string) {
    super(message)
    this.name = 'PublicError'
    this.status = status
    this.code = code
  }
}
