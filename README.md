# ORBE — Finanças pessoais

Projeto Next.js em evolução. Esta versão inicia a Etapa 2: base de backend, MongoDB, Mongoose, validações e modelos iniciais.

## Tecnologias
- Next.js + React + TypeScript
- MongoDB Atlas + Mongoose
- Zod para validação de entrada

## 1. Instalação
```bash
npm install
```

## 2. Configurar MongoDB Atlas
1. Crie um cluster no MongoDB Atlas.
2. Em Database Access, crie um usuário de banco de dados.
3. Em Network Access, autorize seu IP de desenvolvimento (evite liberar acesso irrestrito em produção).
4. Copie a connection string do cluster.
5. Crie `.env.local` na raiz e preencha `MONGODB_URI` com a connection string.
Use `.env.example` como referência. Não compartilhe nem envie seu `.env.local` para o Git.


## 3. Executar
```bash
npm run dev
```
Acesse http://localhost:3000.


## 4. Verificar conexão com banco
Abra `http://localhost:3000/api/health`. Quando a conexão estiver funcionando, a API retorna `status: ok` e `database: connected`.

## Estrutura adicionada nesta etapa
- `lib/mongodb.ts`: conexão MongoDB reutilizada durante hot reload.
- `models/User.ts`: usuário e plano (free/plus).
- `models/Account.ts`: contas financeiras.
- `models/Category.ts`: categorias de receita e despesa.
- `validations/account.ts`: validação Zod para contas.
- `validations/category.ts`: validação Zod para categorias.
- `app/api/health/route.ts`: verificação de saúde e conexão do banco.

Os models ainda não possuem endpoints CRUD. Isso será feito depois de implementar autenticação, para garantir que os dados sejam sempre vinculados ao usuário autenticado.


## Valores monetários
Valores persistidos devem usar inteiros em centavos. Exemplo: R$ 259,90 = `25990`. Evite `float` para dinheiro.


## Próximas etapas
1. Autenticação e sessão.
2. Proteção de rotas e isolamento de dados por usuário.
3. CRUD de contas e categorias.
4. CRUD de transações e regras de saldo.

## Etapa 3 — Autenticação

### Dependências adicionadas

- `next-auth` (Auth.js Credentials + JWT session)
- `bcryptjs` (hash de senha)

### Configuração

Copie `.env.example` para `.env.local` e preencha:

```env
MONGODB_URI=...
AUTH_SECRET=...
```

Gere o secret com `openssl rand -base64 32`.

### Rotas

- `/register`: cadastro
- `/login`: login
- `/`: dashboard protegido
- `/api/auth/register`: criação de usuário
- `/api/auth/[...nextauth]`: endpoints Auth.js

O cadastro valida os dados com Zod e salva a senha usando bcrypt. As sessões usam JWT. As rotas de interface são protegidas pelo middleware e a página inicial também verifica a sessão no servidor.

**Antes de produção:** adicionar rate limiting no login e cadastro, verificação de e-mail, fluxo de recuperação de senha, política de privacidade e testes de segurança.
