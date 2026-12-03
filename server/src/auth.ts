import { createHash, randomBytes } from 'node:crypto'
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { Type } from '@fastify/type-provider-typebox'
import argon2 from 'argon2'
import { sendPasswordResetEmail } from './mailer.js'
import { PasswordResetToken, Session, User } from './models.js'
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
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')
const RESET_TTL_MS = 30 * 60 * 1000 // 30 minutos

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

  app.post('/auth/change-password', {
    schema: {
      body: Type.Object({
        currentPassword: Type.String({ minLength: 1, maxLength: 128 }),
        newPassword: Type.String({ minLength: 8, maxLength: 128 }),
      }, { additionalProperties: false }),
      response: { 204: Type.Null(), 400: ErrorBody, 401: ErrorBody },
    },
  }, async (req, reply) => {
    const sessionUser = await currentUser(req)
    if (!sessionUser) return reply.code(401).send({ error: 'Sem sessão iniciada.' })

    const user = await User.findById(sessionUser._id)
    if (!user) return reply.code(401).send({ error: 'Sem sessão iniciada.' })

    const validCurrent = await argon2.verify(user.passwordHash, req.body.currentPassword)
    if (!validCurrent) {
      return reply.code(400).send({ error: 'A palavra-passe atual está incorreta.' })
    }

    if (req.body.currentPassword === req.body.newPassword) {
      return reply.code(400).send({ error: 'A nova palavra-passe deve ser diferente da atual.' })
    }

    user.passwordHash = await argon2.hash(req.body.newPassword, { type: argon2.argon2id })
    await user.save()
    return reply.code(204).send(null)
  })

  app.post('/auth/forgot-password', {
    schema: {
      body: Type.Object({
        email: Type.String({ format: 'email', maxLength: 254 }),
      }, { additionalProperties: false }),
      response: { 200: Type.Object({ message: Type.String() }) },
    },
  }, async (req) => {
    const email = normEmail(req.body.email)
    const user = await User.findOne({ email })

    if (user) {
      const rawToken = randomBytes(32).toString('base64url')
      await PasswordResetToken.deleteMany({ userId: user._id })
      await PasswordResetToken.create({
        tokenHash: sha256(rawToken),
        userId: user._id,
        expiresAt: new Date(Date.now() + RESET_TTL_MS),
      })

      try {
        await sendPasswordResetEmail(user.email, rawToken)
      } catch (err) {
        req.log.error({ err, email: user.email }, 'Falha ao enviar email de recuperação')
      }
    }

    return {
      message: 'Se existir uma conta associada a este email, enviámos instruções para redefinir a palavra-passe.',
    }
  })

  app.post('/auth/reset-password', {
    schema: {
      body: Type.Object({
        token: Type.String({ minLength: 10, maxLength: 256 }),
        newPassword: Type.String({ minLength: 8, maxLength: 128 }),
      }, { additionalProperties: false }),
      response: { 204: Type.Null(), 400: ErrorBody },
    },
  }, async (req, reply) => {
    const tokenHash = sha256(req.body.token.trim())
    const record = await PasswordResetToken.findOne({
      tokenHash,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    })

    if (!record) {
      return reply.code(400).send({ error: 'A ligação de recuperação é inválida ou já expirou.' })
    }

    const user = await User.findById(record.userId)
    if (!user) {
      return reply.code(400).send({ error: 'A ligação de recuperação é inválida ou já expirou.' })
    }

    user.passwordHash = await argon2.hash(req.body.newPassword, { type: argon2.argon2id })
    await user.save()

    record.usedAt = new Date()
    await record.save()

    await Session.deleteMany({ userId: user._id })

    return reply.code(204).send(null)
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