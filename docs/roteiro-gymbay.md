# GymBay · Desenvolvimento incremental

## Entregas desde a 2.58

| Versão | Mudança | Verificação |
| --- | --- | --- |
| 2.59 | Dicionário de dados exportável, com revisão vinculada à versão do app | Comparar a descrição do esquema vazio e a de uma cópia preenchida |
| 2.60 | Início e retomada do exercício | Tocar duas vezes, alternar sessões e reabrir o app |
| 2.61 | Encerramento, séries e descanso na mesma gravação | Simular falha ao limpar o cronômetro e repetir a operação |
| 2.62 | Proteção do cronômetro em uso | Alternar entre cardio e séries sem perder o tempo registrado |
| 2.63 | Medidas opcionais no cadastro e na anamnese | Reabrir o perfil, importar o plano, alterar a medida do dia e conferir o valor inicial |

## Como funciona o cadastro

Em **Perfil → Medidas corporais (opcional)**, informe apenas as medidas disponíveis. O peso informado no perfil não preenche automaticamente o peso em jejum. Salvar e exportar a anamnese ou concluir o cadastro com o plano grava as medidas e cria a primeira referência da evolução. Apenas avançar uma etapa do formulário mantém os dados em edição.

Na etapa Rotina, abra **Primeiro plano com agente externo → Salvar e exportar anamnese**. O campo `perfil_usuario.medidas_iniciais` identifica o dia local e dez medidas. O arquivo contém dados de saúde. Confira os textos livres antes de compartilhar.

- Sem medidas, a data e os dez valores ficam nulos no JSON de planejamento. Nenhum registro diário é criado.
- Cada campo conserva nome, tipo previsto, unidade aplicável e referência no dicionário. As medidas incluem o lado do corpo quando aplicável.
- O valor inicial fica no perfil. A evolução usa os registros datados em **Métricas → Medidas corporais**. Alterar uma medida diária não muda a referência do cadastro.
- A cópia completa preserva ambos. A cópia de 20 dias continua restrita ao protocolo e aos registros recentes. Para restaurar todo o perfil, use a completa.

## Ciclo 2.85 a 3.0

A última base disponível foi a 2.63. O ciclo começa na 2.85, sem publicar versões de preenchimento. O foco é escolher o que acompanhar em Hoje e Métricas, guardar as preferências por perfil e validar a restauração. Ocultar um indicador não apaga registros nem muda o protocolo, o foco da semana ou a disponibilidade das telas de registro.

O ciclo inclui também o planejamento por série e os tipos de série. O modo padrão permanece disponível para prescrições antigas.

## Melhorias futuras

- **Demonstrações 3D** · Adiar o pacote de exemplos ampliados e novas visualizações. Manter os modelos atuais, o mapa anatômico e o treino de exemplo. Quando retomado, o pacote deve manter os dados fictícios isolados dos perfis reais.


### Cardio

A inclusão de novas modalidades de cardio saiu do roteiro. Continuam disponíveis as modalidades atuais, o registro manual, o cronômetro e o histórico.

## Critérios de entrega por alteração

- Incrementar a versão com `scripts/bump-version.mjs` e registrar um commit e uma tag independentes.
- Validar persistência, importação dos formatos anteriores, unidades e referências no dicionário com `scripts/check-dictionary.ts`.
- Executar os testes automatizados e o build offline. Conferir a interface em celular, tablet e desktop. Para o cadastro, executar `node scripts/intake-smoke.cjs PORTA` contra o build servido localmente.
- Preservar o instalador anterior. Verificar a assinatura e conferir se os arquivos web empacotados correspondem aos gerados.

## GymBay 3.0 · Uso e compatibilidade

### Montar o treino

Em **Perfil → Editar metas e treinos**, abra o dia e escolha o exercício. No primeiro cadastro, avance até **Montar meu treino**. O editor continua aceitando os mesmos parâmetros para todas as séries. **Personalizar séries** gera uma linha por série válida. Os valores de partida vêm da prescrição geral. Confira cada linha antes de salvar.

- **Aquecimentos** permite acrescentar e remover etapas. A sugestão usa a porcentagem escolhida sobre a carga inicial de trabalho. O aquecimento fica fora do volume de séries válidas.
- **Válida** usa a meta individual. A carga é opcional. Deixar a carga vazia permite usar a sugestão do aplicativo.
- **Drop set** corresponde a uma série com redução de carga. Anote a carga inicial e o total de repetições em um único registro. Não há um histórico separado de cada redução.
- **Até a falha** indica uma meta de zero repetições em reserva. A série prescrita não comprova que a falha ocorreu. Registre o esforço real.
- **Voltar às séries iguais** exige confirmação antes de remover a personalização do rascunho. O histórico de versões permanece disponível.

As metas individuais ficam em `series_personalizadas` no exercício do plano. O conjunto é opcional no esquema 1.1.0. O plano tradicional continua válido. As séries válidas determinam o volume base e os ajustes semanais continuam valendo. Em semanas com menos séries, o treino usa as primeiras da lista. As adicionais usam a prescrição geral. Uma troca de exercício não herda a carga individual da prescrição original.

O registro de execução guarda a meta em `meta_individual` e os valores reais nos campos usuais. Em **Treinos**, abra o exercício para comparar meta e execução. Drop sets e séries até a falha contam uma vez no volume verificado, quando executados. Não entram como séries convencionais nos recordes de carga, na estimativa de repetição máxima ou na progressão dupla automática.

### Escolher o que acompanhar

**Configurações → Monitoramento** controla quatro cartões de Hoje e seis indicadores de Métricas. **Métricas → Escolher indicadores** edita apenas os gráficos. O botão de restaurar o padrão age sobre as opções exibidas ali. O contador de calorias continua em Aparência. O painel de medidas e os caminhos de registro permanecem acessíveis.

A cópia completa inclui as preferências em `settings.monitoring`. Mesclar uma cópia parcial mantém as opções ausentes. A cópia simples exclui configurações pessoais. O dicionário descreve os campos sem incluir os valores do usuário.

### Testes reproduzíveis

Execute `npm test`, `npm run typecheck` e `npm run build`. Com o diretório dist servido localmente, execute `node scripts/series-plan-smoke.cjs PORTA`, `node scripts/exercise-actions-smoke.cjs PORTA` e `node scripts/backup-smoke.cjs PORTA`. Use `node_modules/.bin/vite-node scripts/check-dictionary.ts` para validar o dicionário.
