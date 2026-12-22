<h1 align="center">
  <a href="#screenshots">
    <img src="assets/brand/forja-banner.webp" width="1440" alt="Forja, a strength training journal for desktop and mobile. Explore load progression and guided workout screens." />
  </a>
</h1>

<p align="center">
  Crie rotinas, registre séries e acompanhe a evolução das cargas em casa ou na academia.
  <br />
  Gratuito e de código aberto. Funciona offline e usa a sua própria IA.
</p>

<p align="center">
  <a href="https://github.com/rfsants001/forja/releases/latest/download/Forja-Windows-x64.exe"><img src="assets/brand/download-windows.svg" width="360" alt="Baixar Forja 0.7.1 para Windows 10 ou 11, x64" /></a>
  <br />
  <strong>Forja 0.7.1 · Windows x64</strong> · Atualizações automáticas
  <br />
  <a href="#windows-x64">Como instalar</a> · <a href="#screenshots">Ver telas</a> · <a href="#run-locally">Rodar a versão web</a>
</p>

<p align="center">
  <a href="#phone-quick-start">Phone guide</a> · <a href="#install-as-an-app">Install as an app</a> · <a href="#sync-desktop-and-mobile">Set up sync</a> · <a href="#your-data">Back up your data</a>
</p>

<a name="telas"></a>
<a name="capturas"></a>

<a name="windows-x64"></a>

## Windows 10 e 11 x64

[Baixar Forja para Windows x64](https://github.com/rfsants001/forja/releases/latest/download/Forja-Windows-x64.exe) · [Notas da versão e SHA-256](https://github.com/rfsants001/forja/releases/latest)

Execute o instalador do Windows e siga as telas de boas-vindas e conclusão. A instalação é por usuário e cria atalhos do **Forja** no menu Iniciar e na área de trabalho. As atualizações automáticas preservam sua escolha se você remover o atalho da área de trabalho. O aplicativo empacotado dispensa o Node. O instalador é distribuído sem assinatura digital. Para remover o programa, use **Configurações → Aplicativos → Forja**. O desinstalador remove os atalhos dessa instalação e preserva seus dados de treino.

O aplicativo usa a porta local 35577. Os dados da versão web e do desktop ficam em armazenamentos separados. Para migrar, exporte o backup no navegador e importe no perfil correspondente no desktop. A instalação não transfere dados automaticamente.

### Atualizações do Windows

**Já usa a 0.7.0?** Abra o Forja e aguarde o download. Feche o aplicativo para instalar a atualização ou use **Perfil → Atualizações → Verificar agora**. A atualização mantém seus atalhos. Para recriar um atalho ausente na área de trabalho, execute o instalador novamente.

**Usa a 0.6.x ou anterior?** Feche o Forja e rode o instalador mais recente uma última vez, sem desinstalar. Seus perfis e treinos continuam no mesmo lugar.

- **Perfil → Atualizações** mostra a versão, o horário da última consulta e o histórico de novidades. A consulta ao GitHub ocorre ao abrir e a cada 24 horas. Os controles de consulta, download e instalação são independentes. Treinos e credenciais de IA ficam fora dessas requisições.
- Por padrão, o Forja baixa versões estáveis em segundo plano e instala ao fechar. **Atualizar e reiniciar** aplica na hora. **Mais tarde** adia até a próxima abertura. Finalize o treino em todos os perfis e feche editores e diálogos para liberar a instalação.
- A participação em betas é opcional. Ao sair, o aplicativo espera uma versão estável mais recente. A versão web continua com seu mecanismo próprio de atualização.
- O aplicativo confere a assinatura Ed25519 dos metadados, o tamanho e o SHA-256 do instalador. O instalador é extraído em outra pasta antes de substituir o programa. O certificado Authenticode do Windows é independente e não acompanha o instalador.

Para compilar, instale Node 24, pnpm e NSIS 3 com `makensis` no PATH. O auxiliar usa o compilador .NET Framework do Windows ou do WSL. Em Linux sem Windows, instale `mono-mcs`. Execute `pnpm install --frozen-lockfile` e `pnpm desktop:windows`. O resultado fica em `dist/desktop/Forja-Windows-x64.exe`. Veja [como validar e publicar](releases/README.md).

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

A versão do código local pode estar adiante da publicação no botão de download. Para gerar o instalador desta revisão no ambiente de desenvolvimento, use `pnpm desktop:windows` com Node 24, pnpm e NSIS. O arquivo de saída é `dist/desktop/Forja-Windows-x64.exe`. A assinatura com certificado próprio continua disponível em `scripts/sign-windows.ps1`.

### Validação

Use `pnpm test` para os testes de núcleo e servidor, incluindo 1.296 combinações de objetivo, divisão, nível, local e duração e 64 cenários de corpo inteiro. Os comandos `pnpm test:layout`, `pnpm test:onboarding`, `pnpm test:wizard`, `pnpm test:types`, `pnpm test:review`, `pnpm test:week` e `pnpm test:offline` exercitam os fluxos no Chromium com dados descartáveis. Os testes automatizados usam respostas de IA simuladas. Para o modelo de seis dias com abdômen, execute `FORJA_PRESET=1 FORJA_ABS=1 pnpm test:week` no WSL.

## Planejamento semanal e acesso à IA no Windows

Em **Criar com IA**, selecione **Corpo inteiro** e marque os dias. Use **Personalizar cada dia** para definir divisões manualmente. Em semanas com várias referências, a configuração automática distribui as referências em ordem.

O atalho **Corpo inteiro A/B/C → Usar modelo** prepara uma semana avançada em casa de segunda a sábado. São 60 minutos disponíveis para musculação e 30 minutos de caminhada à parte. O seletor **Tempo do cardio** permite incluir a caminhada no tempo total. Confira os minutos antes de gerar. Com tempo insuficiente, o planejador reduz movimentos opcionais ou pede mais tempo.

Na hipertrofia com quatro sessões de corpo inteiro, os blocos seguem A/B. Com cinco a sete, seguem A/B/C. Cada repetição idêntica compartilha a rotina e o histórico de progressão. Um ajuste manual ou uma referência diferente pode separar as rotinas. A tabela de volume distingue séries diretas das indiretas e agrupa costas e dorsais sem contar duas vezes o mesmo movimento. A referência de [cerca de 10 séries por grupo](https://pubmed.ncbi.nlm.nih.gov/41843416/) orienta a revisão da semana e deve ser individualizada.

**Planejamento conjunto.** Em semanas de hipertrofia com quatro a sete dias exclusivamente de corpo inteiro e sem referências individuais, o Forja solicita todos os blocos à IA numa chamada. O provedor recebe o calendário, a duração do ciclo e o catálogo elegível. O histórico de esforço usado na progressão fica no app. A IA escolhe movimentos, ordem, distribuição de acessórios e repetições. O Forja valida IDs, dose, tempo, equipamento e cobertura. A prévia identifica as escolhas da IA e os complementos locais. Com referências individuais ou divisões mistas, o assistente continua planejando por sessão.

**Esforço e carga.** Em recuperação normal, A dá prioridade a cargas mais altas com 1–2 repetições em reserva, B usa 2–3 e C usa 3–4. C tem até duas séries por movimento e diminui as repetições de compostos com resistência fixa, como barra fixa. Com abdômen diário, o app pode alternar abdominal reverso, prancha frontal e lateral, cronometradas em segundos. O histórico de cada bloco orienta a próxima meta. O Forja confere todas as séries antes de aumentar o peso e segura aumentos quando há esforço alto ou metas perdidas. Abra as opções de carga para conferir as anilhas por lado. Se a barra ou o cabo estiver sem peso cadastrado, a indicação considera apenas as anilhas. Confira travas, espaço e capacidade física.

**Ciclo adaptativo.** O modelo preenche seis semanas por padrão. Você pode escolher de quatro a oito semanas, dez ou doze ou manter a configuração existente. A primeira semana calibra o esforço. As seguintes progridem quando as metas são cumpridas. A última reduz para uma série por movimento, preservando o cardio. A redução se antecipa se, na semana anterior do ciclo, pelo menos dois grupos tiveram cada um dois dias com repetições abaixo da meta ou esforço máximo registrado (RIR 0 ou RPE 10). O treino guiado ajusta a meta de forma temporária nas novas rotinas de corpo inteiro desse ciclo. A agenda, os treinos anteriores e a base da progressão continuam intactos. O ciclo começa ao salvar no perfil. Importar um arquivo de rotinas por si só não inicia um ciclo.

**Sinais para revisão.** A tela Hoje separa séries concluídas diretas e indiretas nos últimos sete dias. A prévia sinaliza sobreposição a partir de 18 séries estimadas, dando metade do peso a cada participação indireta, conforme o método fracionário estudado por [Pelland e colaboradores](https://pubmed.ncbi.nlm.nih.gov/41343037/). O limiar e as regras de recuperação são escolhas de produto para revisão individual. Eles não medem fadiga fisiológica.

Em **Extras nos dias de musculação**, marque bíceps, tríceps, antebraços, abdômen ou panturrilhas. Combine com cardio e um exercício personalizado. O atalho **Braços todo dia** marca bíceps, tríceps e antebraços. Os demais grupos podem ser marcados individualmente. Os dias exclusivos de cardio ficam fora da rotação.

- **Todos os dias** é o padrão ao marcar grupos. O modelo de hipertrofia prevê duas séries diretas por grupo e por sessão, se a recuperação estiver normal. Em semana leve ou com cansaço, a meta cai para uma série. O trabalho indireto aparece à parte.
- **Alternado** prioriza um grupo por sessão, na ordem em que você marcou as opções. A divisão principal ainda pode trabalhar os outros grupos.
- Em **Inteligente**, o Forja acompanha os totais diretos e indiretos da semana em construção. Para escolher até uma série extra, o app dá peso dois às séries diretas e um às indiretas. Evita o complemento de um grupo com trabalho direto ou três séries indiretas no dia anterior ou na sessão atual. Com cansaço ou semana leve, suspende os complementos automáticos por grupo. Esses critérios são heurísticas de planejamento. Revise a proposta antes de salvar.

Em **Conexões de IA → API direta**, o proprietário pode informar a própria chave e o ID do modelo OpenAI ou Claude. A conexão usa uma chamada de teste potencialmente cobrada, permanece na memória do servidor e substitui temporariamente o provedor anterior. Desconecte para voltar. A API tem cobrança própria e não utiliza os créditos de uma assinatura do aplicativo. Os fluxos por assinatura continuam dependendo das ferramentas oficiais. Consulte as permissões dos aparelhos antes de conectar.

## Training profiles

Open **Today → New profile** or **Profile → Training profiles**. The first profile keeps the original database. Create a separate home or gym profile and switch from Today when no workout is active. Backups and sync apply to the selected profile. On a paired device use **Find synced profiles**, then enable sync for the added profile. Owners must explicitly grant read/write access per profile and set the device's daily AI quota under Devices. This applies to previously paired devices too.

## Screenshots

[![Forja on desktop: a training journal with load progression, today's workout, and a weekly schedule.](assets/screenshots/hoje-desktop.webp)](assets/screenshots/hoje-desktop.webp)

<table>
  <tr>
    <th scope="col">Today on mobile</th>
    <th scope="col">Guided workout on mobile</th>
    <th scope="col">History on mobile</th>
  </tr>
  <tr>
    <td><a href="assets/screenshots/hoje.webp"><img src="assets/screenshots/hoje.webp" width="240" alt="Today screen in graphite and orange, showing the next workout, load progression, and weekly schedule"></a></td>
    <td><a href="assets/screenshots/treino-mobile.webp"><img src="assets/screenshots/treino-mobile.webp" width="240" alt="Sets, rest timer, bench press demonstration, and muscle map in a guided workout"></a></td>
    <td><a href="assets/screenshots/historico-mobile.webp"><img src="assets/screenshots/historico-mobile.webp" width="240" alt="Last week's history, with sessions grouped by day and an expanded session showing its sets"></a></td>
  </tr>
</table>

<details>
  <summary><strong>Explore more desktop screens</strong></summary>
  <br />
  <table>
    <tr><th scope="col">History</th><th scope="col">Progress</th></tr>
    <tr>
      <td><a href="assets/screenshots/historico.webp"><img src="assets/screenshots/historico.webp" width="480" alt="History filtered to the previous week, with daily sessions, volume, sets, and a muscle map"></a></td>
      <td><a href="assets/screenshots/progresso.webp"><img src="assets/screenshots/progresso.webp" width="480" alt="Progress dashboard with activity, training volume, and a muscle map"></a></td>
    </tr>
    <tr><th scope="col">Exercise atlas</th><th scope="col">Guided workout</th></tr>
    <tr>
      <td><a href="assets/screenshots/atlas.webp"><img src="assets/screenshots/atlas.webp" width="480" alt="Bench press demonstration with primary and secondary muscles highlighted"></a></td>
      <td><a href="assets/screenshots/treino-guiado.webp"><img src="assets/screenshots/treino-guiado.webp" width="480" alt="Guided workout with sets and rest beside the demonstration, YouTube search, and muscle map"></a></td>
    </tr>
  </table>
</details>

<details>
  <summary><strong>Explore sync, the Assistant, and load progression</strong></summary>
  <br />
  <table>
    <tr><th scope="col">Pairing on desktop</th><th scope="col">Devices on mobile</th></tr>
    <tr>
      <td><a href="assets/screenshots/dispositivos-desktop.webp"><img src="assets/screenshots/dispositivos-desktop.webp" width="480" alt="Desktop device pairing with a QR code and manual pairing code"></a></td>
      <td><a href="assets/screenshots/dispositivos-mobile.webp"><img src="assets/screenshots/dispositivos-mobile.webp" width="240" alt="Self-hosted installation status on a phone"></a></td>
    </tr>
    <tr><th scope="col">Weekly review</th><th scope="col">Load progression</th></tr>
    <tr>
      <td><a href="assets/screenshots/assistente-desktop.webp"><img src="assets/screenshots/assistente-desktop.webp" width="480" alt="Training Assistant with a sample weekly review and exercise replacement"></a></td>
      <td><a href="assets/screenshots/evolucao-desktop.webp"><img src="assets/screenshots/evolucao-desktop.webp" width="480" alt="Load progression by exercise, with a date range and training records"></a></td>
    </tr>
  </table>
</details>

<details>
  <summary><strong>Explore onboarding and AI weekly planning</strong></summary>
  <br />
  <table>
    <tr><th scope="col">Desktop introduction</th><th scope="col">Mobile introduction</th></tr>
    <tr>
      <td><a href="assets/screenshots/boas-vindas-desktop.png"><img src="assets/screenshots/boas-vindas-desktop.png" width="560" alt="Forja introduction with slide navigation, a skip button, and an option to hide future introductions"></a></td>
      <td><a href="assets/screenshots/boas-vindas-mobile.png"><img src="assets/screenshots/boas-vindas-mobile.png" width="240" alt="Mobile introduction with a sample schedule and accessible controls"></a></td>
    </tr>
  </table>

  [![Weekly planning with a global training level, day selection, and controls for six Push, Pull, and Legs sessions.](assets/screenshots/coach-dias-desktop.png)](assets/screenshots/coach-dias-desktop.png)
</details>

<details>
  <summary><strong>Keep your plan: import JSON without AI on desktop and mobile</strong></summary>
  <br />
  <table>
    <tr><th scope="col">Desktop preview and scheduling</th><th scope="col">The same controls on mobile</th></tr>
    <tr>
      <td><a href="assets/screenshots/importar-json-desktop.png"><img src="assets/screenshots/importar-json-desktop.png" width="560" alt="JSON import with routine previews, training days, and category selection, without AI"></a></td>
      <td><a href="assets/screenshots/importar-json-mobile.png"><img src="assets/screenshots/importar-json-mobile.png" width="240" alt="Mobile import with day selection buttons and a visible Import and schedule action"></a></td>
    </tr>
  </table>
</details>

<sub>App screenshots use demonstration data. The Assistant screenshot uses a simulated provider.</sub>

<a name="do-primeiro-treino-ao-proximo"></a>

## From your first workout to the next

At startup, Forja prepares your local data and introduces the app in four slides. You can skip the introduction or select **Do not show the introduction again**. This preference is saved on the current device.

| Step | What you do in Forja |
| --- | --- |
| **Plan** | Start with a home strength, full body, upper/lower, or 5×5 plan. Build your routines, schedule them throughout the week, and adjust individual dates when needed. |
| **Train** | Follow the workout and log reps, weight, time, or distance. Use timers, supersets, and warm-up sets. In **Exercise guide**, view demonstrations, primary and secondary muscles, and YouTube search results for the exercise. |
| **Progress** | See your next target, the reasoning behind it, and load progression by exercise over 4 or 8 weeks. Track volume, records, effort, and body measurements. In **History**, filter by week or date range and expand a session to inspect its muscle map, sets, and warm-ups or correct your records. |
| **Find exercises** | Filter by your available equipment or the muscles involved. Browse the atlas and exercise demonstrations available offline. |

New profiles use **Rústico** with copper accents and locally bundled fonts. Existing profiles keep their previous palette. Change the appearance or reduce motion under **Profile → Settings**. The operating system's reduced-motion preference also applies.

Build the desktop app with `pnpm desktop` after installation. The output goes to `dist/desktop`. Each desktop profile has its own local database. See the [desktop and training guide in Portuguese](GUIA-DESKTOP.md) for migration, supported targets and packaging limitations.

Run `pnpm test:week` to exercise the six-day home workflow in Chromium with a simulated provider. The test uses isolated data and no external account.
 During a workout, the rest timer keeps running while you consult the **Exercise guide**. Local guide resources work after the app has loaded. YouTube search opens a separate tab and uses your device's internet connection.

Under **Workouts → My routines**, **Delete plan** removes the group created from a starter plan. Use a routine's trash button to delete it individually. Associated schedule entries are removed, while completed sessions remain in History.

<details>
  <summary><strong>How progression rules work</strong></summary>

| Rule | How Forja calculates the next target |
| --- | --- |
| Manual | Uses your last record as a reference. |
| Linear | Increases weight after you meet the target and may reduce it after repeated misses. |
| Greyskull LP | Uses the reps in your final set to determine the increase. |
| Double progression | Increases reps within the prescribed range before increasing weight. |
| Time | Adjusts the duration target for timed exercises. |
| 5/3/1 | Prescribes sets using percentages and increases the training max after a completed cycle. |

Warm-up sets remain in History but do not count toward progression targets, volume, or records. Each session stores the target that applied when you trained.

</details>

<a name="rodar-localmente"></a>

## Run locally

You need **Git**, **Node.js 24**, and **pnpm 10.34.9** or **12.16.1**. To install the version used for clean-clone verification, run `npm install --global pnpm@10.34.9`.

```sh
git clone https://github.com/rfsants001/forja.git
cd forja
pnpm install --frozen-lockfile
npm start
```

Open **http://localhost:5577**. On **Today**, select **Start with a plan** to prepare your first workout. For development with automatic reloading, use `npm run dev` instead of `npm start`. Both commands run the app with the Assistant API.

<a name="instalar-como-app"></a>

## Install as an app

Run `npm start` and open **http://localhost:5577**. The command builds the app and starts the server. Once the app has loaded, choose **Install app** or **Add to Home Screen** in your browser. To use another device, serve your installation over HTTPS.

## Phone quick start

Start Forja with `npm start`. For the first phone connection, open your **reachable HTTPS installation** on both devices; `localhost` only works on the computer. Export a backup before moving existing data to a new address. See [network setup](#sync-desktop-and-mobile) for the server configuration.

<table>
  <tr><th scope="col">1 · Pair once (optional)</th><th scope="col">2 · Prepare your phone</th></tr>
  <tr>
    <td align="center"><a href="assets/screenshots/phone-guide-pair.png"><img src="assets/screenshots/phone-guide-pair.png" width="520" alt="Desktop Devices screen showing a pairing QR code and manual code"></a></td>
    <td align="center"><a href="assets/screenshots/phone-guide-ready.png"><img src="assets/screenshots/phone-guide-ready.png" width="240" alt="Phone showing Ready to train offline after checking local resources and the saved plan"></a></td>
  </tr>
  <tr>
    <td>To sync with your computer, open <strong>Profile → Devices</strong>, sign in as owner, and choose <strong>Pair a device</strong>. Scan the QR on your phone, approve the request on the computer, then review and confirm sync.</td>
    <td>Save or sync your plan. Open <strong>Profile → Train anywhere</strong> and wait for <strong>Ready to train offline</strong>. Install through your browser’s <strong>Install app</strong> or <strong>Add to Home Screen</strong> option.</td>
  </tr>
  <tr><th scope="col">3 · Train anywhere</th><th scope="col">4 · Sync when you reconnect</th></tr>
  <tr>
    <td align="center"><a href="assets/screenshots/phone-guide-workout.png"><img src="assets/screenshots/phone-guide-workout.png" width="240" alt="Guided workout running offline with saved sets and a rest timer"></a></td>
    <td align="center"><a href="assets/screenshots/phone-guide-synced.png"><img src="assets/screenshots/phone-guide-synced.png" width="240" alt="Phone Devices screen after reconnecting, with no pending changes and the latest sync time"></a></td>
  </tr>
  <tr>
    <td>At the gym, open your saved workout, log sets and finish—even with the internet and computer switched off. Your records stay on the phone.</td>
    <td>Open Forja when your server is reachable again. Pending changes sync automatically; check <strong>Profile → Devices</strong> for status or conflicts.</td>
  </tr>
</table>

<sub>Real app captures with demonstration data and an example address. Pairing is optional for offline training. ZeroTier or another VPN can provide remote access; trusted HTTPS is still required for initial mobile PWA setup.</sub>

## Train offline at the gym

Save your plan on the phone, then open **Profile → Train anywhere**. Forja checks the app files in Cache Storage and the plan's local exercise definitions before showing **Ready to train offline**. Keep the app open while the initial resources download. **Check resources** also repairs missing cached files when the original version is reachable.

Once prepared, open Forja at the gym with the internet and your computer switched off. Log sets, weights and rest, finish your workout, and reopen it in History. If the device is paired, changes wait locally until the app is open and can reach your server again. A VPN is optional for remote server access; it is not needed to execute a saved workout.

Use **Protect storage** to request persistent browser storage, and keep backups. The browser may decline the request. Clearing app data still removes local records. Backups include plans and completed workouts, not the active session. Storage failures show a warning and a retry action; keep the app open until your draft is saved successfully.

Updates require confirmation and wait until you finish or cancel an active workout. Local exercise demonstrations and the muscle atlas work offline when present in the catalog. YouTube and new AI proposals require a connection to their services. Initial mobile PWA setup still requires trusted HTTPS; native desktop installers remain planned.



<a name="sincronizar-pc-e-celular"></a>

## Sync desktop and mobile

The optional self-hosted installation serves the PWA and API from the same origin and stores synced data in SQLite. To try it on your computer, run:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm self-host
```

In another terminal, run `pnpm self-host:admin` to retrieve the owner key. Open **http://127.0.0.1:8787**, then go to **Profile → Devices → Sign in as owner**. Enter the key, compare both sides under **Review data**, and confirm sync.

For phone access, use a trusted HTTPS origin that both devices can reach through your network or VPN. Configure the address before installing the PWA. With an HTTPS proxy on the same computer, use a configuration like this:

```sh
FORJA_URL=https://forja.your-domain.example \
FORJA_HOST=127.0.0.1 FORJA_PORT=8787 \
FORJA_DATA_DIR=./data/forja FORJA_TIME_ZONE=America/Sao_Paulo \
pnpm self-host
```

Point the HTTPS proxy to `127.0.0.1:8787`. You can also serve TLS directly from the process using `FORJA_TLS_CERT` and `FORJA_TLS_KEY`. Use the same `FORJA_DATA_DIR` when retrieving the owner key. The configured address appears in the QR code.

1. On your computer, open **Devices → Pair a device**.
2. On your phone, scan the QR code with the camera or visit the displayed address and enter the code.
3. Approve the request on your computer, grant access under **Devices → Permissions**, review the data on your phone, and confirm. Workouts completed offline are queued and uploaded when you reconnect. The Devices screen shows the latest sync, pending changes, and conflicts.

If you used Forja at another address, export a JSON backup there and import it into the new origin before syncing. Sync covers routines, the weekly schedule and date overrides, categories, referenced custom exercises, and completed workouts. Body measurements, body weight, preferences, personal library notes, and the active workout remain on each device.

To copy the entire installation, stop the server and copy the data directory, including the owner key and SQLite files. Keep the copy private. Restore it while the server is stopped, then check device connections after restarting. The review window uses `FORJA_TIME_ZONE` or the host's time zone.

<a name="assistente-local"></a>

<a name="assistente-de-treino"></a>

## Training Assistant

With Forja running through `npm start` or `npm run dev`, open **Profile → AI connections**. The Assistant runs on the computer hosting the server. **Devices** handles sync and remote access.

- **Ollama.** Keep Ollama running with a model installed. Select **Check Ollama**, choose a model, and click **Use in Assistant**. Forja detects the local service at `http://127.0.0.1:11434`. Administrators can set `FORJA_OLLAMA_URL` to use another endpoint.
- **Codex CLI.** Install the official CLI on Windows, macOS, or Linux and confirm that `codex --version` works in the terminal used to start Forja. One option available on all three platforms is `npm install -g @openai/codex`. On Linux, also install Bubblewrap. Under **Profile → AI connections**, select **Connect ChatGPT**, complete sign-in, choose a model or enter a supported model ID, then select **Use in Assistant**. Set `default` to let the CLI choose. The picker uses the local CLI model cache when available. Installation owners can add comma-separated suggestions with `FORJA_CODEX_MODELS`. The provider checks actual subscription access at generation time. [Codex installation](https://learn.chatgpt.com/docs/cli) · [Codex authentication](https://learn.chatgpt.com/docs/auth).
- **Claude Code (Claude subscription).** Install the official Claude Code and confirm that `claude --version` works in the terminal used to start Forja. Then run `pnpm self-host:claude-login` on the host: it creates the dedicated profile `~/.local/share/forja-claude` and opens Anthropic's own sign-in with `claude auth login --claudeai`. Under **Profile → AI connections**, choose a model (`sonnet`, `haiku` or `opus`) and select **Use in Assistant**. `pnpm self-host:claude-probe` checks the profile with fictional data. [Claude Code setup](https://code.claude.com/docs/en/setup).

<a name="claude-code-por-assinatura"></a>

#### How Forja uses Claude Code

Forja runs the unmodified `claude` binary in print mode with a JSON schema, no tools, no MCP servers, no slash commands, no setting sources and no session persistence, from an empty temporary folder. The run only sees the dedicated `CLAUDE_CONFIG_DIR`, so your personal `~/.claude` hooks, plugins, memory and MCP servers are never loaded. `ANTHROPIC_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN` and other credentials are removed from the child environment, and the profile must be a subscription sign-in (`claude.ai`), so usage counts against your plan and never against API billing. Forja never reads, stores or forwards the credentials.

This is meant for the personal use of the owner of a self-hosted installation, the case [Anthropic's policy](https://code.claude.com/docs/en/legal-and-compliance#authentication-and-credential-use) allows: a subscriber signed in to the unmodified Claude Code binary. Do not use it to serve other people. Plan usage limits apply; when reached, the Assistant shows the limit message. Advanced installations can set `FORJA_CLAUDE_BINARY`, `FORJA_CLAUDE_HOME`, `FORJA_CLAUDE_MODEL` and `FORJA_COACH_PROVIDER=claude-code`.

<a name="montar-um-treino-com-codex-por-assinatura"></a>

<a name="montar-um-treino"></a>

### Build a workout

Open **Workouts → Build a workout with AI**. Set the location, goal, **overall training level**, and **duration per session**. The standard exercise counts are four, six and eight by level. Full-body hypertrophy weeks with at least four strength sessions adjust the count to respect the available time and selected muscles. Identical A/B or A/B/C blocks share routine history. The cardio duration can be included in the time budget or added afterwards. Dedicated cardio days retain their timed block. The coach proposes sets, reps, and rest. Before displaying a result, Forja checks estimated duration, exercise order, and suitability for the goal. **How Forja built this workout** explains the progression and the basis for the choices. [ACSM resistance training position stand](https://acsm.org/resistance-training-guidelines-update-2026/).

For full-body hypertrophy without individual references, the assistant proposes the entire four-to-seven-day rotation in one request. Forja checks the proposal locally, labels the source of each exercise, and shows the plate combination on each side. The six-week preset calibrates effort in week one, then progresses, with a lighter final week. Repeated misses or maximum effort in two or more muscle groups on two separate days per group can trigger earlier recovery. This rule only adjusts new routines linked to the cycle.

In **Create with AI**, select your training days first. Full body uses all selected days automatically. Choose **Customize each day** to set different types. Attaching JSON is optional and preserves the days and types you have already selected. When a plan is attached, each day's controls also let you choose a reference routine. In **By split**, select a split and your days; the preview shows the schedule before generation.

Your time setting applies to **each individual session**: 60 minutes across six days means up to 60 minutes on each day. If the exercises and rest periods for your level do not fit, or your equipment does not provide enough compatible options, Forja explains the limitation. Adjust the duration, level, or inventory. **Import unchanged** preserves the file's content and lets you schedule its routines on your chosen days. When generating from a reference, the preview compares exercise and set counts before and after, and lists examples not covered by the eligible catalog. The comparison is saved in the routine's note. Selection avoids translated duplicates and excessive calf or wrist exercises; duration estimates include both sides of explicitly unilateral exercises and rest between exercises.

Under **Use a previous workout as reference**, choose a History session, a Hevy, Strong, or FitNotes CSV, a Forja JSON file, or **External plan (CSV or JSON)**. The preview shows up to 40 sessions or routines. Files are read in your browser. During generation, AI receives only the selected summary, including exercises, sets, reps, time, and weight when available. To add completed sessions to History, use the CSV options under **Profile → Import from another app**. To continue a program without AI, select **Import custom JSON** in the same section.

**External plan** accepts OpenGym plan JSON (`opengym_plan: 1`). You can also prepare a CSV using the supported column names `treino,exercicio,series,repeticoes,segundos,carga_kg`, or JSON containing `routines` with an `exercises` list for each routine. Only `exercicio` and `series` are required in that CSV format. In JSON, each exercise requires `name` and `sets`; `reps`, `seconds`, and `loadKg` are optional. A single-routine file can look like this:

```json
{"routines":[{"name":"Full body","exercises":[{"name":"Squat","sets":3,"reps":"8–12"}]}]}
```

Register your inventory under **Profile → My equipment** or through the link in the Assistant. Enter the type, quantity, and weight per item when applicable. Register four 5 kg plates and two 10 kg plates on separate rows. The inventory supports treadmills, stationary bikes, ellipticals, and rowing machines. AI uses your equipment and quantities to select home exercise variations. A barbell bench press requires a straight bar, a bench, and a rack. The home catalog includes dumbbell, EZ bar, pull-up bar, and plate variations, with floor or standing options when no bench is available. Registered benches, resistance bands and kettlebells also open the matching library exercises, but only when every support the exercise implies (an incline bench for incline presses, a bench for seated or lying work) is registered. Names such as “Par de halteres”, “2 halteres de 8kg” or “Elásticos de resistência” are recognized; a pair counts as two dumbbells. Items the Assistant does not recognize are flagged in the equipment list. Past the beginner level, loaded variants replace unloaded regressions such as wall push-ups or air squats. Standard, hammer, and reverse curls, for example, are recognized as distinct exercises. Available dumbbell quantities are also respected. Adjustable dumbbell handles can include a description in parentheses and must be registered alongside your plates; push-up handles are also recognized. The equipment list shows the type used by the Assistant. Preparatory drills do not fill the plan's working-exercise quota.

The **Weight loss** goal shows your latest recorded body weight and the target weight from Profile. When both are filled in, the provider receives them during generation. Sessions combine strength training with moderate cardio within the total duration. Cardio choices account for available equipment and include walking without a machine. [Physical activity and weight (CDC)](https://www.cdc.gov/healthy-weight-growth/physical-activity/).

For gym workouts, the preview offers alternatives using another form of resistance when the library contains a variation from the same movement family, such as a dumbbell, machine, or cable fly. Alternatives are saved in the routine's notes. During weekly reviews, Forja sends aggregates and replacement candidates. Changes require confirmation and can be undone while the applied version is still current.

Sign-in is stored in a dedicated Codex profile on the host. The server uses the provider and model selected in the UI. Advanced installations can still specify absolute paths through `FORJA_CODEX_BINARY` and `FORJA_CODEX_HOME`. Run `pnpm self-host:codex-probe` to test the dedicated profile with fictional data.

Forja uses an isolated Codex profile on every system. On Linux, it uses Bubblewrap and system certificates. On Windows and macOS, it runs the native binary with CLI restrictions. On Windows, Forja locates the executable associated with the npm installation and also accepts the path to `codex.exe` through `FORJA_CODEX_BINARY`. Device-code sign-in is available when enabled for the account. For a proxy using a custom CA, the CLI accepts `CODEX_CA_CERTIFICATE` pointing to the PEM certificate configured on the host. [Codex authentication documentation](https://learn.chatgpt.com/docs/auth#custom-ca-bundles).

<a name="usar-uma-api-de-ia-compativel"></a>

### Use a compatible AI API

Set `FORJA_COMPAT_URL` to the base URL ending in `/v1` or its equivalent, and `FORJA_COMPAT_MODEL` to the model ID. If the API requires a key, set `FORJA_COMPAT_API_KEY` in the server environment. On macOS and Linux, use `export NAME=value`. In PowerShell, use `$env:NAME = "value"`. Start Forja, open **AI connections → OpenAI-compatible API**, and select **Use in Assistant**.

Example URLs include `https://api.openai.com/v1`, `https://generativelanguage.googleapis.com/v1beta/openai/` for Gemini, and `http://127.0.0.1:1234/v1` for LM Studio. The API must accept Chat Completions and return JSON text. The destination is shown before generation. [Gemini compatibility](https://ai.google.dev/gemini-api/docs/openai) · [LM Studio compatibility](https://lmstudio.ai/docs/developer/openai-compat).

<a name="importar-e-distribuir-um-plano-na-semana"></a>

### Import and schedule a weekly plan

In **Build a workout with AI → Create with AI**, attaching a file is optional. To start from scratch, select **Create workout** for your chosen days and set each session's type. To use a previous plan, attach its JSON and select reference routines. Assign a file routine and workout type, such as upper, lower, push, pull, legs, or cardio, to each training day. Review the week before saving. **By split** builds a schedule from your chosen pattern. With **Upper / Lower + Cardio**, five days from Monday through Friday produce Upper A, Lower A, Cardio, Upper B, and Lower B. Forja compares sessions with the same role and varies compatible exercise selections. If your inventory limits substitutions, the preview explains the limitation and the app varies the prescription within your goal. Dedicated cardio days are assembled locally.

To continue your existing program, open **Profile → Import from another app → Import custom JSON**. The dialog explains accepted fields, displays an example, and lets you download it. [Download an example JSON file](assets/examples/plano-personalizado.json).

The same flow is available under **Assistant → Import unchanged**. Load a Forja, OpenGym, or portable JSON file in the format above. Review exercises in the preview, select your days, and adjust each day's routine. Suggestions follow file order and are saved only after **Import and schedule**. Import runs locally and preserves prescriptions in supported fields. Unscheduled routines also appear in **Workouts**. Each day supports one routine; replacing an occupied day requires confirmation. History and the active workout are preserved. Unknown fields are not imported; use `note` for additional guidance. Weight (`loadKg`), rest (`restSec`), time (`seconds`/`secondsMax`), distance (`targetDistanceM`), and speed (`targetSpeedKmh`) retain their units. This flow works without configuring AI or a server.

Repeated-session comparisons apply to every available split.

| Split | Example schedule |
| --- | --- |
| Upper / Lower | Upper A, Lower A, Upper B, Lower B |
| Upper / Lower + Cardio | Upper A, Lower A, Cardio, Upper B, Lower B |
| Full body | Full body A, Full body B, Full body C |
| Push / Pull / Legs | Push A, Pull A, Legs A, Push B, Pull B, Legs B |

A [desktop app with an integrated PWA server and a phone QR code](.specs/features/desktop-pwa/spec.md) is planned.

<a name="seus-dados"></a>

## Your data

Local records are stored in your browser's IndexedDB. Under **Profile → Your data**, export a password-protected backup to keep a copy or transfer your workouts. Save the password separately. Plain JSON remains available for compatibility. Local schedule versions stay on the device. During restoration, review the preview and choose whether to merge records or replace local data.

You can also import **FitNotes**, **Strong**, and **Hevy** CSV files, import body weight from **Apple Health** XML, or share just your weekly plan as JSON or PDF.

<a name="desenvolvimento-e-créditos"></a>

## Development and credits

The TypeScript domain lives in `packages/core`. The React/Vite PWA lives in `apps/web`. The optional Node.js 24 and SQLite server lives in `apps/server`. Run `pnpm test`, `pnpm typecheck`, and `pnpm build` before submitting a change.

For the production offline regression, install a test browser once with `pnpm exec playwright install chromium`, then run `pnpm test:offline`. The test uses temporary data, two isolated browser contexts, and a real server. It covers server shutdown, offline reopening and workout completion, storage failure/retry, reconnect without duplicate sessions, and update protection across tabs. Use `PLAYWRIGHT_EXECUTABLE_PATH` for an existing Chromium browser and `FORJA_QA_ARTIFACTS` to save screenshots. Physical Android/iOS and desktop acceptance checks are still required.

Forja is inspired by [openGym](https://github.com/DuarteSantos8/openGym). Anatomy comes from [MuscleMap](https://github.com/melihcolpan/MuscleMap) under MIT. Exercise demonstrations use wger and Wikimedia Commons images with [per-file attribution and licensing](apps/web/public/exercise-media/CREDITS.md). The [integrations documentation](.specs/codebase/INTEGRATIONS.md) records sources and the project's license status.
