import { useEffect, useState, type FormEvent } from 'react'
import { startRegistration, startAuthentication } from '@simplewebauthn/browser'
import { api, type PasskeyItem, type User } from './api'

const cardStyle = {
  backgroundColor: 'var(--bg-card)',
  borderColor: 'var(--border-card)',
}

const subtleBoxStyle = {
  backgroundColor: 'var(--bg-subtle)',
  borderColor: 'var(--border-card)',
}

const inputClass =
  'mt-1.5 block w-full rounded-lg border px-3.5 py-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600'

const primaryBtnClass =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 cursor-pointer'

const secondaryBtnClass =
  'inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50 cursor-pointer'

const GOOGLE_ERRORS: Record<string, string> = {
  not_linked: 'Esta conta Google não está associada a nenhuma conta existente.',
  already_linked_other: 'Esta conta Google já está associada a outra conta.',
  invalid_state: 'O pedido de autenticação com a Google expirou ou é inválido. Tenta novamente.',
  not_authenticated: 'Precisas de ter sessão iniciada para associar uma conta Google.',
  missing_sub: 'A Google não devolveu o identificador da conta.',
  callback_failed: 'Não foi possível concluir a autenticação com a Google.',
}

function getInitialTheme(): 'light' | 'dark' {
  const saved = localStorage.getItem('theme')
  if (saved === 'light' || saved === 'dark') return saved
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [notice, setNotice] = useState('')
  const [errorBanner, setErrorBanner] = useState('')
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('theme', theme)
  }, [theme])

  useEffect(() => {
    const url = new URL(window.location.href)
    const googleStatus = url.searchParams.get('google')
    const googleError = url.searchParams.get('google_error')

    if (googleStatus === 'linked') setNotice('Conta Google associada com sucesso.')
    if (googleStatus === 'logged_in') setNotice('Sessão iniciada com a Google.')
    if (googleError) setErrorBanner(GOOGLE_ERRORS[googleError] ?? 'Erro na autenticação com a Google.')

    if (googleStatus || googleError) {
      url.searchParams.delete('google')
      url.searchParams.delete('google_error')
      window.history.replaceState({}, '', url.toString())
    }

    api.me().then(setUser)
  }, [])

  return (
    <div className="min-h-screen flex flex-col">
      <header
        className="border-b px-4 sm:px-6"
        style={{ borderColor: 'var(--border-card)', backgroundColor: 'var(--bg-card)' }}
      >
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-indigo-600" aria-hidden="true" />
            <span className="text-sm font-semibold tracking-tight">PAI Project</span>
          </div>

          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            aria-label={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
            className="inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors hover:opacity-85 cursor-pointer"
            style={subtleBoxStyle}
          >
            {theme === 'dark' ? (
              <>
                <SunIcon />
                <span>Claro</span>
              </>
            ) : (
              <>
                <MoonIcon />
                <span>Escuro</span>
              </>
            )}
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-8 sm:px-6 sm:py-12">
        {notice && (
          <div
            role="status"
            className="mx-auto mb-6 flex w-full max-w-md items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice('')}
              className="text-xs underline opacity-75 hover:opacity-100 cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            className="mx-auto mb-6 flex w-full max-w-md items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300"
          >
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner('')}
              className="text-xs underline opacity-75 hover:opacity-100 cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {user === undefined ? (
          <p role="status" className="text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            A carregar…
          </p>
        ) : user ? (
          <Home
            user={user}
            onUserChange={setUser}
            onLogout={() => {
              setNotice('')
              setUser(null)
            }}
          />
        ) : (
          <AuthForm
            onAuth={(u) => {
              setErrorBanner('')
              setUser(u)
            }}
          />
        )}
      </main>
    </div>
  )
}

function Home({ user, onUserChange, onLogout }: {
  user: User
  onUserChange: (u: User) => void
  onLogout: () => void
}) {
  const [googleBusy, setGoogleBusy] = useState(false)
  const [googleError, setGoogleError] = useState('')

  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([])
  const [passkeyLabel, setPasskeyLabel] = useState('')
  const [passkeyBusy, setPasskeyBusy] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [passkeyError, setPasskeyError] = useState('')
  const [passkeyNotice, setPasskeyNotice] = useState('')

  useEffect(() => {
    api.listPasskeys().then(setPasskeys).catch(() => setPasskeys([]))
  }, [])

  async function handleUnlinkGoogle() {
    setGoogleBusy(true)
    setGoogleError('')
    try {
      const updated = await api.unlinkGoogle()
      onUserChange(updated)
    } catch (err) {
      setGoogleError((err as Error).message)
    } finally {
      setGoogleBusy(false)
    }
  }

  async function handleAddPasskey(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setPasskeyBusy(true)
    setPasskeyError('')
    setPasskeyNotice('')
    try {
      const options = await api.passkeyRegisterOptions(passkeyLabel.trim() || undefined)
      const attResp = await startRegistration({ optionsJSON: options })
      const created = await api.passkeyRegisterVerify(attResp)
      setPasskeys((prev) => [created, ...prev])
      setPasskeyLabel('')
      setPasskeyNotice('Passkey adicionada com sucesso.')
    } catch (err) {
      setPasskeyError((err as Error).message || 'Não foi possível adicionar a Passkey.')
    } finally {
      setPasskeyBusy(false)
    }
  }

  async function handleDeletePasskey(id: string) {
    setDeletingId(id)
    setPasskeyError('')
    setPasskeyNotice('')
    try {
      await api.deletePasskey(id)
      setPasskeys((prev) => prev.filter((k) => k.id !== id))
      setPasskeyNotice('Passkey removida.')
    } catch (err) {
      setPasskeyError((err as Error).message || 'Não foi possível remover a Passkey.')
    } finally {
      setDeletingId(null)
    }
  }

  const initial = user.name.trim().charAt(0).toUpperCase() || '?'

  return (
    <section className="space-y-6">
      <div
        className="flex flex-col gap-4 rounded-xl border p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
        style={cardStyle}
      >
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-600/15 text-lg font-semibold text-indigo-600 dark:text-indigo-400">
            {initial}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight">Olá, {user.name}</h1>
            <p className="truncate text-sm" style={{ color: 'var(--text-muted)' }}>
              {user.email}
            </p>
          </div>
        </div>

        <button
          type="button"
          className={secondaryBtnClass + ' w-full sm:w-auto'}
          style={subtleBoxStyle}
          onClick={async () => {
            await api.logout()
            onLogout()
          }}
        >
          Terminar sessão
        </button>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col justify-between rounded-xl border p-5 sm:p-6" style={cardStyle}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <GoogleIcon />
                <h2 className="font-semibold">Conta Google</h2>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  user.googleLinked
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-stone-500/15 text-stone-600 dark:text-stone-400'
                }`}
              >
                {user.googleLinked ? 'Associada' : 'Não associada'}
              </span>
            </div>

            <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {user.googleLinked
                ? `Ligada à conta ${user.googleEmail ?? 'Google'}. Podes iniciar sessão diretamente sem palavra-passe.`
                : 'Associa a tua conta Google para poderes entrar com um clique sem escrever credenciais.'}
            </p>
          </div>

          <div className="mt-6">
            {user.googleLinked ? (
              <button
                type="button"
                disabled={googleBusy}
                onClick={handleUnlinkGoogle}
                className={secondaryBtnClass + ' w-full'}
                style={subtleBoxStyle}
              >
                {googleBusy ? 'A desassociar…' : 'Desassociar conta Google'}
              </button>
            ) : (
              <a
                href={api.googleStartUrl('link')}
                className={secondaryBtnClass + ' w-full'}
                style={subtleBoxStyle}
              >
                <GoogleIcon />
                <span>Associar conta Google</span>
              </a>
            )}
            {googleError && (
              <p role="alert" className="mt-3 text-xs text-red-600 dark:text-red-400">
                {googleError}
              </p>
            )}
          </div>
        </div>

        <div className="rounded-xl border p-5 sm:p-6" style={cardStyle}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <KeyIcon />
              <h2 className="font-semibold">Passkeys</h2>
            </div>
            <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
              {passkeys.length} {passkeys.length === 1 ? 'ativa' : 'ativas'}
            </span>
          </div>

          <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Usa biometria, PIN ou chave de segurança deste dispositivo para iniciar sessão.
          </p>

          <form onSubmit={handleAddPasskey} className="mt-4 space-y-2.5">
            <input
              type="text"
              maxLength={60}
              aria-label="Nome do dispositivo"
              value={passkeyLabel}
              onChange={(e) => setPasskeyLabel(e.target.value)}
              placeholder="Nome do dispositivo (opcional)"
              className={inputClass}
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-input)',
                color: 'var(--text-main)',
              }}
            />
            <button type="submit" disabled={passkeyBusy} className={primaryBtnClass + ' w-full'}>
              <KeyIcon />
              <span>{passkeyBusy ? 'A registar…' : 'Adicionar Passkey'}</span>
            </button>
          </form>

          {passkeyNotice && (
            <p role="status" className="mt-3 text-xs text-emerald-700 dark:text-emerald-300">
              {passkeyNotice}
            </p>
          )}
          {passkeyError && (
            <p role="alert" className="mt-3 text-xs text-red-600 dark:text-red-400">
              {passkeyError}
            </p>
          )}

          <ul className="mt-4 space-y-2">
            {passkeys.length === 0 ? (
              <li
                className="rounded-lg border border-dashed px-3.5 py-3 text-center text-xs"
                style={{ borderColor: 'var(--border-input)', color: 'var(--text-muted)' }}
              >
                Ainda não tens Passkeys associadas.
              </li>
            ) : (
              passkeys.map((pk) => (
                <li
                  key={pk.id}
                  className="flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm"
                  style={subtleBoxStyle}
                >
                  <span className="truncate font-medium">{pk.label}</span>
                  <button
                    type="button"
                    disabled={deletingId === pk.id}
                    onClick={() => handleDeletePasskey(pk.id)}
                    className="shrink-0 text-xs font-medium text-red-600 hover:underline disabled:opacity-50 dark:text-red-400 cursor-pointer"
                  >
                    {deletingId === pk.id ? 'A remover…' : 'Remover'}
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      </div>
    </section>
  )
}

function AuthForm({ onAuth }: { onAuth: (u: User) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [passkeyBusy, setPasskeyBusy] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const email = String(f.get('email'))
    const password = String(f.get('password'))
    setBusy(true)
    setError('')
    try {
      onAuth(
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ email, password, name: String(f.get('name')) }),
      )
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function handlePasskeyLogin() {
    setPasskeyBusy(true)
    setError('')
    try {
      const options = await api.passkeyLoginOptions()
      const authResp = await startAuthentication({ optionsJSON: options })
      const loggedUser = await api.passkeyLoginVerify(authResp)
      onAuth(loggedUser)
    } catch (err) {
      setError((err as Error).message || 'Não foi possível entrar com Passkey.')
    } finally {
      setPasskeyBusy(false)
    }
  }

  const reg = mode === 'register'
  const fieldStyle = {
    backgroundColor: 'var(--bg-subtle)',
    borderColor: 'var(--border-input)',
    color: 'var(--text-main)',
  }

  return (
    <section className="mx-auto w-full max-w-md rounded-xl border p-6 sm:p-8" style={cardStyle}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{reg ? 'Criar conta' : 'Bem-vindo de volta'}</h1>
        <p className="mt-1.5 text-sm" style={{ color: 'var(--text-muted)' }}>
          {reg
            ? 'Preenche os teus dados para criar uma conta nova.'
            : 'Inicia sessão com email, Google ou Passkey.'}
        </p>
      </div>

      <form key={mode} onSubmit={submit} className="mt-6 space-y-4">
        {reg && (
          <label className="block text-sm font-medium">
            Nome
            <input name="name" required maxLength={50} autoComplete="name" className={inputClass} style={fieldStyle} />
          </label>
        )}

        <label className="block text-sm font-medium">
          Email
          <input name="email" type="email" required autoComplete="email" className={inputClass} style={fieldStyle} />
        </label>

        <label className="block text-sm font-medium">
          Palavra-passe
          <input
            name="password"
            type="password"
            required
            minLength={reg ? 8 : undefined}
            autoComplete={reg ? 'new-password' : 'current-password'}
            className={inputClass}
            style={fieldStyle}
          />
          {reg && (
            <span className="mt-1 block text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
              Mínimo de 8 caracteres.
            </span>
          )}
        </label>

        {error && (
          <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <button className={primaryBtnClass + ' w-full'} disabled={busy || passkeyBusy}>
          {busy ? 'A processar…' : reg ? 'Criar conta' : 'Entrar'}
        </button>
      </form>

      {!reg && (
        <>
          <div className="relative my-6 flex items-center">
            <div className="grow border-t" style={{ borderColor: 'var(--border-card)' }} />
            <span className="mx-3 shrink text-xs" style={{ color: 'var(--text-muted)' }}>
              ou continuar com
            </span>
            <div className="grow border-t" style={{ borderColor: 'var(--border-card)' }} />
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <a href={api.googleStartUrl('login')} className={secondaryBtnClass + ' w-full'} style={subtleBoxStyle}>
              <GoogleIcon />
              <span>Google</span>
            </a>
            <button
              type="button"
              disabled={busy || passkeyBusy}
              onClick={handlePasskeyLogin}
              className={secondaryBtnClass + ' w-full'}
              style={subtleBoxStyle}
            >
              <KeyIcon />
              <span>{passkeyBusy ? 'A verificar…' : 'Passkey'}</span>
            </button>
          </div>
        </>
      )}

      <p className="mt-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
        {reg ? 'Já tens conta?' : 'Ainda não tens conta?'}{' '}
        <button
          type="button"
          className="font-medium underline hover:opacity-80 cursor-pointer"
          style={{ color: 'var(--accent-text)' }}
          onClick={() => {
            setMode(reg ? 'login' : 'register')
            setError('')
          }}
        >
          {reg ? 'Entrar' : 'Criar conta'}
        </button>
      </p>
    </section>
  )
}

function SunIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  )
}

function KeyIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="7.5" cy="15.5" r="4.5" />
      <path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3" />
    </svg>
  )
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  )
}