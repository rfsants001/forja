# Boas-vindas e guia do Forja

A inicialização aguarda a abertura do banco local e a aplicação das preferências. Em caso de erro, oferece nova tentativa. Uma sessão ativa e a rota de pareamento `/conectar` seguem direto para o aplicativo.

## Entrada

- A introdução explica o fluxo do primeiro treino, o armazenamento local e o envio opcional de dados ao provedor de IA.
- Os atalhos abrem planos prontos, o assistente e a criação manual. Nenhum deles grava treinos sem confirmação.
- **Não mostrar a introdução novamente** começa desmarcado. A preferência local `Settings.hideIntro` continua opcional em backups.
- **Pular introdução** preserva a URL de entrada. **Hoje → Guia do Forja** permite rever o guia mesmo com a preferência ativada.

## Tour

`AppStartup` monta `ProductTour` sobre o app. O diálogo nativo destaca o perfil, as ações de criação de Treinos, a agenda, o botão da sessão de Hoje e o acesso a Progresso. O tour não aplica modelos nem pede sugestões à IA. O usuário controla o avanço e pode sair a qualquer momento.

## Validação

Use `pnpm test:onboarding` e `pnpm test:layout` no build de produção. Confira a preferência marcada e desmarcada, entrada por link, pareamento, navegação pelo teclado, recuperação do foco, idiomas, temas e movimento reduzido. Verifique se o destaque acompanha o alvo nas larguras móveis e de desktop, com e sem agenda. Os testes automatizados não substituem validação com leitor de tela em aparelho físico.
