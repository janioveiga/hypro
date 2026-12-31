# GymBay 3.16 a 3.22 | Plano de execução

Ponto de partida em [ANTIGRAVITY.md](../../ANTIGRAVITY.md). Todos os itens abaixo estão planejados. Verifique o código, as versões e os testes antes de repetir um item. Implemente em ordem, revise e corrija as regressões antes de prosseguir. Preserve recursos atuais, dados, acessibilidade, identidade visual, histórico de planos, funcionamento offline e os modos de movimento. Não expanda cardio, catálogo ou demonstrações 3D neste ciclo.

## Referências da 3.15

Na pasta [referencias](referencias/), compare hoje.png e proposta360.png, atual390.png e proposta390.png, desktop.png e proposta1366.png. Os demais arquivos registram problemas do app original. As telas usam dados fictícios. Não transforme as imagens em fundos do app. Reutilize controles reais, textos legíveis, progressos e estados de descanso, treino ativo e conclusão.

## 3.16 — Corrigir primeiro

Reproduza com registro.png e serie.png. Comece por src/components/tabs/ActiveExerciseRunner.tsx, WorkoutTab.tsx, src/components/DayCards.tsx e src/styles/premium.css.

- E1. Ajustes de 2,5 kg em uma linha, usando vírgula, sinais, nomes acessíveis e toque de 48 px. Preservar decimais de previsão e edição.
- E2. Em 360 × 800 o primeiro Iniciar começa em y=897. Tornar a ação acessível sem rolagem em dia de treino. Reaproveitar o comando existente e preparar o destaque de B2. Nenhum disparo duplo.
- E3. Eliminar o buraco da grade de três hábitos, inclusive quando itens forem desativados.
- E4. Distribuir as três amplitudes sem uma terceira opção órfã. Adaptar ao texto ampliado.
- E5. Substituir a aparência nativa do controle de fadiga por estado visual coerente. Manter semântica, foco, teclado, rótulo e alvo completo.
- E6. Usar a cor principal para série selecionada e reservar vermelho de alerta para riscos. Usar também sinal de seleção independente da cor.
- E7. Limitar o espaço ocioso no foco semanal em desktop, sem alterar a média nem os dias de 80%.

## 3.17 — Sistema visual

A1 reduzir sombras repetidas e cartões aninhados. A2 criar cinco níveis tipográficos, texto e campos a partir de 16 px e apoio a partir de 12 px. A3 consolidar espaços de 8, 16, 24 e 32 px. A4 reservar destaques vivos para estados e ações. A5 reduzir fundos dos ícones do cabeçalho mantendo toque, foco e contraste. A6 padronizar selecionado, disponível, concluído e indisponível com pistas além da cor. Testar todos os acentos, claro, escuro e sistema. Manter a identidade e os indicadores clínicos.

## 3.18 — Hoje

B1 trazer o treino ao topo. B2 Iniciar treino abre o primeiro exercício pendente, Continuar treino retoma a sessão existente inclusive timer e seleção. Tratar treino trocado, descanso, plano sem exercícios, conclusão e retomada após recarga. B3 agrupar água, proteína, sono e saldo em painel compacto com atalhos. B4 conservar progresso discreto. B5 respeitar monitoramento e calorias opcionais, de zero a quatro itens. B6 usar duas colunas quando o conteúdo couber em tablet horizontal e desktop. Conferir foco, ordem de leitura e ações individuais.

## 3.19 — Séries

C1 cabeçalho compacto com exercício e série. C2 retirar repetições de aquecimento e descanso mantendo dados essenciais. C3 enfatizar carga e repetições. C4 ação Salvar série acessível na base, sem cobrir campo, teclado, timer ou navegação. C5 agrupar detalhes opcionais preservando o acesso direto a alertas de dor. C6 avaliação estruturada em um toque, inclusive limpar, mantendo texto livre independente. C7 integrar previsão, justificativa e aplicação opcional à carga sem alterar metas. C8 concentração reversível enquanto executa, com saída clara e acesso a encerrar exercício. Testar descanso iniciado imediatamente, série extra, reordenação, substituição, retomada e salvamento único.

## 3.20 — Métricas e relatórios

D1 grade compacta de duas colunas quando couber. D2 agrupar desempenho, recuperação, alimentação e composição corporal. D3 substituir a sequência de vazios por orientação inicial sem confundir zero com dado ausente. D4 minigráficos apenas com histórico suficiente, alternativa textual e unidades. D5 detalhe por toque com período e origem. D6 reutilizar DailyReports em Métricas e manter Protocolo. Validar filtros, prévia, cancelamento e arquivo idêntico ao confirmado, sem dados extras. Ver MetricsTab.tsx e DailyReports.tsx.

## 3.21 — Navegação

E8 identificação temporária por pressão longa, foco e ponteiro nos ícones da barra, sem rótulos permanentes nem ativação indevida. E9 Histórico vazio com acesso útil a Hoje ou Biblioteca. E10 separar claramente exportação para agente, relatório e backup restaurável. E11 agrupar Configurações em seções preservando rolagem e opções. E12 uniformizar seletores, modais e menus inferiores, testar retorno do foco, Escape e botão voltar do Android. Ver App.tsx, HistoryTab.tsx, ProtocolTab.tsx e settings/SettingsDrawer.tsx.

## 3.22 — Desempenho e regressão

T1 consolidar CSS duplicado por componente. T2 revisar cada !important e remover só os comprovadamente redundantes. T3 medir renderizações antes de restringir assinaturas globais com seletores. T4 unificar grades e pontos de quebra validados. T5 automatizar regressão visual com capturas determinísticas, tolerância documentada e revisão de diferenças. Não atualizar referências automaticamente após falha. Compare listas longas, latência de toques, arraste, troca de abas, memória e tamanho do build em condições iguais. Reporte medições em vez de estimativas de economia.

## Critérios para cada entrega

1. Reproduzir antes. Adicionar teste de regressão e testar o fluxo afetado. Usar perfis sintéticos e preservar SQLite e IndexedDB, backup antigo, campos nulos, IDs, histórico e edição manual. Nunca usar dados reais para demonstrações.
2. Validar as telas afetadas em 320, 360, 390, 430 e 768 px, desktop e rotações, fonte ampliada, teclado e áreas seguras. Testar claro/escuro, Leve/Médio/Máximo e movimento reduzido. Conferir que a página não transborda. Comparar antes e depois. Informar o que ficou sem teste físico.
3. Revisão independente do diff e das evidências. Corrigir e repetir verificações. Não suprimir testes, alertas clínicos ou efeitos para obter aprovação.
4. Antes da verificação final, uma vez por pacote, execute por exemplo `node scripts/bump-version.mjs --version=3.16 "Resumo real do pacote"`. Conferir src/releases.json e android/app/build.gradle. Não repetir em retomada nem reutilizar números já publicados. Se a versão já avançou, reconciliar a fila com o histórico.
5. Rodar `./scripts/check-compact.sh`, `node scripts/ui-handoff.cjs` com Playwright configurado e `git diff --check`. Registrar resultados e limitações. Só publicar versão aprovada pelos testes. Fazer commits pequenos, integrar em feat/hypro-v1 e criar a tag gymbay-X.Y no commit validado. Publicar branch e tag sem force push e confirmar SHA remoto. Guardar instalável por versão quando houver ambiente de assinatura. Rollback por git revert em nova versão crescente, preservando dados e tags.
6. Atualizar o andamento indicando IDs concluídos, testes, capturas, riscos e próximo pacote. Manter o escopo aprovado e consultar o usuário se surgir mudança de produto adicional.
