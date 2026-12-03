import { Schema, model } from 'mongoose'

const userSchema = new Schema({
  email: { type: String, required: true, unique: true }, // já normalizado (minúsculas, sem espaços)
  name: { type: String, required: true },
  passwordHash: { type: String, required: true },
  googleSub: { type: String, unique: true, sparse: true },
  googleEmail: { type: String },
}, { timestamps: true })

const passkeySchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  credentialID: { type: String, required: true, unique: true },
  publicKey: { type: String, required: true }, // base64url
  counter: { type: Number, required: true, default: 0 },
  transports: [{ type: String }],
  label: { type: String },
}, { timestamps: true })

// A base guarda só o hash do identificador: quem ler a coleção não consegue usar as sessões.
const sessionSchema = new Schema({
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true })
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }) // TTL: o MongoDB apaga as expiradas

const passwordResetSchema = new Schema({
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null },
}, { timestamps: true })
passwordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const User = model('User', userSchema)
export const Passkey = model('Passkey', passkeySchema)
export const Session = model('Session', sessionSchema)
export const PasswordResetToken = model('PasswordResetToken', passwordResetSchema)