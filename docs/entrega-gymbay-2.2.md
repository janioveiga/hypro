# GymBay 2.2 — navegação e leitura no tablet

Versão de teste do Android, código 5. Preserva o pacote, a assinatura e o formato do banco da 2.1. A nova opção de movimento se junta às preferências locais de cada perfil. As configurações de aparência antigas são mantidas e recebem o modo Máximo por padrão. A opção continua fora da exportação de dados de saúde.

## Mudanças visíveis

- **Hoje** coloca o foco semanal ao lado das metas atuais em telas largas. No celular, as metas ficam em uma linha própria. Toque em um dia para conferir os itens do protocolo e toque novamente para recolher. Depois do treino aparecem a duração realizada e o acesso às séries.
- **Métricas** mantém o período ao girar. Cada gráfico exibe seu resultado. Toque numa barra para consultar o dia, use as setas para navegar ou abra Valores por dia para a lista completa. O tracejado indica ausência de registro. Os cartões passam a usar a largura disponível depois da navegação.
- **Água** separa os controles de registro, o gráfico da semana e os lançamentos de hoje. **Cardio** deixa o cronômetro em primeiro plano durante a atividade. As opções para iniciar outra sessão reaparecem ao encerrar.
- **Aparência** oferece cinco cores, superfícies brancas no modo claro e fundo preto no escuro. Texto de apoio mais encorpado, menos contornos finos e cores próprias para avisos e estados clínicos.

## Níveis de movimento

| Escolha | Comportamento |
|---|---|
| Mínimo | Sem animações de interface. Os cronômetros continuam medindo tempo. O demonstrador de exercícios inicia pausado e pode ser reproduzido por escolha do usuário. |
| Máximo | Padrão intermediário. Transições de referência de 350 milissegundos, movimentação das listas e comemoração curta. |
| Ultra | Transições de referência de 430 milissegundos, entrada sequencial dos cartões, barras em sequência e comemoração ampliada. |

Quando o sistema solicita movimento reduzido, o nível efetivo é Mínimo até essa preferência mudar. A escolha do perfil é preservada. O aplicativo reutiliza Framer Motion e inclui [AutoAnimate 0.9.0](https://www.npmjs.com/package/@formkit/auto-animate/v/0.9.0) para listas e [Anime.js 4.2.2](https://www.npmjs.com/package/animejs/v/4.2.2) para sequências. As dependências são empacotadas com o aplicativo e funcionam sem buscar scripts externos.

## Diagnóstico e reprodução

Em 844 × 390, a primeira área de gráfico começava em 347 pixels e a barra inferior em 319. Os gráficos ficavam abaixo da área inicial visível. O manifesto web também restringia a orientação ao retrato. A correção libera a orientação, move a navegação para a lateral quando a altura é pequena e a largura comporta a barra, e mantém o menu Rotina fora do recorte da barra. Métricas é carregada com o aplicativo e a troca de página não aguarda a saída animada da página anterior.

Não foi possível reproduzir o desaparecimento integral da aba no aparelho específico. A verificação usou o Chromium com entrada por toque simulada, um perfil descartável e a cópia fictícia descrita no [teste de ponta a ponta](entrega-gymbay-2.1.md). O banco do tablet não foi consultado nem alterado. As fórmulas e a estrutura dos registros de saúde permanecem como nos [cálculos](relatorio-estimativas.md) e na [auditoria](relatorio-dados.md) da 2.1.

## Arquivos desta versão

- `android/app/build.gradle`
- `capacitor.config.ts`
- `index.html`
- `package-lock.json`
- `package.json`
- `public/manifest.webmanifest`
- `src/App.tsx`
- `src/components/ActivityFeedback.tsx`
- `src/components/Appearance.tsx`
- `src/components/Choice.tsx`
- `src/components/DayCards.tsx`
- `src/components/WeeklyFocus.tsx`
- `src/components/WorkoutMedal.tsx`
- `src/components/avatar/Baymax3DCompanion.tsx`
- `src/components/interactions.ts`
- `src/components/movement.ts`
- `src/components/review/SeasonRecapModal.tsx`
- `src/components/settings/SettingsDrawer.tsx`
- `src/components/tabs/CardioTab.tsx`
- `src/components/tabs/HydrationTab.tsx`
- `src/components/tabs/MacrosTab.tsx`
- `src/components/tabs/MetricsTab.css`
- `src/components/tabs/MetricsTab.tsx`
- `src/components/tabs/WorkoutTab.tsx`
- `src/components/viewer3d/Exercise3DViewer.tsx`
- `src/main.tsx`
- `src/styles/gymbay.css`
- `src/styles/layout.css`
- `src/styles/theme.css`
- `tests/ui/appearance.test.tsx`
- `tests/ui/metricsTab.test.tsx`

## Resultado dos testes

| Verificação | Resultado |
|---|---|
| Suíte Vitest | 93 testes aprovados em 24 arquivos. O simulador de DOM ainda registra uma chamada a window.scrollTo sem implementação. |
| Compilação | TypeScript, Vite, pacote offline e Android concluídos. Assinatura conferida com a primeira distribuição. Os arquivos da aplicação embutidos no Android correspondem à compilação web. |
| Orientação | Em 844 × 390, a primeira área de gráfico passou de 347 para 219 pixels a partir do topo. A barra lateral deixou de cobrir o gráfico. |
| Navegação e dimensões | Chromium em 320 × 568, 390 × 844, 667 × 375, 844 × 390, 960 × 420, 800 × 1.280, 1.024 × 600, 1.280 × 720 e 1.280 × 800. Acesso a Rotina, Água e Métricas sem excesso de largura na página. Botão de Métricas acessível ao toque e início do gráfico dentro da janela. |
| Rotação e detalhes | O filtro de 28 dias persistiu na rotação. A seleção de uma barra mostrou o detalhe diário e um novo toque o recolheu. A troca rápida entre Hoje, Métricas e Treinos voltou a exibir os gráficos. |
| Movimento | Máximo por padrão. Ultra e Mínimo preservados após reabrir. A preferência de movimento reduzido do sistema desativou as animações e sua remoção restaurou o Ultra. Em Mínimo, zero animações ativas na consulta aos gráficos nas nove dimensões. |
| Persistência e acesso sem rede | Restauração no navegador de um backup de teste da 2.1. Após desativar a rede e recarregar, o app abriu as telas, conservou o histórico e aceitou registro de água. Também foi possível iniciar e descartar um cronômetro de cardio de teste. |

Para atualizar no dispositivo, exporte antes uma cópia de segurança em Configurações. Instale o APK sobre a versão anterior, sem desinstalar. Não foi testada uma atualização em aparelho físico.
