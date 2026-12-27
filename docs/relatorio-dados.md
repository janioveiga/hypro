# Inventário de dados e privacidade

Este relatório descreve o código local; não é uma conclusão jurídica nem comprova comportamento de produção. O backup sintético solicitado não estava disponível no momento da análise. Para produzir contagens sem expor registros individuais, execute `node scripts/relatorio-dados.mjs /caminho/backup.json /caminho/agregado.md`. O script opera offline, não altera o backup e escreve apenas nomes de campos, tipos e contagens. Confira o resultado antes de compartilhá-lo: nomes de campos desconhecidos também são exibidos.

## Escopo e origem

O snapshot de `src/core/storage/types.ts` abrange perfil, versões de plano, exercícios desativados, alertas clínicos, sessões de treino, exercícios executados, séries, cardio, refeições, favoritos, fila de IA, hidratação, sono, autoavaliações, estado e eventos de gamificação, informações do avatar e cronômetro ativo. O SQLite guarda cada entidade principalmente como JSON, além de colunas de identificação e índices; as interfaces em `src/core/types/logs.ts` definem os campos do aplicativo. O gerador lista os campos declarados, inclusive os que estiverem vazios, sua obrigatoriedade no tipo e a contagem preenchida. Objetos e listas internos são percorridos conforme as interfaces declaradas; para cada campo interno o denominador é a quantidade de objetos pai presentes. O script interpreta `plan_json` como `PlanoAtivo`, sem imprimir valores. Origem e finalidade são inferências das referências estáticas por identificador, não uma prova de fluxo ou uso; referências homônimas podem ser de outro campo.

| Coleção | Origem e finalidade |
| --- | --- |
| user_profile | Cadastro e preferências de planejamento; perfil físico, disponibilidade, equipamentos, restrições e configuração dos modelos. IDs e datas são gerados. |
| plan_versions | Plano manual ou assistido, revisões e relatório; versão, datas, estado ativo e JSON para reconstruir o plano. |
| disabled_exercises, clinical_flags | Preferências de exercícios e alertas derivados de registros de dor; sustentam prescrições e avisos. |
| workout_sessions, exercise_executions, set_logs | Treino, séries e cronômetros; planejamento, progresso, carga, repetições, esforço, dor e descanso. IDs e timestamps são gerados. |
| cardio_logs | Registro de modalidade, intensidade, relação ao treino e duração; acompanhamento. |
| meal_logs, meal_favorites | Refeições e alimentos, incluindo macros, origem e eventual confiança de IA; acompanhamento e reutilização. |
| pending_ai_queue | Solicitações de análise de refeição pendentes ou falhas, podendo conter texto e imagem em base64; processamento posterior. |
| hydration_logs, sleep_logs, daily_checkins | Água, sono, fadiga, exceções, creatina, peso e cintura; acompanhamento e adaptação. |
| gamification_state, gamification_events, avatar_insights | XP, conquistas, sequência e mensagens locais ou geradas; feedback do aplicativo. |
| active_timer | Estado gerado de cronômetro ativo para retomada; identificador, tempos e pausa. |

O backup contém `backup_version`, `exported_at` e `data`. O exportador remove recursivamente chaves cujos nomes correspondem a API key ou segredo, mas isso não garante que dados sensíveis não apareçam em texto livre ou imagens. A chave Gemini é tratada separadamente por `secureKeyStore.ts` e não integra o snapshot. O cadastro local de contas em `localAccounts.ts` também está fora do snapshot.

## Dados pessoais, saúde e controles

Nome e dados associados a um perfil são dados pessoais; medidas corporais, restrições, dor, sono, alimentação e registros de treino podem revelar saúde e merecem tratamento como dados pessoais sensíveis. Texto livre e imagens podem conter informações adicionais de terceiros. A presença de IDs gerados não torna os dados anônimos.

O código de backup remove nomes de chaves sensíveis, mas não demonstra criptografia do arquivo exportado. Uma cópia local pode ser lida por quem tiver acesso a ela; o transporte ao serviço de IA deve ser examinado separadamente. Não identifiquei neste inventário uma implementação comprovada de prazo automático de retenção, registro verificável de consentimento específico ou exclusão de cópias exportadas. Excluir dados locais não comprova exclusão de backups ou dados eventualmente enviados a terceiros. A definição de base legal, consentimento quando aplicável, retenção, direitos do titular e procedimento de exclusão exige revisão do responsável e da operação real.

## Limites e inconsistências

Obrigatoriedade TypeScript não implica obrigatoriedade da interface, integridade SQLite nem preenchimento real. Campos anuláveis podem estar ausentes em dados antigos; objetos vazios contam como preenchidos. A fila pode conter imagem ou texto pessoal; relatório agregado não examina o conteúdo. O snapshot contém dados operacionais e derivados que podem existir sem interação direta, inclusive estado padrão de gamificação. A análise não comprova que cada campo seja usado em produção nem estabelece quantidade de registros sem um backup. Campos adicionais não declarados não são listados para evitar divulgar chaves de texto livre. A ausência de validação de tipos e relacionamentos neste relatório não é prova de integridade. Divergências concretas entre banco e aplicativo dependem de comparar o agregado com uma amostra ou banco autorizado.
