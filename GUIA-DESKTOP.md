# Forja · versão de teste

## Desktop

Execute Forja-Windows-x64.exe e abra Forja pelo menu Iniciar. O instalador é por usuário e ainda não é assinado.

O desktop usa a porta local 35577 e grava em um perfil próprio. O navegador e o aplicativo têm bancos separados. Para levar o histórico ao desktop, use o backup no Perfil ou o pareamento com a instalação self-hosted. Preserve uma cópia do backup antes da importação.

## Perfis de treino

Use **Hoje → Criar perfil** ou **Perfil → Perfis de treino**. O perfil inicial **Casa** abre a base original, inclusive rotinas, histórico e equipamentos já cadastrados. Você pode renomeá-lo e definir o local padrão do assistente. Para separar a academia da casa, crie **Academia**, selecione o local **Academia** e clique em **Criar e usar**.

- Troque de perfil no seletor de **Hoje**. Termine ou cancele a sessão antes de trocar. Cada aba continua vinculada ao perfil que abriu até ser recarregada.
- Cada perfil tem agenda, rotinas, catálogo personalizado, equipamentos, histórico, cargas, medidas, ciclos e preferências independentes. Os perfis novos começam com o catálogo básico e herdam a aparência, a unidade e o idioma iniciais.
- Em **Perfil**, edite o nome ou o local e arquive perfis inativos. **Restaurar** torna o perfil disponível de novo sem apagar o histórico. Alterações de nome, local e arquivamento são locais.
- Exporte um backup por perfil. Ao restaurar em outro aparelho, abra ou crie o perfil de destino antes de importar. O arquivo não reúne automaticamente os outros perfis.
- Para sincronizar, use uma instalação atualizada do servidor e habilite a sincronização em **Dispositivos** para cada perfil. Em outro dispositivo pareado, use **Buscar perfis sincronizados**, adicione o perfil e confirme a sincronização em **Dispositivos**. Evite criar uma cópia com o mesmo nome, pois a identidade é um ID único.
- O servidor mantém o banco original e cria um arquivo `profile-<id>.db` por perfil sincronizado. Inclua esses arquivos nos backups do servidor. A sincronização mantém o escopo habitual de rotinas, agenda, registros, exercícios usados e categorias. Equipamentos, medidas e preferências ficam no aparelho.
- A conexão de IA pertence à instalação. Os perfis organizam contextos de treino de uma mesma pessoa. Na versão 0.2.1, aparelhos sem privilégios de proprietário começam sem acesso à sincronização e à IA, inclusive os já pareados. O proprietário deve abrir **Dispositivos → Permissões**, marcar os perfis e salvar. A permissão inclui leitura e escrita. Revogar o acesso interrompe novas operações, mas preserva cópias locais e não cancela operações já iniciadas.
- A cota por dispositivo conta solicitações de IA, incluindo testes e tentativas que falham. Zero bloqueia a IA. Uma semana pode consumir várias solicitações. A contagem reinicia à meia-noite UTC. O proprietário e a janela nativa do Windows podem gerenciar a IA sem cota. No navegador, inclusive em localhost, entre como proprietário ou obtenha autorização.
- Em **Dispositivos**, o proprietário pode arquivar e restaurar até 64 perfis adicionais ativos. Arquivar no servidor pausa a sincronização, preserva o banco e mantém as permissões para uma futura restauração. Confira o ID antes de liberar um perfil com nome repetido.
- Se um treino estiver aberto em outro perfil, use **Retomar treino**. Ao importar um backup, confira a origem, o destino e as chaves que serão sobrescritas. Arquivos antigos sem identificação exigem confirmação. Os identificadores ajudam a conferir a origem, mas não comprovam autenticidade.
- Para distribuir uma compilação assinada, use o SignTool com um certificado de assinatura de código válido. Execute `scripts/sign-windows.ps1 -Stage App -Thumbprint <identificador>` no Windows sobre o pacote gerado, gere o instalador com `node scripts/windows-installer.mjs` e execute o mesmo script com `-Stage Installer`. A distribuição local sem certificado fica sem assinatura.

## Aparência e movimento

Novas instalações usam Rústico. Para uma instalação existente, abra Perfil e selecione Rústico. O modo claro ou escuro é independente da paleta. A opção Reduzir movimento neste dispositivo controla as transições e o app respeita a preferência do sistema.

## ChatGPT com assinatura

Em Perfil → Conexões de IA, conecte o Codex CLI instalado no computador que executa o servidor. Selecione um modelo da lista ou digite o identificador exato de um modelo aceito pela conta. Confirme no botão de ativação. Para usar a escolha automática do CLI, informe default.

O servidor pode definir FORJA_CODEX_MODEL e acrescentar opções com FORJA_CODEX_MODELS separadas por vírgula. O catálogo local pode estar vazio ou desatualizado. A disponibilidade efetiva depende do login e da conta. No self-hosted, a escolha é da instalação e vale para os dispositivos conectados. O projeto não distribui credenciais.

## Treino doméstico

1. Cadastre os equipamentos com quantidade e peso por unidade. Para halteres montáveis, informe o peso de cada barra vazia e cadastre as anilhas separadamente.
2. Em **Hoje → Criar com IA**, escolha **Usar modelo** para preparar A/B/C de segunda a sábado. Confira os três grupos de braços, a duração de musculação e se o cardio está dentro ou fora do tempo total. O botão configura uma proposta. Para aplicar, gere, revise e salve.
3. Confira o nível, o tempo e a recuperação. O atalho de 20 minutos seleciona a configuração de quatro movimentos. A semana leve reduz para uma série por movimento e pausa a progressão no plano salvo. Para voltar à programação habitual, revise o plano ou gere uma nova semana.
4. Verifique a prévia de cada sessão, as séries por músculo principal e a disponibilidade de carga. É possível substituir movimentos quando existem alternativas compatíveis.
5. O modelo usa seis semanas. Ajuste o ciclo antes de salvar. A primeira semana calibra o esforço e a última reduz temporariamente o volume. A recuperação pode vir antes se dois ou mais grupos tiverem metas perdidas ou esforço máximo em dois dias distintos por grupo na semana anterior. Essas metas temporárias valem para as novas rotinas de corpo inteiro do ciclo. A agenda continua salva. A tela Hoje mostra a fase atual.
6. O treino guiado usa o histórico do bloco A, B ou C para sugerir metas. Ative o registro de esforço para informar as repetições em reserva. Abra a lista de cargas para ver a montagem por lado. Confira a montagem e os limites físicos das barras. Pesos de halteres são por halter. Quando os dados são insuficientes, escolha a carga manualmente.

As regras de volume e esforço são heurísticas. Não determinam recuperação fisiológica ou adequação individual. A validação de seis dias usou dados de demonstração e um provedor simulado. Nenhuma conta externa foi chamada nesse teste.

## Desenvolvimento

Com Node 24 e pnpm, entre na raiz do repositório e execute

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm typecheck
pnpm test:week
pnpm test:offline
pnpm desktop
```

Os testes de navegador precisam do Chromium do Playwright ou de PLAYWRIGHT_EXECUTABLE_PATH. Para empacotar vários alvos após pnpm build, execute

```sh
node scripts/package-desktop.mjs win32-x64 darwin-arm64 darwin-x64
```

Os diretórios resultantes ficam em dist/desktop. O código-fonte mantém a licença MIT e o funcionamento gratuito. Android continua como etapa futura.
