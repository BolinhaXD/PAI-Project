# PAI Project

Aplicação web full-stack com autenticação multi-método (registo tradicional, recuperação de palavra-passe por email, Google OIDC e Passkeys / WebAuthn) e suporte para tema claro e escuro.

## Funcionalidades

- **Registo e Login Tradicional:** Criação de conta por email, nome e palavra-passe (`argon2id`), com sessões persistidas via cookie `httpOnly` (`sid`) armazenadas por hash (`sha256`) no MongoDB.
- **Gestão e Recuperação de Palavra-passe:**
  - Alteração de palavra-passe na área autenticada (validação da palavra-passe atual e mínimo de 8 caracteres).
  - Fluxo de *"Esqueci-me da palavra-passe"* com envio de ligação única por email via SMTP (`nodemailer`), validade de 30 minutos (`PasswordResetToken` com índice TTL), invalidação após uso e encerramento de sessões anteriores.
- **Google OIDC:** Associação e desassociação de conta Google a contas existentes e início de sessão direto sem palavra-passe (`sub` único por utilizador, PKCE `S256`, `state` e `nonce`).
- **Passkeys (WebAuthn):** Registo de múltiplos dispositivos por conta, login sem necessidade de introduzir email (*discoverable credentials*) e remoção de credenciais.
- **Interface Responsiva:** Suporte para *light mode* e *dark mode* com deteção da preferência do sistema e persistência em `localStorage`.

## Stack Tecnológica

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, `@simplewebauthn/browser`
- **Backend:** Node.js, Fastify 5, TypeBox, Mongoose 9 (MongoDB), `argon2`, `openid-client`, `@simplewebauthn/server`, `nodemailer`

## Pré-requisitos

- Node.js (v20 ou superior recomendado)
- MongoDB a correr localmente ou URI de ligação (ex.: MongoDB Atlas)
- Servidor SMTP ou caixa de testes (ex.: Mailtrap) para o envio de emails de recuperação de palavra-passe
- Credenciais OAuth 2.0 na Google Cloud Console (opcional, para testar o login e associação com Google)

## Instalação e Configuração

1. **Clonar o repositório e instalar dependências:**
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install