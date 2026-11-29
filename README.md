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

## Planejamento financeiro e investimentos

- `/planning`: planejamento mensal por renda fixa ou variável, com limites de despesas por categoria em reais ou percentuais e reserva planejada para investimentos.
- `/investments`: carteira de caixa disponível, aportes, ativos, aplicações, resgates, atualização manual de valor de mercado e transferências de volta para contas.
- `/goals`: rota legada redirecionada para `/planning`; os registros antigos de metas permanecem no banco, sem serem apagados.

### Fluxo de dinheiro dos investimentos

1. Um aporte é cadastrado como pendente e vinculado a uma conta bancária.
2. Ao efetivar o aporte, o valor é abatido do saldo da conta e creditado na carteira disponível para investir.
3. Uma aplicação reduz o caixa disponível e aumenta a posição do ativo; não é registrada como despesa de consumo.
4. Um resgate reduz o valor atual do ativo e devolve o dinheiro ao caixa disponível.
5. Uma transferência para conta reduz o caixa disponível e aumenta o saldo da conta bancária de destino.

Os valores são armazenados em centavos inteiros. O valor de mercado dos ativos é informado manualmente; não há integração automática com corretoras, custódia ou cotações. A carteira de investimentos é um saldo separado dos saldos bancários.

### Modelos adicionados

- `PlanningPlan`: renda e distribuição por categoria para cada mês.
- `InvestmentContribution`: aportes pendentes e efetivados, vinculados à conta de origem.
- `InvestmentWallet`: caixa disponível para alocação, com atualização condicional para impedir saldo negativo em operações concorrentes.
- `InvestmentAsset`: cadastro do ativo, custo líquido aplicado e valor de mercado informado.
- `InvestmentOperation`: histórico de aplicações, resgates e transferências para contas.

O Dashboard compara despesas efetivadas com os limites planejados (alertas visuais em 70%, 85% e 100%), exibe o caixa e o patrimônio investido, e o sino do cabeçalho recebe alertas de orçamento a partir de 85%. Relatórios também exibem planejamento atual e patrimônio da carteira.


## Interface mobile e organização

- Em telas menores que `lg`, a navegação principal usa barra inferior com Início, Contas, ação rápida, Cartões e Mais.
- O menu lateral fica restrito ao desktop; o perfil é acessado pelo ícone no topo.
- Busca e notificações permanecem disponíveis no menu Mais.
- Layout preparado para áreas seguras de dispositivos e alturas dinâmicas, útil para futura integração com Capacitor.
- A estrutura segue organização por domínio. Consulte `docs/architecture.md` antes de adicionar novos módulos ou mover arquivos.
- Rotas antigas `/goals` e `/transactions` foram mantidas como redirecionamentos de compatibilidade; o modelo legado de metas permanece para preservar dados existentes.
