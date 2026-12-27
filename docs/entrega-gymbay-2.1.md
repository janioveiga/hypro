# GymBay 2.1 — entrega e verificação

A versão Android de teste tem código 4, o mesmo pacote e a mesma assinatura da primeira distribuição. O nome técnico de pacote e as chaves antigas permanecem para reconhecer a instalação anterior. Antes de atualizar, exporte um backup completo em Configurações e guarde-o em local privado. Instale sobre a versão existente. Não desinstale para resolver um aviso de assinatura.

## Decisões confirmadas

| Ponto | Decisão aplicada |
|---|---|
| Nome | GymBay |
| G6 | Centralização de títulos e subtítulos isolados |
| T1 | Objetivo, meta e prazo com opções. A data é calculada a partir do prazo |
| T8 | Cardio e treino usam o mesmo cronômetro circular |
| T12 | Apenas treino, cardio, água, sono e creatina previstos para o dia, com pesos iguais. Desde segunda-feira até hoje inclusive, excluindo dias sem metas. Marca diária a partir de 80% |

## Implementação por item

| Itens | Entrega e locais em que se repete |
|---|---|
| G1, G2 | Transições de navegação e conteúdo, aberturas de seções, menus, seletores e caixas. Duração de referência de 360 milissegundos e preferência por movimento reduzido. Componentes Expand e Choice, interações e estilos compartilhados |
| G3, G4 | Seletor personalizado com teclado e animação. Cabeçalho expansível sem triângulo. Reutilizado em Perfil, anamnese, Plano, execução, histórico, cardio, alimentação e configurações. Busca no código de tela sem elemento select nativo nem os dois glifos antigos |
| G5, G6, G7 | Largura disponível, grupos com rolagem local, títulos isolados centralizados, cartões e etiquetas arredondados. Aplicado também a métricas, séries e mapa anatômico |
| G8, G9 | Indicadores animados em navegação e grupos de opções, ícones do aplicativo e escalas numéricas. As cores de alerta e sucesso conservam significado |
| G10, G11 | Estados selecionados, controles, contraste e feedback reutilizados também em alimentação, hidratação, sono, revisão de plano e avisos. Ajuste da aparência na primeira exibição após recarregar |
| N1 | Treinos reúne sessões e cardios por data, exercícios e séries, edição, descanso registrado, totais, médias e calorias estimadas. Distingue dados parciais e conclusão direta. Edições do histórico também abrangem água, refeições, sono e autoavaliação |
| N2 | Faixa por exercício em segundos com mínimo de 30 e máximo igual ou superior ao mínimo. Mantém um alvo central compatível com versões anteriores |
| N3 | Rotina fica no centro da barra de sete destinos, com acesso destacado e transição |
| N4 | Cinco cores e modos claro, escuro e sistema em Configurações. Preferência por perfil e cores compartilhadas com gráficos e cronômetros |
| T1, T2 | Anamnese com metas e prazos, opções comuns de rotina e campos complementares. Controle de creatina acessível e transição para montar o plano |
| T3, T4 | Divisão semanal, seleção de exercício, faixa de descanso e explicação das estimativas em seções expansíveis |
| T5, T6 | Feedback da água e dos registros, linha de séries com rolagem e anel de tempo com atividade, tempo e previsão quando aplicável |
| T7, T8 | Etiquetas anatômicas e cartões arredondados. Cardio com anel, respiro e opções sem faixas decorativas. A seleção de relação com o treino tinha estilo de botão no código. A seleção atual continua identificável. Sem a captura anotada original não é possível atribuir cada faixa à seleção de texto |
| T9, T10 | Ação de confirmação sem moldura quadrada. Ícones numéricos e rótulos de cansaço e sono |
| T11 | Configurações com componentes da interface principal, preferências de aparência, saída da conta, chave, modelos, opções e backup |
| T12 | Painel Hoje com gráfico de pizza, dias clicáveis e itens da rotina. O personagem saiu da página inicial. As demais telas preservam o contexto visual do assistente |
| R4, R5 | [Auditoria](relatorio-dados.md), [inventário por campo](inventario-campos.md) e [fórmulas e estimativas](relatorio-estimativas.md) |

## Teste de ponta a ponta

Executei o fluxo no Chromium local com perfis descartáveis em 390 × 844 e 1.280 × 940. A data simulada foi segunda-feira, 28/12/2026. O relógio do navegador avançou durante as séries e o cardio. Os tempos abaixo são dados simulados. O teste usou o modo sem assistente. Os serviços externos de inteligência artificial não foram acionados.

| Passo | Saída esperada | Saída obtida | Status |
|---|---|---|---|
| Criar perfil e anamnese | Feminino, 25 anos, 165 cm, 60 kg, atividade moderada | Cadastro persistido e fator 1,55 selecionado no editor | Passou |
| Escolher prazo | 12 semanas desde 28/12/2026 | Data calculada de 22/03/2027 | Passou |
| Estimar energia | 1.345 e 2.085 kcal | 1.345 em repouso e 2.085 para manutenção | Passou |
| Estimar macronutrientes e fibra | 96, 58, 295 e 29 g | Proteína 96 g, gordura 58 g, carboidrato 295 g e fibra 29 g | Passou |
| Aplicar meta de água | 1.800 ml | 1.800 ml | Passou |
| Montar plano | Treino com duas séries e cardio previsto | Supino inclinado com halteres, duas séries e meta de 30 minutos de cardio | Passou |
| Validar faixa de descanso | Rejeitar mínimo acima do máximo | 60 a 120 segundos gera alvo 90. Mínimo 121 com máximo 120 foi rejeitado | Passou no motor |
| Conferir aquecimento | 60% de 20 kg | 12 kg na prescrição de teste | Passou no motor |
| Executar e salvar treino | Duas séries de 20 kg com descanso | 10 repetições em cada série, 100 segundos de descanso em cada, 200 segundos no total e aviso de conclusão | Passou |
| Retomar cardio após recarregar | Preservar modalidade, intensidade e alvo | Bicicleta ergométrica, moderada, 30 minutos | Passou |
| Concluir cardio | 1.800 segundos a MET 5 e cerca de 150 kcal | 1.800 segundos e 150 kcal estimadas | Passou |
| Registrar rotina | Água, cansaço, sono e creatina | 1.800 ml, cansaço 3 de 5, 8 horas e creatina confirmada | Passou |
| Abrir Treinos novamente | Totais e médias iguais em uma sessão de cada tipo | Treino 4 minutos, cardio 30 minutos, descanso 3,3 minutos. Gasto estimado de 14 + 150 = 164 kcal | Passou |
| Reabrir e consultar Métricas | Manter histórico após recarregar | 30 minutos de cardio e duas séries verificadas. O backup pós-recarga manteve os registros | Passou |
| Restaurar variações do backup no navegador | 3 de 5 não marca, 4 de 5 e 5 de 5 marcam | 60% sem marca, 80% e 100% com marca. Gráfico acompanha cada variação em semana de um dia transcorrido | Passou |
| Semana com mais de um dia | Média das frações de dias com metas | Teste do motor excluiu dias sem metas, respondeu à mudança da hidratação e recompôs a média | Passou |
| Aparência | Alternar 5 cores nos 2 modos e reter escolha | Dez combinações acionadas. Roxo e escuro persistiram na recarga | Passou |
| Largura | Sem transbordamento geral em 320, 390, 800 e 1.280 pixels | Hoje, Treinos, Métricas, Perfil, Cardio e Protocolo dentro da largura da janela | Passou |
| Regressão | Suíte completa, compilação web e Android | 92 de 92 testes em 23 arquivos. Compilação web e Android, verificação da assinatura e conferência dos arquivos web dentro do pacote | Passou |

O tempo de treino vem da diferença entre os instantes de início e fim arredondada ao minuto. O descanso vem das séries. Os valores não precisam coincidir. A estimativa de calorias usa o tempo de sessão salvo. A água inicial de 2.000 ml, a idade presumida na importação, a duplicação de pontuação, a persistência da aparência e a retomada do cardio foram tratadas na implementação. Os relatórios explicam o comportamento em planos antigos e os limites dos dados.

## Limites da verificação

- Testes responsivos em navegador, sem aparelho físico e sem instalação sobre o banco do tablet. O Android foi compilado e sua assinatura foi verificada. Os testes de restauração, perfis e edição não detectaram perda na amostra. O banco de produção não foi acessado nem modificado.
- A suíte em ambiente de DOM simulado registrou um aviso de ausência de window.scrollTo. O fluxo no Chromium foi verificado à parte. A troca das dez combinações de cor não constitui uma medição exaustiva de contraste em todas as telas. Não foi cronometrada individualmente cada transição.
- O código mantém os contratos anteriores e acrescenta propriedades opcionais no JSON. A contagem de preenchimento é reproduzível pelo gerador do relatório. O histórico de mudanças está na branch feat/hypro-v1. A publicação remota retornou HTTP 403.

## Arquivos alterados desde a versão 2.0

- `android/app/build.gradle`
- `android/app/src/main/res/values/strings.xml`
- `docs/inventario-campos.md`
- `docs/relatorio-dados.md`
- `docs/relatorio-estimativas.md`
- `index.html`
- `public/manifest.webmanifest`
- `scripts/relatorio-dados.mjs`
- `src/App.tsx`
- `src/components/ActivityFeedback.tsx`
- `src/components/Appearance.tsx`
- `src/components/Choice.tsx`
- `src/components/Expand.tsx`
- `src/components/WeeklyFocus.tsx`
- `src/components/avatar/BayGymAvatars.tsx`
- `src/components/avatar/Baymax3DCompanion.tsx`
- `src/components/interactions.ts`
- `src/components/onboarding/OnboardingFlow.tsx`
- `src/components/onboarding/Welcome.tsx`
- `src/components/planner/PlanEditor.tsx`
- `src/components/review/SeasonRecapModal.tsx`
- `src/components/settings/SettingsDrawer.tsx`
- `src/components/tabs/ActiveExerciseRunner.tsx`
- `src/components/tabs/ActivityTimerRing.tsx`
- `src/components/tabs/CardioTab.tsx`
- `src/components/tabs/HistoryTab.css`
- `src/components/tabs/HistoryTab.tsx`
- `src/components/tabs/HydrationTab.tsx`
- `src/components/tabs/MacrosTab.tsx`
- `src/components/tabs/MetricsTab.tsx`
- `src/components/tabs/SelfAssessmentTab.tsx`
- `src/components/tabs/SleepTab.tsx`
- `src/components/tabs/WorkoutTab.tsx`
- `src/components/viewer3d/AnatomicalMuscleMap.tsx`
- `src/core/ai/avatarAssistantService.ts`
- `src/core/engine/focus.ts`
- `src/core/engine/history.ts`
- `src/core/engine/manualPlan.ts`
- `src/core/storage/backupRecords.ts`
- `src/core/storage/saveJsonFile.ts`
- `src/core/storage/webStorageAdapter.ts`
- `src/core/types/logs.ts`
- `src/core/types/protocol.ts`
- `src/main.tsx`
- `src/state/useBayGymStore.ts`
- `src/styles/contrast.css`
- `src/styles/gymbay.css`
- `tests/engine/focus.test.ts`
- `tests/engine/history.test.ts`
- `tests/engine/manualPlan.test.ts`
- `tests/storage/storageAndBackup.test.ts`
- `tests/ui/activeExerciseTimer.test.tsx`
- `tests/ui/historyTab.test.tsx`
- `tests/ui/manualReview.test.tsx`
- `tests/ui/planModes.test.tsx`
- `tests/ui/workoutFlow.test.tsx`
- `docs/entrega-gymbay-2.1.md`
