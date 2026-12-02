import { createHash, randomBytes } from 'node:crypto'
import type { Types } from 'mongoose'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { Session, User } from './models.js'

export const COOKIE = 'sid'
const TTL_MS = 7 * 24 * 60 * 60 * 1000
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

export async function createSession(userId: Types.ObjectId, reply: FastifyReply) {
  const token = randomBytes(32).toString('base64url')
  await Session.create({ tokenHash: sha256(token), userId, expiresAt: new Date(Date.now() + TTL_MS) })
  reply.setCookie(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', path: '/',
    secure: process.env.NODE_ENV === 'production', maxAge: TTL_MS / 1000,
  })
}

export async function destroySession(req: FastifyRequest, reply: FastifyReply) {
  const token = req.cookies[COOKIE]
  if (token) await Session.deleteOne({ tokenHash: sha256(token) })
  reply.clearCookie(COOKIE, { path: '/' })
}

// Devolve o utilizador da sessão, ou null.
export async function currentUser(req: FastifyRequest) {
  const token = req.cookies[COOKIE]
  if (!token) return null
  const s = await Session.findOne({ tokenHash: sha256(token), expiresAt: { $gt: new Date() } })
  return s ? User.findById(s.userId) : null
}
