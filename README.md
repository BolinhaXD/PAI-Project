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

- **Node.js** (v20 ou superior recomendado)
- **Docker Desktop** (Windows / macOS) ou **Docker Engine + Docker Compose** (Linux) para correr o MongoDB localmente
- **Credenciais OAuth 2.0 na Google Cloud Console** (necessárias para testar o login/associação com Google)

## Instalação e Configuração

### 1. Clonar o repositório e instalar dependências

```bash
git clone <URL_DO_REPOSITORIO>
cd <NOME_DA_PASTA>
npm install
npm --prefix server install
npm --prefix client install
```

### 2. Arrancar o MongoDB com Docker

Se o repositório incluir `docker-compose.yml` / `compose.yaml`:

```bash
docker compose up -d
```

Em alternativa, podes arrancar um contentor do MongoDB diretamente:

```bash
docker run -d --name pai-mongo -p 27017:27017 mongo:latest
```

### 3. Configurar variáveis de ambiente (`.env`)

Cria o ficheiro `.env` na raiz do projeto a partir do `.env.example`:

```bash
cp .env.example .env
```

*(No Windows PowerShell, se preferires: `Copy-Item .env.example .env`)*

Preenche as variáveis necessárias:

```env
MONGODB_URI=mongodb://localhost:27017/pai-jogo
PORT=3000
NODE_ENV=development
APP_URL=http://localhost:5173
RP_ID=localhost
RP_ORIGIN=http://localhost:5173
GOOGLE_CLIENT_ID=seu_client_id_aqui
GOOGLE_CLIENT_SECRET=seu_client_secret_aqui
```

### 4. Configurar Credenciais Google OAuth 2.0 (Google OIDC)

#### 4.1. Criar um projeto na Google Cloud Console

1. Acede à [Google Cloud Console](https://console.cloud.google.com/).
2. No topo da página, clica no seletor de projetos e escolhe **Novo Projeto**.
3. Dá um nome ao projeto (ex.: `PAI Project`) e clica em **Criar**.

#### 4.2. Configurar o Ecrã de Consentimento OAuth (Google Auth Platform)

1. No menu lateral, vai a **APIs e Serviços** > **Ecrã de consentimento OAuth** (ou **Google Auth Platform** > **Público-alvo** / **Branding**).
2. Seleciona o tipo de utilizador **Externo** e clica em **Criar**.
3. Preenche os campos obrigatórios:
   - **Nome da aplicação:** `PAI Project`
   - **Email de suporte ao utilizador:** o teu email
   - **Dados de contacto do programador:** o teu email
4. Guarda e avança até concluir.
5. Na secção **Público-alvo / Utilizadores de teste**, adiciona os emails das contas Google que vais usar para testar enquanto a aplicação estiver em modo de teste.

#### 4.3. Criar o ID do Cliente OAuth 2.0

1. Vai a **APIs e Serviços** > **Credenciais** (ou **Google Auth Platform** > **Clientes**).
2. Clica em **+ Criar credenciais** > **ID do cliente OAuth**.
3. Em **Tipo de aplicação**, seleciona **Aplicação Web**.
4. Dá um nome ao cliente (ex.: `PAI Web Client`).
5. Em **Origens JavaScript autorizadas**, adiciona:

```text
http://localhost:5173
```

6. Em **URIs de redirecionamento autorizados**, adiciona:

```text
http://localhost:5173/api/auth/google/callback
```

7. Clica em **Criar** e copia o **ID do cliente** e o **Segredo do cliente** para `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no `.env`.

## Executar e Testar

Abre dois terminais na raiz do projeto para arrancar o backend e o frontend:

```bash
# Terminal 1 — Servidor (Fastify)
npm --prefix server run dev

# Terminal 2 — Cliente (Vite)
npm --prefix client run dev
```

Abre a aplicação em **`http://localhost:5173`**.

- **Registo e Login:** Cria uma conta pelo registo tradicional e, na página inicial, associa a conta Google e/ou regista uma **Passkey**.
- **Testar Passkeys sem leitor biométrico / chave USB:** Abre as DevTools do navegador (`F12`), carrega em `Ctrl + Shift + P`, escreve `WebAuthn`, abre **Show WebAuthn**, ativa **Enable virtual authenticator environment** e adiciona um autenticador (`ctap2`, `internal`, com *Supports resident keys* e *Supports user verification* marcados), mantendo as DevTools abertas durante o teste.
