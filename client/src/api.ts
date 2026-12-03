export type User = {
  id: string
  email: string
  name: string
  googleLinked: boolean
  googleEmail: string | null
}

export type PasskeyItem = {
  id: string
  label: string
  createdAt: string
}

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch('/api' + path, {
    method, credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.message ?? data.error ?? 'Algo correu mal.')
  return data as T
}

export const api = {
  me: () => call<User>('/me').catch(() => null),
  register: (b: { email: string; name: string; password: string }) => call<User>('/auth/register', 'POST', b),
  login: (b: { email: string; password: string }) => call<User>('/auth/login', 'POST', b),
  logout: () => call<void>('/auth/logout', 'POST'),
  googleStartUrl: (mode: 'login' | 'link') => `/api/auth/google/start?mode=${mode}`,
  unlinkGoogle: () => call<User>('/auth/google/unlink', 'POST'),
  listPasskeys: () => call<PasskeyItem[]>('/auth/passkeys'),
  passkeyRegisterOptions: (label?: string) => call<any>('/auth/passkeys/register/options', 'POST', label ? { label } : {}),
  passkeyRegisterVerify: (response: unknown) => call<PasskeyItem>('/auth/passkeys/register/verify', 'POST', { response }),
  passkeyLoginOptions: () => call<any>('/auth/passkeys/login/options', 'POST'),
  passkeyLoginVerify: (response: unknown) => call<User>('/auth/passkeys/login/verify', 'POST', { response }),
  deletePasskey: (id: string) => call<void>(`/auth/passkeys/${encodeURIComponent(id)}`, 'DELETE'),
  changePassword: (b: { currentPassword: string; newPassword: string }) => call<void>('/auth/change-password', 'POST', b),
  forgotPassword: (email: string) => call<{ message: string }>('/auth/forgot-password', 'POST', { email }),
  resetPassword: (b: { token: string; newPassword: string }) => call<void>('/auth/reset-password', 'POST', b),
}