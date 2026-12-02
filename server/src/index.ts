import 'dotenv/config'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import fastifyStatic from '@fastify/static'
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox'
import mongoose from 'mongoose'
import { authRoutes } from './auth.js'
import { googleRoutes } from './google.js'
import { passkeyRoutes } from './passkeys.js'

const app = Fastify({ logger: true }).withTypeProvider<TypeBoxTypeProvider>()
await mongoose.connect(process.env.MONGODB_URI ?? 'mongodb://localhost:27017/pai-jogo')
await app.register(cookie)
await app.register(authRoutes, { prefix: '/api' })
await app.register(passkeyRoutes, { prefix: '/api' })
await app.register(googleRoutes, { prefix: '/api' })

// Em produção o Fastify serve também o frontend: uma só origem (cookies, passkeys, OIDC).
const dist = fileURLToPath(new URL('../../client/dist', import.meta.url))
if (existsSync(dist)) {
  await app.register(fastifyStatic, { root: dist })
  app.setNotFoundHandler((req, reply) =>
    req.url.startsWith('/api') ? reply.code(404).send({ error: 'Não encontrado.' }) : reply.sendFile('index.html'))
}

await app.listen({ port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' })