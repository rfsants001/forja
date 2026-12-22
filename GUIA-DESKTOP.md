# Forja 0.7.1 · Windows x64

## Desktop

Execute o instalador do Windows e siga as telas de boas-vindas e conclusão. Abra o Forja pelo menu Iniciar ou pela área de trabalho. A instalação é por usuário e o instalador não tem assinatura digital. Se remover o atalho da área de trabalho, as atualizações automáticas respeitam essa escolha.

O desktop usa a porta local 35577 e grava em um perfil próprio. O navegador e o aplicativo têm bancos separados. Para levar o histórico ao desktop, use o backup no Perfil ou o pareamento com a instalação self-hosted. Preserve uma cópia do backup antes da importação.

## Atualizações do Windows

A partir da 0.7.0, a atualização automática preserva os atalhos existentes. Se quiser recriar um atalho ausente na área de trabalho, feche o Forja e execute o instalador da 0.7.1.

Quem vem da 0.6.x ou anterior precisa fechar o aplicativo e rodar o instalador mais recente por cima uma vez. A partir daí, o Forja consulta o GitHub ao abrir e a cada 24 horas. Você pode desativar a consulta, o download em segundo plano ou a instalação ao fechar em **Perfil → Atualizações**. Abra **Histórico de novidades** para consultar as versões publicadas.

Em **Hoje** ou **Treinos**, use **Ver novidades**, **Atualizar e reiniciar** ou **Mais tarde**. Adiar mantém o pacote para a próxima abertura. Um treino aberto em qualquer perfil impede a instalação. Salve também as edições antes de reiniciar. O aplicativo continua funcionando sem internet.

As betas são opcionais e podem ser instáveis. Ao desativá-las, você recebe a próxima versão estável superior à instalada. O Forja valida a assinatura dos metadados e a integridade do pacote. Em caso de erro, confira a conexão e o espaço em disco e use **Verificar agora**.

## Primeiros passos na 0.6.1

As boas-vindas aparecem no primeiro acesso. Você pode iniciar o **tour de cinco etapas**, ir direto à criação de um treino ou pular. O Forja lembra sua escolha automaticamente. Quem atualiza vê apenas um aviso em **Hoje**, uma vez, quando estiver sem treino em andamento.

Em **Hoje** ou **Perfil**, abra **Guia do Forja** para rever o tour. Use **Avançar**, **Voltar**, as setas ou **Esc**. O tour preserva os treinos e não envia pedidos à IA.

No primeiro plano com IA, as dicas acompanham a escolha do local, dos dias e dos extras e a revisão da proposta. Ao treinar, aparecem junto das séries, do cronômetro e do descanso. O **×** dispensa as dicas daquele fluxo. Para vê-las de novo, use **Guia do Forja → Reativar dicas**. As preferências são locais e compartilhadas entre os perfis deste aparelho.

- **Planos prontos** mostra quatro modelos. Confira os dias antes de aplicar. Por padrão, os dias já ocupados são preservados.
- **Criar com IA** usa o provedor e o modelo que você conectar. Revise local, equipamentos, objetivo, duração e proposta antes de salvar. Se o tempo apertar, o assistente pode reduzir acessórios. Se os movimentos principais e os descansos não couberem, aumente a duração ou retire extras.
- **Nova rotina** permite definir a carga alvo em kg e agendar nos dias livres. Deixe os dias em branco para salvar só na biblioteca.
- **Duplicar rotina** abre uma cópia editável. As séries, metas e progressões são copiadas. Histórico, vínculo com o ciclo e agenda ficam na original.
- **Importar plano** abre a importação de JSON com exemplo e prévia. Para arquivos exportados pelo Forja, use o link **Importar plano compartilhado pelo Forja**.

## Progressão e ciclos na 0.5.1

- A montagem e as verificações de volume, equipamento e variações são comuns a todos os provedores de IA. O assistente sugere **Musculação** por padrão e mantém a escolha manual de categoria.
- Nos halteres montáveis, registre o peso por halter. Séries completas com a mesma carga permitem avançar nas repetições mesmo se a primeira sessão não tinha meta em kg. Informe o peso vazio de cada barra em **Equipamentos** para o Forja calcular as montagens. Sem essa informação, confirme a carga à mão.
- Nas barras fixas e paralelas assistidas por máquina do catálogo, registre os quilos de **assistência**. Na progressão dupla, o Forja reduz a assistência ao concluir a faixa com folga e aumenta na recuperação. O contrapeso não entra nos recordes de carga nem na estimativa de 1RM.
- O agachamento sumô usa o mesmo grupo principal nos dois locais. O assistente diferencia flexão e extensão de punho e evita contar nomes duplicados como variações.
- **Perfil → Compartilhar plano** inclui a data inicial, a duração e as rotinas selecionadas do ciclo. A importação preserva um ciclo existente por padrão. Ao substituir dias, o ciclo do arquivo também é aplicado se estiver presente. Arquivos antigos continuam compatíveis.

## Assistente em etapas na 0.5.0

Abra **Treinos → Criar com IA → Criar plano**. Na primeira etapa escolha **Em casa** ou **Academia**, mesmo se o perfil sugerir outro local. O local selecionado vale para a nova rotina. O perfil ativo e a agenda anterior permanecem disponíveis.

1. Escolha o local e o nível. O piloto automático é opcional.
2. Selecione o objetivo.
3. Marque os dias e a duração. Sem dias marcados, a proposta é de uma sessão avulsa.
4. Defina a divisão. Use a mesma em todos os dias, escolha uma sequência ou personalize cada dia. Em **Corpo inteiro** basta marcar os dias.
5. Ajuste prioridades, cardio, referências e restrições. Use **Fixar ou evitar exercícios** para retirar movimentos indisponíveis.
6. Confira progressão, recuperação e duração do ciclo. A prévia indica quando há ajuste automático de volume.
7. Revise a semana e o destino dos dados. Gere a proposta, confira as variações e só então salve.

O piloto automático faz uma consulta para escolher divisão e duração do ciclo depois da etapa 3. A consulta usa local, nível, objetivo, dias e tempo, com o provedor e modelo selecionados. No modo guiado, **Sugerir divisão com IA** faz essa consulta sob demanda. Você pode alterar as escolhas. A geração dos exercícios faz consultas adicionais.

**Em casa**, o assistente seleciona exercícios compatíveis com o inventário e peso corporal. **Na academia**, o inventário doméstico fica fora da seleção, do envio ao modelo e da montagem de cargas. O catálogo geral é uma suposição sobre o que há na academia. Confirme as opções antes de salvar. Na prévia avulsa, use **Trocar variação** quando houver outra opção. Na semanal, escolha o dia ou bloco da troca.

O exemplo abaixo usa três blocos de corpo inteiro quando as três variações estão disponíveis.

| Bloco | Dias | Variação de supino |
| --- | --- | --- |
| A | Segunda e quinta | Máquina |
| B | Terça e sexta | Reto com barra |
| C | Quarta e sábado | Reto com halteres |

O Forja alterna implementos entre blocos e conserva as variações no retorno do bloco. O histórico de carga segue o identificador do exercício. Restrições, exercícios fixados, tempo e divisão podem mudar a sequência.

O rascunho local guarda escolhas por perfil até salvar o treino ou iniciar outro rascunho. Referências anexadas e respostas da IA precisam ser recuperadas separadamente após recarregar. **Formulário completo, modelos e importação** continua disponível.

## Tipos de treino na 0.4.1

Em **Treinos → Criar com IA**, escolha o **Tipo de treino** e depois a **Divisão muscular**. Força, Hipertrofia, Força + hipertrofia, Resistência muscular, Condicionamento geral e Emagrecimento aceitam as seis divisões.

| Divisão | Foco da sessão |
| --- | --- |
| Corpo inteiro | Pernas, empurrar e puxar |
| Superior | Empurrar e puxar com a parte superior |
| Inferior | Quadril, joelhos e trabalho de core quando couber |
| Empurrar | Peito, ombros e tríceps |
| Puxar | Costas, bíceps e acessórios de puxada |
| Pernas | Quadríceps, posteriores, glúteos e panturrilhas |

- Para uma sessão avulsa, deixe a semana sem dias marcados. Para repetir uma divisão, marque os dias. **Personalizar cada dia** permite misturar as divisões e incluir dias de cardio. **Por split** oferece também a sequência Empurrar, Puxar, Pernas, Superior e Inferior.
- **Força** prioriza movimentos compostos de 4 a 8 repetições e pausas de 2 a 3 minutos, com acessórios de 8 a 12. **Força + hipertrofia** combina os primeiros movimentos de força com complementos de 8 a 15. **Resistência muscular** prioriza séries de 15 a 20, com séries menores em puxadas na barra sem assistência. As faixas são escolhas do Forja, ajustáveis no editor. O planejamento considera o princípio da especificidade descrito pelo [ACSM em 2026](https://pubmed.ncbi.nlm.nih.gov/41843416/) e a orientação sobre [resistência muscular local](https://pubmed.ncbi.nlm.nih.gov/19204579/).
- Em sessões curtas, o Forja reduz séries extras e movimentos opcionais. Se o tempo for insuficiente para o mínimo, aumente a duração ou reduza os extras. Confira o plano antes de salvar e ajuste as cargas à sua capacidade.
- Em **Memória do treino**, o aparelho compara até seis sessões dos últimos 42 dias do mesmo perfil, tipo e divisão. Com pelo menos duas sessões, dificuldades recorrentes ou menos de 75% das séries concluídas podem reduzir uma série ou repetição. Com todas as sessões completas, pelo menos duas confortáveis e nenhuma difícil, a progressão pode acrescentar uma repetição em um exercício com carga se houver tempo. Registre esforço e repetições para sinalizar folga. A memória não aumenta o peso automaticamente.
- O resumo adicional fica no aparelho por padrão. Se você autorizar, o provedor recebe os totais de sessões, sessões completas, difíceis e confortáveis, séries previstas e realizadas, tipo, divisão e tendência. A revisão semanal continua mostrando seus próprios agregados antes do envio. Reiniciar a memória preserva o histórico. Restaurar as configurações de um backup desativa o envio do resumo. A adaptação usa contexto na geração e regras locais, sem retreinar o modelo.
- Você pode classificar rotinas manuais ou antigas no editor sem mudar suas séries. Só novos registros gravados com tipo e divisão entram nessa comparação. O histórico anterior é preservado.

## Novidades da 0.4.0

- **Criar com IA → Fixar ou evitar exercícios** mantém as escolhas por perfil. A semana precisa incluir cada fixado pelo menos uma vez. Se um movimento entrar em conflito com os equipamentos ou com a divisão escolhida, revise a seleção antes de salvar.
- **Privacidade da IA** mostra o destino, o modelo e os campos usados no planejamento. O filtro de equipamentos funciona no aparelho. Nomes, pesos e quantidades do inventário e peso corporal exigem ativação. Os exercícios candidatos ainda identificam tipos de equipamento. Desmarque referências para omitir as rotinas anexadas e suas cargas.
- **Revisar semana** reúne os dias iguais, as séries, o tempo de musculação e o cardio. Confira os alertas, abra **Volume semanal por músculo** e compare a proposta com a agenda atual. A estimativa considera o tempo de execução e os descansos. O número de séries sozinho não representa o esforço.
- **Trocar movimento** permite alterar só um dia ou todas as repetições daquele bloco. Confira a nova duração antes de aplicar. O dia editado continua no ciclo de recuperação. Para acessórios consecutivos em casa, **Planejar trocas de anilhas** compara montagens. Uma barra sem peso cadastrado mostra apenas a massa adicionada. A sugestão altera a ordem dos acessórios e preserva os movimentos principais.
- **Treinos → Versões da agenda** guarda as dez últimas cópias locais por perfil. Salvar uma semana pelo assistente guarda a agenda anterior. É possível guardar uma cópia manualmente e restaurar uma versão com o ciclo correspondente. O histórico e as remarcações por data permanecem. As versões são locais e ficam fora do backup portátil. A substituição integral do banco remove as versões locais.
- **Treino incompleto** permite continuar, pausar para retomar neste aparelho ou encerrar como parcial. A pausa mantém o rascunho e desconta o intervalo da duração. A tela Hoje distingue o registro de atividade da conclusão da rotina agendada.
- **Perfil → Compartilhar plano** inclui só as rotinas da semana por padrão. Notas e rotinas fora da agenda são opcionais. Confira a seleção antes de exportar ou imprimir. O diálogo de impressão oferece a opção de salvar em PDF quando disponível.
- **Perfil → Seus dados** permite proteger o backup por senha com Web Crypto, PBKDF2-SHA-256 e AES-256-GCM. Use ao menos 12 caracteres e guarde a senha em lugar seguro. Não há recuperação da senha. O formato JSON sem proteção continua disponível e pode expor os registros a quem tiver o arquivo. A proteção requer o aplicativo, localhost ou HTTPS.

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
