import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { Type } from '@fastify/type-provider-typebox'
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server'
import type {
  RegistrationResponseJSON,
  AuthenticationResponseJSON,
} from '@simplewebauthn/server'
import { Passkey } from './models.js'
import { createSession, currentUser } from './sessions.js'

const REG_COOKIE = 'passkey_reg'
const AUTH_COOKIE = 'passkey_auth'

const RP_NAME = 'PAI Project'
const RP_ID = process.env.RP_ID ?? 'localhost'
const RP_ORIGIN = (process.env.RP_ORIGIN ?? process.env.APP_URL ?? 'http://localhost:5173').replace(/\/+$/, '')

type RegChallengeState = {
  challenge: string
  userId: string
  label?: string
}

type AuthChallengeState = {
  challenge: string
}

function setShortCookie(reply: any, name: string, value: string) {
  reply.setCookie(name, value, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 5 * 60, // 5 minutos
  })
}

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url')
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const buf = Buffer.from(str, 'base64url')
  const ab = new ArrayBuffer(buf.byteLength)
  const view = new Uint8Array(ab)
  view.set(buf)
  return view
}

export const passkeyRoutes: FastifyPluginAsyncTypebox = async (app) => {
  app.get('/auth/passkeys', async (req, reply) => {
    const user = await currentUser(req)
    if (!user) return reply.code(401).send({ error: 'Sem sessão iniciada.' })

    const keys = await Passkey.find({ userId: user._id }).sort({ createdAt: -1 })
    return keys.map((k) => ({
      id: k.id,
      label: k.label ?? 'Dispositivo sem nome',
      createdAt: k.createdAt,
    }))
  })

  app.delete('/auth/passkeys/:id', {
    schema: {
      params: Type.Object({ id: Type.String() }),
    },
  }, async (req, reply) => {
    const user = await currentUser(req)
    if (!user) return reply.code(401).send({ error: 'Sem sessão iniciada.' })

    const deleted = await Passkey.findOneAndDelete({ _id: req.params.id, userId: user._id })
    if (!deleted) return reply.code(404).send({ error: 'Passkey não encontrada.' })

    return reply.code(204).send()
  })

  app.post('/auth/passkeys/register/options', {
    schema: {
      body: Type.Optional(Type.Object({
        label: Type.Optional(Type.String({ maxLength: 60 })),
      }, { additionalProperties: false })),
    },
  }, async (req, reply) => {
    const user = await currentUser(req)
    if (!user) return reply.code(401).send({ error: 'Sem sessão iniciada para registar Passkey.' })

    const existing = await Passkey.find({ userId: user._id })
    const excludeCredentials = existing.map((k) => ({
      id: k.credentialID,
      transports: (k.transports ?? []) as any,
    }))

    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID: RP_ID,
      userName: user.email,
      userDisplayName: user.name,
      attestationType: 'none',
      excludeCredentials,
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'preferred',
      },
    })

    const state: RegChallengeState = {
      challenge: options.challenge,
      userId: String(user._id),
      label: req.body?.label?.trim() || undefined,
    }
    setShortCookie(reply, REG_COOKIE, JSON.stringify(state))

    return reply.send(options)
  })

  app.post('/auth/passkeys/register/verify', {
    schema: {
      body: Type.Object({
        response: Type.Any(),
      }, { additionalProperties: false }),
    },
  }, async (req, reply) => {
    const user = await currentUser(req)
    if (!user) return reply.code(401).send({ error: 'Sem sessão iniciada para associar Passkey.' })

    const rawCookie = req.cookies[REG_COOKIE]
    reply.clearCookie(REG_COOKIE, { path: '/' })
    if (!rawCookie) return reply.code(400).send({ error: 'Desafio de registo expirado ou inválido.' })

    let state: RegChallengeState
    try {
      state = JSON.parse(rawCookie) as RegChallengeState
    } catch {
      return reply.code(400).send({ error: 'Desafio de registo inválido.' })
    }

    if (state.userId !== String(user._id)) {
      return reply.code(403).send({ error: 'Sessão não corresponde ao pedido de registo.' })
    }

    const attResp = req.body.response as RegistrationResponseJSON
    let verification
    try {
      verification = await verifyRegistrationResponse({
        response: attResp,
        expectedChallenge: state.challenge,
        expectedOrigin: RP_ORIGIN,
        expectedRPID: RP_ID,
      })
    } catch (err) {
      return reply.code(400).send({ error: (err as Error).message || 'Falha ao validar Passkey.' })
    }

    if (!verification.verified || !verification.registrationInfo) {
      return reply.code(400).send({ error: 'A Passkey não pôde ser verificada.' })
    }

    const { credential } = verification.registrationInfo
    const alreadyUsed = await Passkey.findOne({ credentialID: credential.id })
    if (alreadyUsed) {
      return reply.code(409).send({ error: 'Esta Passkey já está associada a uma conta.' })
    }

    const created = await Passkey.create({
      userId: user._id,
      credentialID: credential.id,
      publicKey: toBase64Url(credential.publicKey),
      counter: credential.counter,
      transports: attResp.response.transports ?? credential.transports ?? [],
      label: state.label,
    })

    return reply.code(201).send({
      id: created.id,
      label: created.label ?? 'Dispositivo sem nome',
      createdAt: created.createdAt,
    })
  })

  app.post('/auth/passkeys/login/options', async (_req, reply) => {
    const options = await generateAuthenticationOptions({
      rpID: RP_ID,
      userVerification: 'preferred',
      // allowCredentials omitido propositadamente: permite discoverable credentials sem pedir email antes
    })

    const authState: AuthChallengeState = { challenge: options.challenge }
    setShortCookie(reply, AUTH_COOKIE, JSON.stringify(authState))

    return reply.send(options)
  })

  app.post('/auth/passkeys/login/verify', {
    schema: {
      body: Type.Object({
        response: Type.Any(),
      }, { additionalProperties: false }),
    },
  }, async (req, reply) => {
    const rawCookie = req.cookies[AUTH_COOKIE]
    reply.clearCookie(AUTH_COOKIE, { path: '/' })
    if (!rawCookie) return reply.code(400).send({ error: 'Desafio de autenticação expirado ou inválido.' })

    let state: AuthChallengeState
    try {
      state = JSON.parse(rawCookie) as AuthChallengeState
    } catch {
      return reply.code(400).send({ error: 'Desafio de autenticação inválido.' })
    }

    const authResp = req.body.response as AuthenticationResponseJSON
    const passkey = await Passkey.findOne({ credentialID: authResp.id }).populate('userId')
    if (!passkey || !passkey.userId) {
      return reply.code(401).send({ error: 'Passkey não reconhecida ou não associada a nenhuma conta.' })
    }

    let verification
    try {
      verification = await verifyAuthenticationResponse({
        response: authResp,
        expectedChallenge: state.challenge,
        expectedOrigin: RP_ORIGIN,
        expectedRPID: RP_ID,
        credential: {
          id: passkey.credentialID,
          publicKey: fromBase64Url(passkey.publicKey),
          counter: passkey.counter,
          transports: (passkey.transports ?? []) as any,
        },
      })
    } catch (err) {
      return reply.code(401).send({ error: (err as Error).message || 'Falha na verificação da Passkey.' })
    }

    if (!verification.verified || !verification.authenticationInfo) {
      return reply.code(401).send({ error: 'Autenticação com Passkey recusada.' })
    }

    passkey.counter = verification.authenticationInfo.newCounter
    await passkey.save()

    const userDoc = passkey.userId as any
    await createSession(userDoc._id, reply)

    return reply.send({
      id: userDoc.id,
      email: userDoc.email,
      name: userDoc.name,
      googleLinked: Boolean(userDoc.googleSub),
      googleEmail: userDoc.googleEmail ?? null,
    })
  })
}