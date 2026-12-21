# Boas-vindas e guia do Forja

A inicialização aguarda a abertura do banco local e a aplicação das preferências. Em caso de erro, oferece nova tentativa. Uma sessão ativa e a rota de pareamento `/conectar` seguem direto para o aplicativo.

## Entrada

- A introdução explica o fluxo do primeiro treino, o armazenamento local e o envio opcional de dados ao provedor de IA.
- Os atalhos abrem planos prontos, o assistente e a criação manual. Nenhum deles grava treinos sem confirmação.
- Detectar a primeira abertura antes de semear o banco. A introdução é automática uma vez. Iniciar o tour, pular ou escolher um atalho grava `Settings.hideIntro` sem caixa de seleção. A chave continua opcional nos backups antigos.
- **Pular introdução** preserva a URL de entrada. **Hoje** e **Perfil** permitem rever o **Guia do Forja**.
- Instalações existentes veem uma nota de versão discreta em Hoje, uma vez por atualização com novidades. Adiar a nota em sessão ativa ou durante o tour.

## Aprendizado progressivo

Exibir uma dica por tarefa, junto do respectivo controle. Priorizar local, dias, extras e revisão ao criar um plano. No treino, explicar o registro das séries e mostrar o descanso apenas com o contador ativo. Ao concluir, indicar como salvar no histórico.

A dispensa vale para o fluxo atual de plano ou treino. A ação **Reativar dicas** restaura os dois. As preferências de aprendizado são locais e comuns aos perfis do aparelho. Elas não devem alterar as agendas, bloquear o registro ou exigir acesso à IA.

## Tour

`AppStartup` monta `ProductTour` sobre o app. O diálogo nativo destaca o perfil, as ações de criação de Treinos, a agenda, o botão da sessão de Hoje e o acesso a Progresso. O tour não aplica modelos nem pede sugestões à IA. O usuário controla o avanço e pode sair a qualquer momento.

## Validação

Use `pnpm test:onboarding` e `pnpm test:layout` no build de produção. Confira a primeira abertura, a atualização sem repetição, a dispensa e a reativação, entrada por link, pareamento, navegação pelo teclado, recuperação do foco, idiomas, temas e movimento reduzido. Verifique se o destaque acompanha o alvo nas larguras móveis e de desktop, com e sem agenda. Os testes automatizados não substituem validação com leitor de tela em aparelho físico.
