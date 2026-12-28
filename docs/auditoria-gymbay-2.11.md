# GymBay 2.11 • Auditoria de armazenamento e restauração

## Como proteger seu histórico

Em **Configurações → Cópia de segurança** ou **Protocolo → Cópia pessoal**, escolha **Exportar todos os dados** antes de trocar de aparelho. Guarde o JSON em local privado. Ele pode conter informações de saúde, restrições e imagens pendentes. O arquivo é legível por quem tiver acesso a ele. Faça uma cópia por perfil.

Ao abrir **Importar cópia**, confira o arquivo e as quantidades. **Mesclar registros** mantém os registros locais ausentes do arquivo. A importação atualiza registros de mesmo identificador, sono e autoavaliação da mesma data, bloqueios e alertas do mesmo exercício e preferências presentes na cópia. Campos nulos de medidas no perfil, sono, cardio e autoavaliação preservam o valor local. Se duas cópias tiverem versões de plano diferentes, a mais alta continua ativa. Cronômetros distintos em andamento bloqueiam a mesclagem para proteger o atual.

Só a cópia completa oferece **Substituir histórico…**. Após **Confirmar substituição completa**, os dados ausentes do arquivo podem ser apagados no perfil atual. Cópias pessoais antigas do esquema 1.0.0 continuam aceitas. A ação de enviar um resumo para o agente permanece separada.

## O que foi conferido

Usei registros fictícios, com pelo menos um registro em cada uma das 18 coleções. Comparei todo o conteúdo da origem com a propriedade `data` do JSON completo e com a restauração em outro banco. Reabri o repositório IndexedDB de teste e fechei e reabri o arquivo SQLite. Comparei os dados e uma nova exportação. A tabela indica o resultado por coleção, para as amostras testadas. Não consultei registros particulares nem alterei dados de produção.

| Dados e coleção | Salvo | Reaberto | JSON completo | Restaurado |
|---|---|---|---|---|
| Perfil e anamnese · `user_profile` · nome, idade, sexo, altura, peso inicial, gordura, experiência, objetivos, preferências, restrições, disponibilidade, creatina, modo de uso e modelos | Sim | Sim | Sim | Sim |
| Protocolo · `plan_versions` · versões ativa e anteriores, metas, treinos, cardio, descansos, revisões e relatórios | Sim | Sim | Sim | Sim |
| Exercícios desativados · `disabled_exercises` · motivo e data | Sim | Sim | Sim | Sim |
| Alertas por exercício · `clinical_flags` · situação, nota e atualização | Sim | Sim | Sim | Sim |
| Treinos · `workout_sessions` · data, plano, sessão, início, fim, duração e situação | Sim | Sim | Sim | Sim |
| Execuções · `exercise_executions` · ordem, troca, prescrição, conclusão direta e encerramento antecipado ou normal | Sim | Sim | Sim | Sim |
| Séries · `set_logs` · carga, repetições, repetições em reserva, amplitude, fadiga, dor, sinais de alerta, duração e descanso | Sim | Sim | Sim | Sim |
| Cardio · `cardio_logs` · manual ou cronometrado, tipo, distância, duração, intensidade, impacto, relação com o treino e prorrogações | Sim | Sim | Sim | Sim |
| Refeições · `meal_logs` · itens, porções, proteína, carboidratos, gordura, fibra, calorias, origem e confiança da estimativa | Sim | Sim | Sim | Sim |
| Favoritos · `meal_favorites` · refeições, itens e nutrientes | Sim | Sim | Sim | Sim |
| Pendências do assistente · `pending_ai_queue` · texto, imagem pendente, tipo, data, estado e erro | Sim | Sim | Sim | Sim |
| Água · `hydration_logs` · volume, horário e forma de registro | Sim | Sim | Sim | Sim |
| Sono · `sleep_logs` · duração, qualidade e observação | Sim | Sim | Sim | Sim |
| Autoavaliação · `daily_checkins` · cansaço, exceções, notas, creatina, peso em jejum e cintura | Sim | Sim | Sim | Sim |
| Progresso · `gamification_state` · pontos, nível, sequências, conquistas e última atividade | Sim | Sim | Sim | Sim |
| Pontuação · `gamification_events` · atividade, data, pontos e bônus | Sim | Sim | Sim | Sim |
| Mensagens do avatar · `avatar_insights` · texto, origem, humor e data | Sim | Sim | Sim | Sim |
| Cronômetro ativo · `active_timer` · atividade, referência, início, pausas, duração prevista e metadados disponíveis | Sim | Sim | Sim | Sim |

## Preferências, estimativas e limites

- **Preferências por perfil.** O armazenamento local e a seção `settings` da cópia completa incluem avatar, tema, cor, animação, formato do provedor, sessão escolhida e proposta de plano pendente. O teste limpou essas preferências antes de importar e comparou os valores restaurados. O nome da conta local também acompanha a cópia quando há uma conta ativa. A sessão escolhida só se aplica ao dia e à versão correspondentes. Uma proposta depende do plano de origem.
- **Calorias.** Os valores das refeições ficam salvos. O aplicativo estima o gasto com base no peso disponível, na duração e no tipo de atividade. O JSON inclui `estimated_daily_kcal`. Ao restaurar, o aplicativo recalcula o histórico a partir dos registros para incorporar o que já existia no aparelho. O saldo subtrai do consumo apenas o gasto com treino e cardio. Não inclui o metabolismo de repouso. Quando o peso é necessário e está ausente, o saldo fica indisponível. No exemplo de teste, 430 menos 164 resultou em 266 calorias.
- **Outras métricas.** Foco semanal, médias, totais, evolução, indicadores de metas e últimas cargas são recalculados a partir dos dados salvos. A energia diária é um resumo derivado, sem uma segunda tabela para edição.
- **Segurança e privacidade.** Chaves de API e endereço da conexão ficam no aparelho. No Android, a chave usa o Keystore. Na web, é necessário proteger o perfil do navegador. Ao trocar de dispositivo, configure novamente a conexão. A cópia não inclui outras contas, identificadores internos de login, telas abertas, formulários ainda não salvos nem fotos já processadas e descartadas. As refeições salvas continuam no histórico.
- **Cópia simples.** Contém o protocolo ativo com seu resumo de perfil e bloqueios, mais os registros do dia local da exportação e dos 19 dias anteriores. O plano pode conter histórico próprio. Inclui séries vinculadas à data da sessão, mesmo se ela cruzar a meia-noite. Pontos são recalculados para o período. Ficam fora o cadastro separado, as outras versões do plano, preferências, fotos pendentes e registros diários mais antigos. Em um aparelho vazio, o aplicativo usa o resumo do protocolo para iniciar o perfil. Para uma transferência integral, escolha a cópia completa.

## Evidências e reprodução

- `tests/storage/storageAndBackup.test.ts` e `tests/storage/sqliteHarness.ts` verificam o ciclo completo, com IndexedDB simulado e SQLite em arquivo por meio do adaptador do aplicativo e uma ponte de teste.
- `tests/storage/backupScopes.test.ts` verifica a virada do ano, as duas datas de corte, datas futuras, vínculos de séries, importações repetidas, medidas complementares, sequências antigas, falhas de gravação e cronômetros conflitantes.
- Os testes de interface incluem `finishExercise.test.tsx`, `manualCardio.test.tsx` e `energy.test.tsx`. A suíte executada com `npm test -- --testTimeout=45000` passou em 121 de 121 testes. A compilação web e a verificação da assinatura e dos arquivos do APK Android 2.11, código 14, passaram.
- Em Chromium com dimensões de celular, tablet e computador foram exercitados o arraste, a navegação, a importação, as métricas, o encerramento e a tela de cardio. Não houve teste físico em tablet Android. O teste por coleção não garante todas as combinações de aparelhos, falhas de energia ou arquivos modificados à mão.

## Versões e arquivos principais

| Versão | Alteração | Arquivos de referência |
|---|---|---|
| 2.4 | Arraste de Configurações e histórico de versões | settingsScroll.ts, SettingsDrawer.tsx, layout.css, bump-version.mjs, releases.json |
| 2.5 | Carregamento 3D sob demanda e redução de leituras e quadros redundantes | visibleFrames.ts, Exercise3DViewerScene.tsx, Baymax3DCompanionScene.tsx, App.tsx, useBayGymStore.ts, webStorageAdapter.ts |
| 2.6 | Encerramento individual e retomada durante uma sessão | ActiveExerciseRunner.tsx, WorkoutTab.tsx, HistoryTab.tsx, logs.ts |
| 2.7 | Cardio manual e distância | CardioTab.tsx, CardioDistance.tsx, HistoryTab.tsx, backupRecords.ts |
| 2.8 | Saldo diário e histórico | Energy.tsx, Energy.css, energy.ts, MetricsTab.tsx |
| 2.9 | Sombras nos temas claro e escuro | elevation.css, main.tsx |
| 2.10 | Dados portáteis e testes nos dois bancos | profileSettings.ts, backupService.ts, sqliteAdapter.ts, storageAndBackup.test.ts |
| 2.11 | Cópias simples e completas e importação segura | BackupPanel.tsx, backupScopes.ts, backupService.ts, ProtocolTab.tsx, SettingsDrawer.tsx, Welcome.tsx, backupScopes.test.ts |
