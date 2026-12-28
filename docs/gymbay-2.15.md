# GymBay 2.15 · Interface e saldo diário

A versão de teste para Android usa o código 18. A tela Hoje aprovada orienta os espaçamentos, a tipografia e as ações nas outras telas. O histórico de versões fica em Configurações, em **O que mudou**.

## Mudanças por versão

| Versão | Mudança |
|---|---|
| 2.12 | Gasto basal no saldo diário de Hoje, Métricas e nas duas cópias de dados. |
| 2.13 | Opção por perfil para ocultar o contador nas duas telas, com os registros preservados. |
| 2.14 | Prévia de Hoje com foco semanal, acompanhamento diário e saldo expansível. |
| 2.15 | Padrão visual aplicado ao restante do aplicativo, com organização em colunas, botões de treino destacados e gráficos de 7 e 28 dias navegáveis por toque e teclado. |

## Como interpretar o saldo

**Saldo estimado = refeições registradas − gasto basal de 24 horas − treino − cardio.** O basal entra uma vez por dia, sem multiplicador de atividade. O cálculo inclui as 24 horas mesmo de manhã. Outros movimentos do cotidiano ficam fora da conta. O saldo por si só não permite concluir se houve déficit ou superávit real.

O cálculo de Mifflin–St Jeor usa 10 × peso em quilogramas + 6,25 × altura em centímetros − 5 × idade em anos, somando 5 para masculino ou subtraindo 161 para feminino. O contador arredonda o resultado à quilocaloria inteira mais próxima. Usa a última pesagem conhecida até a data ou o peso de referência do perfil. Sem dados suficientes para estimar o basal, inclusive idade abaixo de 18 ou sexo não informado, o saldo é parcial. Sem refeições registradas não há saldo calculado.

| Caso fictício | Consumo | Basal | Atividades | Saldo |
|---|---:|---:|---:|---:|
| Perfil feminino, 25 anos, 165 cm e 60 kg, com 30 minutos de cardio | 430 | 1.345 | 150 | −1.065 |
| Dia usado nas capturas de Hoje | 1.660 | 1.345 | 164 | +151 |

Use **Configurações → Aparência → Contador de calorias** para ocultar ou reexibir os painéis. A opção vem ativada. Ela muda a exibição, preserva refeições, treinos e cardio e faz parte das configurações da cópia completa. Os valores estimados podem ser recalculados quando os dados do perfil mudam.

## Matriz de telas

Testes em Chromium com dados fictícios, em pixels CSS. Cada linha foi verificada nas duas orientações com fonte em 100% e 125%.

| Em pé | Deitado | Pontos de atenção |
|---|---|---|
| 320 × 640 | 640 × 320 | Quebra de linha, largura dos campos, navegação e gráficos. |
| 360 × 800 | 800 × 360 | Hoje de referência, campos de série e saldo diário. |
| 390 × 844 | 844 × 390 | Configurações, cardio manual, escalas e dados de perfil. |
| 430 × 932 | 932 × 430 | Histórico de treinos, registros de rotina e área de toque. |
| 768 × 1024 | 1024 × 768 | Grade em colunas, rotação e visibilidade de Métricas. |
| 900 × 1440 | 1440 × 900 | Largura de leitura, colunas, controles e datas nos gráficos. |

Foram avaliados 18 estados em cada dimensão com o tema claro em Ultra e o escuro em Mínimo. Incluem o início, Hoje, exercício, registro da série, Configurações, Treinos, Cardio, lançamento manual, Métricas de 7 e 28 dias, Protocolo, Perfil, Objetivos, Rotina da anamnese, Água, Sono, alimentação e autoavaliação. Também foram testadas Hoje, Configurações, Métricas, Cardio e Água em claro e escuro no Máximo, escuro no Ultra e claro no Mínimo, com fonte a 100%.

A verificação automática procura rolagem horizontal da página, elementos além da tela, botões menores que 48 × 48 px, campos abaixo de 16 px e textos secundários abaixo de 12 px. Listas de séries e gráficos mantêm rolagem interna quando necessário.

## Resultados e limites

- Foram aprovados 124 testes em 31 arquivos. A suíte inclui cálculos, persistência, exportação e importação, plano, treino, cardio, histórico e preferências. O simulador de DOM emitiu avisos sobre a ausência de `window.scrollTo`. O teste em Chromium complementou os testes de interface.
- As 864 medições nos 18 estados passaram. Entre as 240 medições complementares, duas capturaram o indicador de Configurações em movimento. Repeti as 48 medições dessa tela após a transição e todas passaram.
- O teste com o contador desativado recarregou o app, verificou que os painéis sumiram de Hoje e Métricas e reativou o contador. O saldo voltou a 151 calorias sem cadastrar novamente os dados.
- Com o navegador offline, o aplicativo reabriu, respeitou a redução de movimento do sistema e manteve o nível de animação escolhido. A troca de abas em sequência, a rotação com o período de 28 dias selecionado, o cronômetro de cardio e o registro de água também passaram.
- O menu aberto de Rotina ultrapassava o limite direito em 4 px a 640 × 320. A centralização horizontal agora é independente da animação vertical. Nas 12 dimensões, o menu aberto ficou dentro da tela.
- Durante um treino de exemplo, registrei uma série com cronômetro, encerrei o exercício antecipadamente e recarreguei a página. Retomei o exercício, salvei a segunda série sem cronômetro e conferi as duas séries em Treinos.
- Limites da verificação incluem aparelho Android físico, instalação sobre uma conta real, recorte de câmera, teclado nativo, navegação por gestos e escala de fonte do próprio sistema. Os testes usaram emulação em Chromium e aumento de fonte no documento. A medição automática não certifica contraste de todas as combinações de cores ou ausência de sobreposição em todas as transições.
