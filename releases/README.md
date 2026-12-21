# Distribuição do Forja para Windows

O atualizador do aplicativo instalado usa apenas as publicações de `rfsants001/forja`. Um push na main sozinho não dispara uma atualização. O canal estável acompanha a última versão estável do GitHub. A opção beta também consulta as 30 publicações mais recentes e aceita `x.y.z-beta.n` se for mais nova. Cada versão precisa de um número inédito.

## Publicar pelo terminal

Prepare o ambiente de compilação descrito no README e autentique o GitHub CLI com acesso ao repositório. Rode o processo em um checkout confiável, revisado e limpo. A publicação usa a chave privada de distribuição local, fora das pastas do projeto e dos servidores do GitHub.

1. Atualize a versão em `package.json`, as notas em `releases/vX.Y.Z.md`, o guia e o botão do README. Faça o commit na main.
2. Para execução em uma etapa, envie o commit para a main remota e rode `pnpm release:windows`. O comando verifica tipos, executa os testes, compila, assina os metadados e valida os arquivos. Cria um rascunho no GitHub, confere os três arquivos enviados antes de publicá-lo e confirma a tag no commit. Betas são marcadas como pré-lançamento.
3. Para testar o executável antes de publicar, rode `pnpm release:windows --prepare`. Com o Forja fechado, use `pnpm test:windows-update` no Windows, no mesmo checkout com dependências instaladas para Windows. O teste aceita como argumento o caminho de outro instalador. A instalação é temporária e usa um perfil descartável e uma origem de teste. O executável de destino fica intacto.
4. Envie o commit e rode `pnpm release:windows --publish` para publicar exatamente os arquivos preparados. Alterações de conteúdo, versão, notas, commit ou digest impedem a publicação. Em caso de upload interrompido, confira o rascunho e os arquivos faltantes antes de tentar de novo.

## Chave e integridade

A chave privada Ed25519 em PEM fica em `~/.config/forja-release/windows-ed25519.pem` ou no caminho indicado por `FORJA_SIGNING_KEY`. No Linux, restrinja o acesso ao proprietário. Mantenha uma cópia de recuperação criptografada e offline. A chave privada nunca integra o código, instalador ou publicação. A chave pública fica em `apps/desktop/update-feed.mjs`.

O arquivo `forja-update.json` contém a assinatura e os bytes exatos dos metadados assinados, ambos em base64. O cliente valida projeto, plataforma, versão, assinatura, tamanho e SHA-256. O destino de rede e o nome do executável são definidos no aplicativo. O auxiliar de instalação mantém o arquivo verificado aberto contra alterações durante a execução. A pasta de dados do usuário fica fora da troca. Se a extração ou troca falhar, o programa original é mantido ou restaurado. O auxiliar preserva arquivos desconhecidos da instalação antiga.

Uma distribuição independente precisa definir seu próprio repositório e chave pública antes da primeira compilação. Para rotacionar a chave, distribua uma versão de transição assinada pela chave anterior e planeje a migração de quem pular essa versão. Se a chave privada for perdida ou comprometida, suspenda a distribuição e faça a migração manual para um instalador confiável.
