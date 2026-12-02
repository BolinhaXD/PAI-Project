import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { Type } from '@fastify/type-provider-typebox'
import * as client from 'openid-client'
import { User } from './models.js'
import { createSession, currentUser } from './sessions.js'

const OIDC_COOKIE = 'oidc_flow'
const APP_URL = (process.env.APP_URL ?? 'http://localhost:5173').replace(/\/+$/, '')
const REDIRECT_URI = `${APP_URL}/api/auth/google/callback`

type FlowState = {
  mode: 'login' | 'link'
  state: string
  nonce: string
  codeVerifier: string
}

let cachedConfig: client.Configuration | null = null

async function getGoogleConfig() {
  if (cachedConfig) return cachedConfig
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    throw new Error('GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET têm de estar definidos no .env.')
  }
  cachedConfig = await client.discovery(
    new URL('https://accounts.google.com'),
    clientId,
    clientSecret,
  )
  return cachedConfig
}

function redirectWith(reply: any, params: Record<string, string>) {
  const url = new URL(APP_URL)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  return reply.redirect(url.toString())
}

export const googleRoutes: FastifyPluginAsyncTypebox = async (app) => {
  app.get('/auth/google/start', {
    schema: {
      querystring: Type.Object({
        mode: Type.Optional(Type.Union([Type.Literal('login'), Type.Literal('link')])),
      }),
    },
  }, async (req, reply) => {
    const mode = req.query.mode ?? 'login'

    if (mode === 'link') {
      const user = await currentUser(req)
      if (!user) return reply.code(401).send({ error: 'Sem sessão iniciada para associar conta Google.' })
    }

    const config = await getGoogleConfig()
    const codeVerifier = client.randomPKCECodeVerifier()
    const codeChallenge = await client.calculatePKCECodeChallenge(codeVerifier)
    const state = client.randomState()
    const nonce = client.randomNonce()

    const authUrl = client.buildAuthorizationUrl(config, {
      redirect_uri: REDIRECT_URI,
      scope: 'openid email profile',
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      state,
      nonce,
      prompt: 'select_account',
    })

    const payload: FlowState = { mode, state, nonce, codeVerifier }
    reply.setCookie(OIDC_COOKIE, JSON.stringify(payload), {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 10 * 60, // 10 minutos
    })

    return reply.redirect(authUrl.href)
  })

  app.get('/auth/google/callback', async (req, reply) => {
    const rawCookie = req.cookies[OIDC_COOKIE]
    reply.clearCookie(OIDC_COOKIE, { path: '/' })

    if (!rawCookie) {
      return redirectWith(reply, { google_error: 'invalid_state' })
    }

    let flow: FlowState
    try {
      flow = JSON.parse(rawCookie) as FlowState
    } catch {
      return redirectWith(reply, { google_error: 'invalid_state' })
    }

    const queryState = (req.query as Record<string, string | undefined>)?.state
    if (!queryState || queryState !== flow.state) {
      return redirectWith(reply, { google_error: 'invalid_state' })
    }

    try {
      const config = await getGoogleConfig()
      const currentUrl = new URL(req.url, REDIRECT_URI)
      const tokens = await client.authorizationCodeGrant(config, currentUrl, {
        pkceCodeVerifier: flow.codeVerifier,
        expectedState: flow.state,
        expectedNonce: flow.nonce,
        idTokenExpected: true,
      })

      const claims = tokens.claims()
      const sub = typeof claims?.sub === 'string' ? claims.sub : ''
      const googleEmail = typeof claims?.email === 'string' ? claims.email.trim().toLowerCase() : undefined

      if (!sub) {
        return redirectWith(reply, { google_error: 'missing_sub' })
      }

      if (flow.mode === 'link') {
        const user = await currentUser(req)
        if (!user) {
          return redirectWith(reply, { google_error: 'not_authenticated' })
        }

        const existingWithSub = await User.findOne({ googleSub: sub, _id: { $ne: user._id } })
        if (existingWithSub) {
          return redirectWith(reply, { google_error: 'already_linked_other' })
        }

        user.googleSub = sub
        if (googleEmail) user.googleEmail = googleEmail
        await user.save()

        return redirectWith(reply, { google: 'linked' })
      }

      // mode === 'login': apenas contas já associadas pelo sub (nunca cria conta nem liga por email)
      const user = await User.findOne({ googleSub: sub })
      if (!user) {
        return redirectWith(reply, { google_error: 'not_linked' })
      }

      await createSession(user._id, reply)
      return redirectWith(reply, { google: 'logged_in' })
    } catch {
      return redirectWith(reply, { google_error: 'callback_failed' })
    }
  })

  app.post('/auth/google/unlink', async (req, reply) => {
    const user = await currentUser(req)
    if (!user) {
      return reply.code(401).send({ error: 'Sem sessão iniciada.' })
    }

    await User.updateOne(
      { _id: user._id },
      { $unset: { googleSub: '', googleEmail: '' } },
    )

    const updated = await User.findById(user._id)
    if (!updated) {
      return reply.code(404).send({ error: 'Utilizador não encontrado.' })
    }

    return reply.send({
      id: updated.id,
      email: updated.email,
      name: updated.name,
      googleLinked: Boolean(updated.googleSub),
      googleEmail: updated.googleEmail ?? null,
    })
  })
}