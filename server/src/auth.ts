import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { Type } from '@fastify/type-provider-typebox'
import argon2 from 'argon2'
import { User } from './models.js'
import { createSession, currentUser, destroySession } from './sessions.js'

const PublicUser = Type.Object({
  id: Type.String(),
  email: Type.String(),
  name: Type.String(),
  googleLinked: Type.Boolean(),
  googleEmail: Type.Union([Type.String(), Type.Null()]),
})
const ErrorBody = Type.Object({ error: Type.String() })
const normEmail = (e: string) => e.trim().toLowerCase()
const toPublic = (u: { id: string; email: string; name: string; googleSub?: string | null; googleEmail?: string | null }) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  googleLinked: Boolean(u.googleSub),
  googleEmail: u.googleEmail ?? null,
})

// Hash falso para gastar o mesmo tempo quando o email não existe (evita enumerar contas pelo tempo de resposta).
const DUMMY = await argon2.hash('dummy-password', { type: argon2.argon2id })

export const authRoutes: FastifyPluginAsyncTypebox = async (app) => {
  app.post('/auth/register', {
    schema: {
      body: Type.Object({
        email: Type.String({ format: 'email', maxLength: 254 }),
        name: Type.String({ minLength: 1, maxLength: 50 }),
        password: Type.String({ minLength: 8, maxLength: 128 }),
      }, { additionalProperties: false }),
      response: { 201: PublicUser, 409: ErrorBody },
    },
  }, async (req, reply) => {
    const email = normEmail(req.body.email)
    const passwordHash = await argon2.hash(req.body.password, { type: argon2.argon2id })
    try {
      const user = await User.create({ email, name: req.body.name.trim(), passwordHash })
      await createSession(user._id, reply)
      return reply.code(201).send(toPublic(user))
    } catch (e: any) {
      if (e?.code === 11000) return reply.code(409).send({ error: 'Já existe uma conta com este email.' })
      throw e
    }
  })

  app.post('/auth/login', {
    schema: {
      body: Type.Object({
        email: Type.String({ maxLength: 254 }),
        password: Type.String({ maxLength: 128 }),
      }, { additionalProperties: false }),
      response: { 200: PublicUser, 401: ErrorBody },
    },
  }, async (req, reply) => {
    const user = await User.findOne({ email: normEmail(req.body.email) })
    const ok = await argon2.verify(user?.passwordHash ?? DUMMY, req.body.password)
    if (!user || !ok) return reply.code(401).send({ error: 'Email ou palavra-passe incorretos.' })
    await createSession(user._id, reply)
    return toPublic(user)
  })

  app.post('/auth/logout', async (req, reply) => {
    await destroySession(req, reply)
    return reply.code(204).send()
  })

  app.get('/me', { schema: { response: { 200: PublicUser, 401: ErrorBody } } }, async (req, reply) => {
    const user = await currentUser(req)
    if (!user) return reply.code(401).send({ error: 'Sem sessão iniciada.' })
    return toPublic(user)
  })
}