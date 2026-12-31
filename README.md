# GymBay — Protocolo Científico de Hipertrofia em Malha Fechada

> Desenvolvimento da interface a partir da 3.15 — [ambiente e passagem para o Antigravity](ANTIGRAVITY.md) · [roteiro 3.16 a 3.22](docs/antigravity/roteiro.md)

O GymBay registra os treinos e a rotina no próprio aparelho. O protótipo funciona sem chave de IA. O Baymax mostra dicas fixas, sem analisar seus registros ou chamar um serviço externo. A revisão periódica pode ser feita por arquivo ou solicitada ao provedor escolhido com uma chave configurada.

## Comece sem chave

Use Node.js 22 ou superior. Na pasta do projeto, execute `npm ci` e `npm run dev`. Abra o endereço local exibido e escolha **Explorar o treino de exemplo** para testar com dados fictícios. Para começar, preencha a anamnese ou importe um plano.

- **Sem assistente** permite estimar metas para adultos com a equação de Mifflin–St Jeor e o nível de atividade, ajustar os valores e montar treinos com exercícios, séries e repetições. As estimativas são pontos de partida.
- **Com assistente** permite solicitar uma proposta ao provedor escolhido e personalizá-la. Não há análise diária automática.
- **Perfil** permite editar a anamnese, metas e treinos ou sair da conta. Os perfis são locais e separados por dispositivo. Qualquer pessoa com acesso ao aplicativo pode abrir um perfil pelo nome.
- **Métricas** permite explorar dias individuais em períodos de 7 ou 28 dias.

## Como conectar uma IA

Em **Configurações → Assistente de IA**, escolha o formato e informe o identificador de um modelo disponível na sua conta. Para fotos, selecione um modelo que aceite imagens em **Modelo para refeições**.

| Formato | Destino | Autenticação |
| --- | --- | --- |
| Google Gemini | Interactions pelo SDK oficial | Chave do Gemini |
| Chat Completions | URL completa do provedor, por exemplo `https://api.openai.com/v1/chat/completions` | Bearer |
| OpenAI Responses | URL completa, por exemplo `https://api.openai.com/v1/responses` | Bearer |
| Anthropic Messages | URL completa, por exemplo `https://api.anthropic.com/v1/messages` | x-api-key |

Uma API alternativa precisa aceitar um desses formatos, acesso direto pelo aplicativo (CORS), HTTPS e respostas completas em JSON. O modelo precisa comportar o catálogo, o histórico e o esquema do Hipertrofia 2027. A URL não aceita credenciais ou parâmetros. Ao mudar de destino, digite a chave correspondente. O perfil mantém uma conexão por vez.

**Testar conexão** envia só um exemplo sintético ao modelo de planejamento e consome cota. Verifica o formato JSON e a versão 1.1.0. A geração real verifica o plano localmente, inclusive catálogo, versão e bloqueios. Se o JSON do plano for incompatível, o aplicativo pode solicitar até duas correções. Use **Salvar conexão** para persistir. O teste de conexão não gera um plano nem avalia a visão por imagem.

Confira as políticas do provedor antes de enviar dados de saúde. A geração envia a anamnese sem o campo de nome, a revisão envia o plano e o resumo do período e a estimativa envia o texto ou a imagem da refeição. A sincronização manual envia pendências ao provedor ativo. O Gemini e Responses recebem `store: false`, assim como o Chat Completions da OpenAI. A retenção efetiva depende do provedor. A chave e a URL ficam fora da exportação. A criação e a revisão por arquivo continuam disponíveis.

## Saldo de calorias na versão 2.15

Em **Hoje**, toque no saldo para ver a estimativa das refeições, do gasto basal de 24 horas e das atividades. **Métricas** mostra o histórico. O saldo subtrai o basal, o treino e o cardio do consumo registrado. Ele compara registros parciais com um dia inteiro de gasto em repouso. Para ocultar os dois painéis sem apagar os lançamentos, desative **Configurações → Aparência → Contador de calorias**. Veja os [cálculos e testes da versão 2.15](docs/gymbay-2.15.md).

## Como revisar seu plano na aba Protocolo

1. **Guarde uma cópia pessoal.** Toque em **Exportar todos os dados**. O arquivo `baygym-backup-AAAA-MM-DD.json` preserva todas as tabelas locais, inclusive versões anteriores, perfil e eventuais fotos pendentes. Guarde-o em um lugar privado. Em Configurações ou Protocolo, use **Importar cópia** e **Mesclar registros** para preservar registros locais ausentes do arquivo. A opção **Exportar últimos 20 dias** inclui o protocolo ativo e o período até hoje. Só a cópia completa pode substituir o histórico e exige confirmação separada. Consulte a [auditoria de armazenamento](docs/auditoria-gymbay-2.11.md).
2. **Prepare a revisão.** Toque em **Exportar para o agente**. O arquivo `baygym-revisao-AAAA-MM-DD.json` contém o plano atual, campos do perfil, o catálogo de exercícios, bloqueios, cálculos locais e registros resumidos do período configurado. O campo `dados_completos` inclui o histórico inteiro do perfil, inclusive planos anteriores. Fotos pendentes ficam de fora. O arquivo ainda contém dados de saúde. Confira o conteúdo antes de compartilhá-lo com o agente que você escolheu.
3. **Peça uma nova versão.** Use a skill `revisao_20_dias` do repositório de protocolo com o resumo exportado. Na aba há uma sugestão de pedido. Salve o plano completo devolvido como `plano_ativo.json`, no esquema 1.1.0, com a versão atual acrescida de uma unidade. O aplicativo também aceita um objeto com o campo `plano_ativo` e, opcionalmente, `relatorio_tecnico_markdown` e `resumo_diferencas_markdown`.
4. **Confira as mudanças.** Toque em **Importar plano atualizado**, escolha o arquivo e compare a proposta. Encerre o treino e os cronômetros antes de confirmar. O aplicativo guarda os planos anteriores e mantém os registros. Se faltarem pesagens suficientes, a meta de calorias precisa permanecer igual.

A exportação e a importação são locais. A chave de IA fica fora dos dois arquivos. Apenas ações opcionais, como estimar uma refeição com o assistente ou gerar um plano por ele, podem consumir sua cota.

---

## Principais Recursos

- **Motor Científico Determinístico (TDD — 100% Local):**
  - Validação rígida de JSON Schema `v1.1.0` (`Ajv`) + retrocompatibilidade de importação `v1.0.0` + somas exatas de séries diretas/sinergistas (`0,5×`) e carga axial.
  - `e1RM_ajustado_RIR`, Progressão Dupla (bloqueada se `amplitude_rom !== "completa"`), Detector de Platô Intra-Séries (subestimação de RIR), resolução semanal dinâmica (`<sessao_id>:<exercicio_id>` e `<exercicio_id>`), `override_temporario` de deload/retomada com auto-reversão, e regressão linear OLS de peso opcional (congelando ajustes calóricos se peso ausente/insuficiente).
  - Gate Clínico de Dor (`0–2` Verde / `3–4` Amarelo / `≥ 5` ou *red flags* Vermelho) exibido como **aviso discreto** na UI, sem travamento forçado — o usuário pode desativar/reativar manualmente qualquer exercício.
- **Nove áreas de acompanhamento**
  1. **Treino:** reordenação, visualização 3D `.glb` objetiva + mapa anatômico fallback, **`Iniciar`** (fluxo guiado com aquecimentos calculados, séries puladas/extras, timer de execução e **timer de descanso imediato** contando o tempo de preenchimento e ultrapassável), **`Concluir Direto`** (XP mínimo + `volume_nao_verificado`), **`Trocar só hoje`** (catálogo fechado ≤ 50 exercícios) e **`Desativar/Reativar`**.
  2. **Cardio:** cards prescritos, timer pausável/prolongável baseado em timestamp, **Cardio Alternativo** e inferência automática de `relacao_treino`.
  3. **Alimentação:** Calorias, Proteína, Carboidratos, Gorduras e **Fibras** em 3 velocidades (**Foto via IA + fila offline**, **Texto Natural**, **Manual / Favoritos / Copiar de Ontem**).
  4. **Hidratação:** tanque animado vs. `hidratacao_meta_ml`, adição por copos ou estimativa do fim do dia e gráfico de 7 dias.
  5. **Sono:** horas estimadas vs. meta + qualidade `1–5` + tendência de 7 dias.
  6. **Autoavaliação & Histórico:** fadiga diária `1–5` com âncoras fixas, `nota_excecao`, check de **Creatina Monohidratada** (único suplemento), peso/cintura **opcionais**, histórico completo destacando **itens não preenchidos (*missing data*)** e evolução de armadura **Operação Big Hero**.
  7. **Métricas** mostra treinos, séries verificadas e não verificadas, cardio, sono e hidratação nos últimos 7 ou 28 dias. No celular, abra Rotina para alimentação, água, sono e autoavaliação.
  8. **Protocolo** permite exportar uma cópia completa, gerar o resumo do período para o agente e aplicar uma atualização manual após conferência.
  9. **Perfil** reúne a anamnese, as metas e a troca de conta.
- **Gemini opcional** com `@google/genai` e `store: false`. O modelo para criação ou replanejamento sob demanda é `gemini-4-neon` por padrão. Para estimar refeições por foto ou texto, o padrão é `gemini-helium`.
- **Cópias pessoais em JSON** — Exportar e Importar `baygym-backup-YYYY-MM-DD.json` por perfil (no Android, a chave de IA fica isolada no Keystore e **nunca** é exportada).

---

## Desenvolvimento Local

Em Linux x86_64, a instalação opcional das ferramentas de desenvolvimento usa `./scripts/setup-assistant.sh` e `source .superpowers/tools/activate.sh`. Ela instala Claude Code, Claude Code Setup, duas skills do Superpowers e RTK dentro do projeto.

Consulte o [plano de desenvolvimento](docs/superpowers/plans/baygym-next.md). A primeira execução usa `./scripts/bootstrap-dev-env.sh`. Nas seguintes, `./scripts/check-compact.sh` guarda os registros completos localmente e imprime os resultados e as falhas. Para verificar o acesso sem rede, use a versão de produção em `npm run preview` no localhost e aguarde a instalação do service worker antes de desconectar. O servidor de desenvolvimento não ativa o cache.

No Android a chave de IA é protegida pelo Android Keystore. No navegador a chave fica no armazenamento local do perfil, fora do banco de treinos e dos arquivos de backup. Use um perfil privado em aparelho de confiança.

```bash
npm install
npm test            # Vitest (suíte TDD completa)
npm run typecheck   # tsc --noEmit
npm run dev         # Servidor web/PWA local (porta 5173)
npm run build       # Build de produção em dist/
```

---

## Build Android Release APK (Assinatura Persistente)

> **Importante:** Gere **uma única vez** o seu keystore de Release e guarde-o em local seguro (nunca faça commit de arquivos `.keystore`/`.jks`). Usar sempre a mesma assinatura garante que amigos atualizem o BayGym por cima sem apagar o banco SQLite local.

### 1. Gerar o keystore (uma vez)
```bash
./scripts/generate-release-keystore.sh ~/baygym-release.keystore baygym
```

### 2. Compilar APK Release assinado localmente
```bash
npm run cap:sync
cd android
BAYGYM_KEYSTORE_PATH=~/baygym-release.keystore \
BAYGYM_KEYSTORE_PASSWORD="SUA_SENHA_STORE" \
BAYGYM_KEY_ALIAS="baygym" \
BAYGYM_KEY_PASSWORD="SUA_SENHA_KEY" \
./gradlew assembleRelease
```
O APK final sai em `android/app/build/outputs/apk/release/app-release.apk`.

### 3. CI Automatizado (GitHub Actions)
Configure em **Settings → Secrets and variables → Actions** do repositório:
- `BAYGYM_KEYSTORE_BASE64` (`base64 -w0 ~/baygym-release.keystore`)
- `BAYGYM_KEYSTORE_PASSWORD`
- `BAYGYM_KEY_ALIAS`
- `BAYGYM_KEY_PASSWORD`

Depois basta criar uma tag (`git tag v1.0.0 && git push --tags`) ou acionar manualmente o workflow **Android Release APK**.

---

## Licenças de Assets 3D
Os 20 modelos anatômicos `.glb` em `public/models/` são provenientes do projeto open-source **OpenGym3D** sob licença **MIT** (consulte `public/models/LICENSE-opengym3d.txt`).
