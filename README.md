# PAI Project

Aplicação web full-stack com autenticação multi-método (registo tradicional, Google OIDC e Passkeys / WebAuthn) e suporte para tema claro e escuro.

## Funcionalidades

- **Registo e Login Tradicional:** Criação de conta obrigatória por email, nome e palavra-passe, com sessões persistidas via cookie `httpOnly` (`sid`).
- **Google OIDC:** Associação e desassociação de conta Google a contas existentes e início de sessão direto sem palavra-passe (`sub` único por utilizador).
- **Passkeys (WebAuthn):** Registo de múltiplos dispositivos por conta, login sem necessidade de introduzir email (*discoverable credentials*) e remoção de credenciais.
- **Interface Responsiva:** Suporte para *light mode* e *dark mode* com persistência local.

## Stack Tecnológica

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, `@simplewebauthn/browser`
- **Backend:** Node.js, Fastify, TypeBox, Mongoose (MongoDB), `openid-client`, `@simplewebauthn/server`

## Pré-requisitos

- Node.js (v20 ou superior recomendado)
- MongoDB a correr localmente ou URI de ligação (ex.: MongoDB Atlas, Docker)
- Credenciais OAuth 2.0 na Google Cloud Console (para testar o login com Google)

## Instalação e Configuração

1. **Clonar o repositório e instalar dependências:**
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
