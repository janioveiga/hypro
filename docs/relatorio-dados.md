# GymBay 2.1 — dados coletados e privacidade

## Alcance da auditoria

Examinei o esquema SQLite em `src/core/storage/sqliteAdapter.ts`, o adaptador web, os tipos, os validadores e os caminhos de leitura e gravação. Analisei em modo somente leitura uma exportação do IndexedDB do perfil fictício após recarregar a aplicação. O aplicativo mantém um banco local por perfil. Não há uma conexão central que permita consultar, deste ambiente, o SQLite do tablet. Os totais abaixo são **da simulação**, sem inferência sobre usuários reais.

O [inventário por campo](inventario-campos.md) detalha tipos, obrigatoriedade do contrato, preenchimento, origem funcional, finalidade, classificação e referências ao código. O [relatório de estimativas](relatorio-estimativas.md) descreve entradas, resultados derivados e locais de exibição. Todas as contagens usam os dados do aplicativo, sem expor conteúdo individual.

## Estrutura e reconciliação

A web usa o repositório `hypro_state` no IndexedDB, com um objeto `snapshot_v1`. No Android cada tabela contém `payload_json TEXT NOT NULL`, a representação serializada do registro, e as colunas auxiliares abaixo. Todas são obrigatórias no SQLite. A primeira coluna auxiliar é a chave primária textual. As demais são TEXT, exceto os inteiros indicados. Os volumes de colunas físicas do tablet são **indisponíveis**. A última coluna conta os objetos lógicos correspondentes no teste.

| Tabela SQLite | Chave e colunas auxiliares | Origem e uso | Registros |
|---|---|---|---:|
| user_profile | id | Perfil, anamnese e metas. Identifica o cadastro local | 1 |
| plan_versions | id, version inteiro, is_active inteiro com padrão 0 | Plano, importação e revisões. Ordena versões e aponta a vigente | 1 |
| disabled_exercises | exercicio_id | Autoavaliação. Exclui um exercício da prescrição | 0 |
| clinical_flags | exercicio_id | Registro de dor e alertas clínicos por exercício | 0 |
| workout_sessions | id, date, started_at | Hoje e Treinos. Agrupa sessões por dia e início | 1 |
| exercise_executions | id, session_id, ordem_executada inteiro | Execução. Associa e ordena exercícios da sessão | 1 |
| set_logs | id, exercise_execution_id, set_index inteiro | Séries e descanso. Associa e ordena tentativas do exercício | 2 |
| cardio_logs | id, date, started_at | Cardio. Localiza sessões e permite somar tempos | 1 |
| meal_logs | id, date, logged_at | Alimentação. Ordena lançamentos e calcula consumo | 0 |
| meal_favorites | id | Alimentação. Reutiliza refeições | 0 |
| pending_ai_queue | id, created_at | Análises pendentes. Ordena tentativas, inclusive texto ou foto | 0 |
| hydration_logs | id, date, logged_at | Água. Soma os lançamentos do dia | 1 |
| sleep_logs | date | Sono. Mantém um registro por dia | 1 |
| daily_checkins | date | Autoavaliação. Mantém um registro por dia | 1 |
| gamification_state | id | Progresso automático do perfil | 1 |
| gamification_events | id, created_at | Pontuação automática ordenada por instante | 7 |
| avatar_insights | id, created_at | Orientações locais ou geradas pelo assistente | 0 |
| active_timers | id fixo do cronômetro | No backup se chama active_timer. Retoma série, descanso ou cardio | 0 |

No conjunto de 18 registros, 11 coleções têm dados. Um plano está ativo. Nenhuma chave primária se repete. Todas as sessões apontam para versões existentes, todos os exercícios executados apontam para sessões e todas as séries apontam para exercícios. Não houve campo obrigatório ausente ou nulo indevido nos objetos analisados. A obrigatoriedade estrutural admite nulo quando o tipo o declara. Por exemplo, peso em jejum e cintura podem ficar sem medida. Uma lista de sinais clínicos vazia é um resultado válido. Um cronômetro já encerrado deixa de ser um registro ativo. As sete coleções vazias não permitem concluir se o preenchimento real é correto em todos os fluxos.

O gerador expande o conteúdo de `plan_json` e listas com elementos tipados. Mapas com chaves variáveis são contados como objetos, sem imprimir identificadores arbitrários. Em `estado_controle.exercicios_bloqueados[]`, os campos `data_bloqueio` e `origem` não tiveram leitura direta localizada por nome fora dos tipos. Podem circular no plano serializado. A análise estática não comprova desuso e pode confundir homônimos. Os volumes não avaliam a veracidade das respostas nem equivalem à validação completa de tipos e intervalos.

## Persistência adicional

O arquivo de backup contém uma versão de formato em `backup_version`, um instante ISO em `exported_at` e um objeto `data`, todos gerados pelo exportador e presentes uma vez na amostra. O conteúdo de `data` corresponde às coleções acima. As configurações abaixo ficam fora do backup e não têm contagens disponíveis na exportação.

| Armazenamento | Campos, origem e finalidade | Classificação |
|---|---|---|
| Registro local de contas | active, texto ou nulo, e accounts, lista de id e name textuais. A seleção do perfil define o banco aberto | Pessoal |
| Aparência e avatar | color e mode, textos de Configurações, e identificador textual do avatar. Preferências opcionais por perfil | Pessoal associado à conta |
| Chave Gemini | Credencial textual opcional de Configurações. Cofre nativo no Android, preferências em outras plataformas nativas e localStorage ou memória na web | Segredo. Fora do backup |
| Cardio legado | refId, modalidade, intensidade e impacto textuais, duracaoMetaMin numérico, isAlternativo e prolonging booleanos. Apenas para recuperar um cronômetro da versão anterior com o mesmo identificador | Potencialmente sensível |

## Inconsistências tratadas

- A versão anterior podia recuperar a modalidade e a intensidade de outro perfil após a troca de conta. O cronômetro agora leva o objeto opcional `cardio_meta` no próprio banco e no backup. A leitura do formato antigo exige correspondência do identificador. Uma sessão antiga cujos metadados já tenham sido sobrescritos não pode ser reconstruída com certeza.
- A importação inicial sem idade deixou de inventar 28 anos. A idade desconhecida usa zero internamente e fica em branco para edição. Sem sexo utilizável para a fórmula, a estimativa fica indisponível. As idades de cadastros antigos foram preservadas porque não há como distinguir uma idade real de um valor padrão salvo.
- O salvamento de descanso e a edição de autoavaliação preservam os demais campos. A atualização da autoavaliação evita premiar novamente o mesmo lançamento. Erros de gravação web passam ao chamador. Não se deve considerar uma alteração persistida se o navegador rejeitar a gravação.
- As faixas de descanso são extensões opcionais no JSON. Quando ausentes, o aplicativo mantém o alvo antigo. Não houve alteração destrutiva de tabelas nem conversão em massa dos perfis.

## Privacidade e LGPD

Nome, identificadores, datas e preferências vinculadas ao cadastro são dados pessoais. Registros de medidas, treino, alimentação, sono, suplementação, sintomas, restrições e inferências sobre saúde devem receber proteção de dados sensíveis. Fotos e texto livre podem incluir informações de terceiros. Identificadores locais não tornam a base anônima.

- **Consentimento e base legal.** Não localizei registro verificável de consentimento específico com versão, finalidade, data e revogação. A ativação de um serviço externo não comprova por si só uma base legal para dados de saúde. A operação precisa documentar sua base legal e informar destinatários e finalidades.
- **Proteção.** Há separação lógica por perfil. O seletor local não exige senha. A conexão SQLite usa o modo sem criptografia adicional do aplicativo. O backup é JSON legível e o filtro de segredos não inspeciona o conteúdo de texto livre e imagens. A chave Android é isolada do banco, diferentemente do armazenamento web local. Proteja o aparelho e as cópias exportadas.
- **Retenção e exclusão.** Não identifiquei expiração automática geral nem exclusão integral verificável de conta e cópias externas. É possível remover a chave, excluir refeições e encerrar cronômetros. Sair da conta mantém o histórico. A remoção de dados do aparelho não elimina arquivos exportados nem dados enviados a serviços externos. Não houve exclusão de produção no teste.

## Repetição em ambiente autorizado

Após instalar as dependências do projeto, use `node scripts/relatorio-dados.mjs CAMINHO_DO_BACKUP.json SAIDA.md` em ambiente local. Use um arquivo de saída novo e separado. O script lê a exportação sem gravar no banco nem enviar conteúdo à rede. Mantenha backups reais fora do Git. As contagens podem identificar pequenos grupos e merecem controle de acesso.
