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

A última base disponível é a 2.63. O ciclo começa na 2.85, sem publicar versões de preenchimento. O foco é escolher o que acompanhar em Hoje e Métricas, guardar as preferências por perfil e validar a restauração. Ocultar um indicador não apaga registros nem muda o protocolo, o foco da semana ou a disponibilidade das telas de registro.

## Melhorias futuras

- **Demonstrações 3D** · Adiar o pacote de exemplos ampliados e novas visualizações. Manter os modelos atuais, o mapa anatômico e o treino de exemplo. Quando retomado, o pacote deve manter os dados fictícios isolados dos perfis reais.
- Séries individuais e tipos de série continuam no roteiro, sem prazo neste ciclo. Manter prescrições antigas e separar finalidade, técnica e esforço sem duplicar volume ou alterar recordes.

A inclusão de novas modalidades de cardio saiu do roteiro. Continuam disponíveis as modalidades atuais, o registro manual, o cronômetro e o histórico.

## Critérios de entrega por alteração

- Incrementar a versão com `scripts/bump-version.mjs` e registrar um commit e uma tag independentes.
- Validar persistência, importação dos formatos anteriores, unidades e referências no dicionário com `scripts/check-dictionary.ts`.
- Executar os testes automatizados e o build offline. Conferir a interface em celular, tablet e desktop. Para o cadastro, executar `node scripts/intake-smoke.cjs PORTA` contra o build servido localmente.
- Preservar o instalador anterior. Verificar a assinatura e conferir se os arquivos web empacotados correspondem aos gerados.
