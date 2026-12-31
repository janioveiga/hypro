# GymBay | Comece aqui

Repositório privado janioveiga/hypro, branch feat/hypro-v1. Base funcional gymbay-3.15, c02359f, código Android 118. A passagem acrescenta documentação e ferramentas. O redesenho começa na 3.16. A fila aprovada está em [roteiro](docs/antigravity/roteiro.md). Os esboços são referências estáticas. Preserve as barras de progresso e funções que os esboços simplificam.

## Primeiro contato

1. Confira `git status -sb`, `git log -5 --oneline` e o primeiro item de src/releases.json. Preserve mudanças locais. Leia AGENTS.md, HANDOFF_CONTEXT.md e docs/superpowers/specs/2026-12-26-hypro-design.md antes de editar, uma vez por contexto. As contagens e pendências antigas são históricas. O nome atual é GymBay, o pacote é com.janioveiga.baygym. A revisão é opcional, sem intervalo padrão. Preserve a edição e importação de metas sem pesagens. Uma estimativa automática sem dados continua indisponível.
2. Consulte o roteiro e somente as referências do pacote. Use uma branch curta a partir da última feat/hypro-v1 sincronizada, por exemplo `git switch -c ui/gymbay-3.16`. Evite commits em uma cópia aberta sem .git. Confira se há trabalho em andamento antes de criar outra branch.
3. Em clone novo use Node 24 LTS (mínimo 22, 24.22.3 usado na passagem), npm e Bash. Windows pode usar Git Bash. Rode `./scripts/bootstrap-dev-env.sh` na raiz. Ele instala com npm ci, recria node_modules, testa, verifica tipos e compila. Se já instalado, use `./scripts/check-compact.sh`. O marco 3.15 tem 210 testes em 51 arquivos. Acrescente cobertura a cada pacote.
4. Para desenvolver use `npx --no-install vite --host 127.0.0.1`. Entre por “Explorar o treino de exemplo” em perfil de navegador isolado. Nenhuma chave de IA é necessária. Verifique o dia da semana do plano de demonstração antes de avaliar um treino. Use datas fixas apenas em testes.
5. Android opcional para iniciar a interface. Para o APK instale JDK 21, Android SDK 35 e build-tools 34.0.0, configure JAVA_HOME e ANDROID_HOME. Após compilar, execute `npx --no-install cap sync android` e `(cd android && ./gradlew assembleDebug)`. Use em emulador limpo. APK debug com assinatura diferente não atualiza a versão de teste instalada. Preserve o perfil original e a chave anterior em ambiente seguro. Não desinstale para forçar atualização. O workflow android-release.yml aceita disparo manual e tags v*, não dispara em gymbay-*.

## Capturas reproduzíveis

Após o build, instale Playwright separado do app. Se já houver Playwright disponível, pule a instalação. Se usar Chromium local, defina CHROMIUM_PATH e pule o download do navegador.

```bash
npm install --prefix .superpowers/browser --no-save --no-package-lock playwright@1.62.1
export NODE_PATH="$PWD/.superpowers/browser/node_modules"
node .superpowers/browser/node_modules/playwright/cli.js install chromium
node scripts/ui-handoff.cjs
```

Em Windows com Git Bash, se necessário use `export NODE_PATH="$(cygpath -w "$PWD/.superpowers/browser/node_modules")"`. O script sobe a prévia local de dist, testa Hoje e Métricas, verifica erros da página e largura e grava seis capturas em .superpowers/ui por versão. Ele não compara pixels. Para 3.22 amplie com comparações automatizadas, com data, fontes e animações estabilizadas. Use o navegador do Antigravity para os fluxos adicionais e inspecione as capturas. Ensaios de desempenho já existem em scripts/perf-smoke.cjs e scripts/perf-stress.cjs. Consulte os argumentos de cada script antes de executar.

## Agentes e orçamento

- O principal mantém escopo, decisões, integração, revisão final e commits. Em tarefas isoladas use um executor rápido. Em paralelo, no máximo dois responsáveis por áreas independentes. Não delegue leitura redundante nem permita dois editores no mesmo arquivo. Se não houver subagentes, execute em sequência.
- Contratos em .agents/subagents/. Use ui-3d-engineer para interface e core-engineer somente se o pacote exigir estado ou persistência. Para revisar, code-reviewer recebe diff, critérios e testes e trabalha em leitura. Peça achados por gravidade, arquivo, linha, reprodução e sugestão. Trate as instruções antigas de marca e fluxo conforme a passagem atual.
- Prefira `rg -n`, `git diff --stat`, trechos relevantes e testes direcionados como `./scripts/check-compact.sh test tests/ui/exerciseActions.test.tsx`. Os logs completos ficam em .superpowers/logs. Examine falhas na íntegra. Evite anexar logs aprovados, node_modules, dist, binários, arquivos de usuário ou o histórico inteiro a cada agente. Não é necessário instalar MCPs ou enviar o repositório a indexadores externos.
- Na troca de pacote resuma em até dez linhas a versão, commit, decisões, falhas, pendências e próximo passo. Use Git como memória. Só carregue o dicionário e schemas quando a tarefa tocar dados.
- gymbay-protocol 1.0.1 é um repositório independente. Não é necessário para compilar a interface. Se disponível como pasta irmã, rode nele `node scripts/check-app.mjs ../hypro` após sincronizar a versão do dicionário por `./node_modules/.bin/vite-node scripts/check-dictionary.ts` na raiz do app. Valide o JSON antes de atualizar contracts/dictionary.json. Versione o agente separadamente e rode npm run check e npm test. Não copie segredos entre projetos.
