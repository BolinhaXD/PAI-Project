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

## Para correr com Docker
### 1. Pré-requisitos
Certifica-te de que tens instalado e a correr na tua máquina:

- [Docker Desktop](https://docs.docker.com/get-docker/) (Windows / macOS) ou **Docker Engine + Docker Compose** (Linux)

### 2. Criar o ficheiro de ambiente do servidor
Na pasta `server/`, cria o ficheiro `.env` a partir do ficheiro de exemplo e preenche as tuas variáveis de ambiente:
bash

## Configurar Credenciais Google OAuth 2.0 (Google OIDC)
Para ativar o início de sessão e a associação de contas com o Google, cria as credenciais na **Google Cloud Console**:
### 1. Criar um projeto na Google Cloud Console

1. Acede à [Google Cloud Console](https://console.cloud.google.com/).
2. No topo da página, clica no seletor de projetos e escolhe **Novo Projeto**.
3. Dá um nome ao projeto (ex.: `PAI Project`) e clica em **Criar**.
### 2. Configurar o Ecrã de Consentimento OAuth (Google Auth Platform)

1. No menu lateral, vai a **APIs e Serviços** > **Ecrã de consentimento OAuth** (ou **Google Auth Platform** > **Público-alvo** / **Branding**).
2. Seleciona o tipo de utilizador **Externo** e clica em **Criar**.
3. Preenche os campos obrigatórios:
   - **Nome da aplicação:** `PAI Project`
   - **Email de suporte ao utilizador:** o teu email
   - **Dados de contacto do programador:** o teu email
4. Guarda e avança até concluir.
5. Na secção **Público-alvo / Utilizadores de teste**, adiciona os emails das contas Google que vais usar para testar enquanto a aplicação estiver em modo de teste.
### 3. Criar o ID do Cliente OAuth 2.0

1. Vai a **APIs e Serviços** > **Credenciais** (ou **Google Auth Platform** > **Clientes**).
2. Clica em **+ Criar credenciais** > **ID do cliente OAuth**.
3. Em **Tipo de aplicação**, seleciona **Aplicação Web**.
4. Dá um nome ao cliente (ex.: `PAI Web Client`).
5. Em **Origens JavaScript autorizadas**, adiciona:
   ```text
   http://localhost:5173

## Instalação e Configuração
1. **Clonar o repositório e instalar dependências:**
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
