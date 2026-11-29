# ORBE — Organização do código

O projeto adota organização por domínio (feature-first), mantendo a camada de rotas do Next.js fina e separando persistência, UI e contratos compartilhados.

## Estrutura

- `app/`: rotas, layouts e handlers HTTP. As páginas devem compor componentes de `features/` e não concentrar regras de negócio.
- `components/`: componentes globais reutilizados entre domínios, como shell, navegação, autenticação e providers.
- `features/<domínio>/`: funcionalidades agrupadas por contexto (`dashboard`, `accounts`, `transactions`, `planning`, `investments`, `cards`, `reports`, `settings`). Cada domínio pode ter `components/`, `actions.ts`, `services/` e validações próprias quando necessário.
- `models/`: schemas Mongoose e persistência. Não colocar JSX ou regras de apresentação nesta camada.
- `validations/`: schemas Zod e validação de entrada. Actions devem validar novamente no servidor.
- `lib/`: infraestrutura e funções puras compartilhadas (conexão MongoDB, cálculo financeiro, formatação e utilitários sem estado).
- `types/`: contratos compartilhados entre features e shell. Evitar importar tipos de um componente de UI para outro domínio.

## Convenções

1. Server Actions ficam junto ao domínio que altera e sempre obtêm o usuário pela sessão no servidor.
2. Regras financeiras que são reutilizadas devem migrar para `features/<domínio>/services/` ou `lib/` quando forem puras e transversais. Evitar criar services apenas para repassar uma chamada.
3. Componentes específicos de uma tela ficam dentro da feature correspondente; componentes globais ficam em `components/`.
4. Valores monetários persistidos são inteiros em centavos.
5. Rotas legadas `/goals` e `/transactions` permanecem como redirecionamentos para não quebrar favoritos ou links antigos. O modelo `FinancialGoal` é mantido somente para preservar documentos antigos; não deve ser usado em novos fluxos.
6. Antes de remover um arquivo, verificar referências estáticas e dinâmicas, ações de formulário e imports indiretos. Dados/modelos antigos não devem ser apagados apenas porque a interface deixou de usá-los.

## Preparação para Capacitor

A interface usa navegação inferior em telas menores, áreas seguras (`safe-area-inset-*`), alturas dinâmicas (`dvh`) e alvos de toque maiores. O projeto ainda depende de Next.js no servidor, Auth.js e MongoDB; portanto, o Capacitor deverá carregar a aplicação hospedada ou uma arquitetura híbrida com API remota. Não configurar `webDir` como export estático sem antes adaptar autenticação e Server Actions.
