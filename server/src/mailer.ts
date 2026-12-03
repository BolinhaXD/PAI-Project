import nodemailer from 'nodemailer'

const APP_URL = (process.env.APP_URL ?? 'http://localhost:5173').replace(/\/+$/, '')

function createTransport() {
  const host = process.env.SMTP_HOST
  const port = Number(process.env.SMTP_PORT ?? 587)
  const secure = process.env.SMTP_SECURE === 'true'
  const user = process.env.SMTP_USER
  const pass = process.env.SMTP_PASS

  if (!host || !user || !pass) {
    throw new Error('SMTP_HOST, SMTP_USER e SMTP_PASS têm de estar definidos no .env.')
  }

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  })
}

export async function sendPasswordResetEmail(to: string, rawToken: string) {
  const from = process.env.MAIL_FROM ?? 'PAI Project <no-reply@localhost>'
  const resetUrl = `${APP_URL}/?reset_token=${encodeURIComponent(rawToken)}`
  const transporter = createTransport()

  await transporter.sendMail({
    from,
    to,
    subject: 'Recuperar palavra-passe · PAI Project',
    text: [
      'Recebemos um pedido para redefinir a palavra-passe da tua conta.',
      '',
      `Abre esta ligação (válida durante 30 minutos): ${resetUrl}`,
      '',
      'Se não fizeste este pedido, podes ignorar este email.',
    ].join('\n'),
    html: `
      <p>Recebemos um pedido para redefinir a palavra-passe da tua conta.</p>
      <p><a href="${resetUrl}">Redefinir palavra-passe</a> (válida durante 30 minutos)</p>
      <p>Se não fizeste este pedido, podes ignorar este email.</p>
    `,
  })
}