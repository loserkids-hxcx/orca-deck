# Orca Deck — Ulanzi D200X × Orca

[English](README.md) · **Português (Brasil)**

Plugin do **Ulanzi Studio** e predefinições prontas que transformam o **Ulanzi D200X** num painel de controle do **[Orca](https://github.com/stablyai/orca)**, no **Windows e no macOS**.

![Orca Deck num D200X: status dos agentes ao vivo, teclas de aprovar e negar, cotas de uso, atalhos, dials e tela larga sazonal](docs/media/deck-pt.gif)

<sub>Dados de demonstração. A animação passa pelos três momentos de um pedido: o agente pensa, depois executa uma ferramenta e então aguarda você. Nesse ponto o **Needs You** fica verde (aprovar) e a **Frota** fica vermelha (negar).</sub>

![As mesmas 13 teclas com os mascotes animados opcionais, e o desfile de mascotes andando pela tela larga](docs/media/deck-mascots-pt.gif)

<sub>Com o pacote de mascotes opcional: as teclas ganham vida com mascotes animados, e a tela larga ganha o desfile de mascotes.</sub>

## Recursos

- **Status dos agentes ao vivo:** *Pensando*, *Executando* (com o nome da ferramenta), *Precisa de você* e *Concluído*, com animação.
- **Aprovar / negar pelo deck:**
  - **Needs You** pulsa em verde quando um agente aguarda você. **Toque** aprova uma vez (Enter). **Segure** (1,5 s, ajustável) para *"sim, não perguntar de novo nesta sessão"*.
  - **Frota** mostra contadores de todos os workspaces. Enquanto um agente aguarda, ela vira a tecla vermelha **NEGAR** (Esc).
  - Se o agente estiver em outro workspace, as duas teclas primeiro levam você até ele.
  - Os agentes de um servidor Orca acessado por SSH também aparecem. O pedido dele é aprovado em um toque enquanto você está nesse workspace (quando ele é o único de lá com agentes); fora disso, um toque leva você até lá.
- **Cotas de uso** dos **13 provedores** que o Orca acompanha: Claude, Codex, Gemini, OpenCode Go, Kimi, MiniMax, Grok, Antigravity, ZCode, Cursor, Copilot, Muse e DeepSeek.
  - Mostra janelas de sessão, semanal e mensal, buckets, saldo pré-pago e o tempo até a renovação.
  - A borda indica status: **amarela a partir de 75% usado**, **vermelha a partir de 90%**.
- **Abrir Agente:** teclas com o ícone de cada IA (Claude, Codex, OpenCode, Gemini e mais 30). Cada uma abre aquele agente no workspace ativo, no chat ou no terminal.
- **Abrir Orca:** tecla animada (o logo do Orca sobre as ondas) que abre o Orca. Depois de um atraso que você escolhe, troca o deck para a predefinição do Orca. Coloque-a no seu perfil padrão.
- **70+ atalhos do Orca** com os mapas oficiais de Windows *e* macOS. Também aceita teclas próprias, prompts digitados e macros.
- **Dials:** worktrees, abas, abas de terminal, painéis, alterações, histórico, itens do bot e zoom.
- **Perfil vinculado ao app:** o deck troca sozinho para o perfil "Orca" quando o Orca está em foco.
- **Português ou inglês:** teclas, atalhos e painéis seguem o idioma do Ulanzi Studio (Studio em português = teclas em português, qualquer outro idioma = inglês). Para escolher outro, use **Idioma do Orca Deck** no painel de qualquer tecla; a escolha vale para todas as teclas de uma vez.
- **Extras opcionais (desligados por padrão):** mascotes animados em pixel art, fantasias das datas comemorativas e fundos para a tela larga. Veja [Mascotes e tela larga](#mascotes-e-tela-larga).

![Teclas animadas: pensando, executando, aprovar, negar e Abrir Orca](docs/media/keys-pt.gif)

![As 13 teclas de um D200X, com o aquário do Orca animado na tela larga|700](docs/media/preview-pt.gif)

## Requisitos

- **Ulanzi Studio 3.x** com um **D200X** conectado. Abra o Studio pelo menos uma vez antes de instalar.
- **[Orca](https://github.com/stablyai/orca) instalado** e conectado aos provedores que você usa (Orca › Configurações › Contas).
- Nada mais: os instaladores usam o Node.js que vem dentro do Ulanzi Studio. Qualquer Node 18+ também serve.

## Instalação

### Windows

```powershell
git clone https://github.com/loserkids-hxcx/orca-deck.git
cd orca-deck
powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1
```

### macOS

```bash
git clone https://github.com/loserkids-hxcx/orca-deck.git
cd orca-deck
chmod +x scripts/install-mac.sh && ./scripts/install-mac.sh
```

No macOS, autorize **uma vez** o Ulanzi Studio para os atalhos funcionarem: **Ajustes do Sistema › Privacidade e Segurança › Acessibilidade**.

Depois, **reinicie o Ulanzi Studio**: feche pelo ícone da bandeja (Windows) ou da barra de menus (Mac) e abra de novo.

O instalador:
1. copia o plugin para a pasta `Plugins` do Ulanzi Studio;
2. gera uma predefinição **para a sua máquina**: o seu D200X, o seu relógio/fundo na tela larga e uma tecla de volta ao seu perfil padrão;
3. instala essa predefinição, vinculada ao Orca.

Opções: `-Dev` / `--dev` (link em vez de cópia, para editar ao vivo), `-NoProfile` / `--no-profile`, `-Uninstall` / `--uninstall`.

### Linux

**Sem suporte.** O Ulanzi Studio só é lançado para Windows 10+ e macOS 12+, e este plugin roda dentro do Studio. No Linux, os atalhos do Orca são os mesmos do Windows (`Mod` = Ctrl), então o mapa de teclas do plugin já serviria para uma futura versão do Studio para Linux. Faltaria só o módulo de teclado.

### Instalar manualmente (sem clonar)

O Ulanzi Studio não tem botão de "instalar plugin a partir de arquivo": ele só lista os plugins da Store. Um plugin local é apenas uma pasta dentro da pasta `Plugins` do Studio. Feche o Ulanzi Studio antes e rode o comando **no seu próprio usuário, não como Administrador / com sudo** (um terminal elevado instala na pasta da conta de administrador):

**1. Plugin**, com um comando:

Windows (PowerShell):
```powershell
$dst = "$env:APPDATA\Ulanzi\UlanziDeck\Plugins"; $zip = "$env:TEMP\orcadeck.zip"; New-Item -ItemType Directory -Force $dst | Out-Null; curl.exe -fsSL -o $zip "https://github.com/loserkids-hxcx/orca-deck/releases/latest/download/com.ulanzi.orcadeck.ulanziPlugin.zip"; tar -xf $zip -C $dst; Remove-Item $zip; Write-Host "Instalado em: $dst\com.ulanzi.orcadeck.ulanziPlugin"
```

macOS (Terminal):
```bash
D=~/Library/Application\ Support/Ulanzi/UlanziDeck/Plugins; mkdir -p "$D" && curl -fsSL -o /tmp/orcadeck.zip "https://github.com/loserkids-hxcx/orca-deck/releases/latest/download/com.ulanzi.orcadeck.ulanziPlugin.zip" && unzip -oq /tmp/orcadeck.zip -d "$D" && rm /tmp/orcadeck.zip && echo "Instalado em: $D/com.ulanzi.orcadeck.ulanziPlugin"
```

Ou à mão: baixe `com.ulanzi.orcadeck.ulanziPlugin.zip` da [versão mais recente](https://github.com/loserkids-hxcx/orca-deck/releases/latest), descompacte e mova a pasta `com.ulanzi.orcadeck.ulanziPlugin` **que contém o `manifest.json`** para `%APPDATA%\Ulanzi\UlanziDeck\Plugins` (Windows) ou `~/Library/Application Support/Ulanzi/UlanziDeck/Plugins` (macOS). Cuidado com o "Extrair tudo" do Windows, que cria um nível de pasta a mais.

**2. Predefinição:** baixe `Orca.ulanziDeckProfile` (Windows) ou `Orca-Mac.ulanziDeckProfile` (macOS) e importe na lista de perfis do Studio, **sem descompactar**. É o mesmo formato que o Studio usa quando você exporta um perfil.

**3.** Abra o Ulanzi Studio de novo.

As predefinições genéricas não contêm dados de nenhuma máquina. Ao importar, escolha o seu dispositivo. Se a predefinição já estiver instalada, remova antes: o Studio não importa por cima de uma que já existe. Se a troca automática não acontecer, vincule o app Orca nas configurações do perfil no Studio. No macOS, permita também o Ulanzi Studio em **Acessibilidade** (veja acima).

### Instalar com um agente de IA

O [AGENTS.md](AGENTS.md) traz instruções passo a passo escritas para agentes de código (Claude Code, Codex, agentes do Orca…). Peça ao seu: *"instale o Orca Deck seguindo o AGENTS.md"*.

## Layout da predefinição

| | col 0 | col 1 | col 2 | col 3 | col 4 |
|---|---|---|---|---|---|
| **linha 0** | Status do agente | Needs You (aprovar) | Frota (negar) | Cota (auto) | Painel de uso |
| **linha 1** | Chat / Terminal | Interromper | Claude (chat) | Buscar tudo | Novo workspace |
| **linha 2** | Novo terminal | Dividir → | Git | *tela larga (sistema)* | |
| **linha 3** | Perfil padrão | OpenCode (terminal) | Dial: worktrees | Dial: abas | Dial: volume |

Cada tecla pode ser trocada no Studio: arraste outra ação ou mude o comando no painel lateral.

Observações sobre o Orca:
- **Chat / Terminal** (`Ctrl+Shift+F11` / `Cmd+Shift+J`) só alterna agentes abertos numa **aba de terminal**. Uma sessão de chat nativo não tem atalho nem API para "continuar no terminal". Use **Abrir Agente** com a superfície *Terminal*.
- O dial **Terminais** (`Ctrl+PageUp/PageDown`) só percorre abas de terminal. Apertar cria um terminal novo.
- *"Aceitar nesta conversa"* (segurar o Needs You) envia a opção **2**, que é a opção de sessão do Claude Code, Codex e Gemini CLI no terminal. O chat nativo do Orca não tem tecla para isso: lá, o toque continua aprovando.

## Mascotes e tela larga

### Fundos da tela larga

A tela larga do D200X (tecla `3_2`) é do sistema: o Studio desenha o seu relógio por cima de um GIF de fundo, e plugins não desenham nela. O Orca Deck pode **trocar esse arquivo GIF**. O Studio lê o arquivo novo na próxima vez que o perfil carregar, por exemplo quando você volta para o Orca.

**Fundo sazonal** (opcional, desligado por padrão): no painel da tecla Status, ajuste *"Fundo da tela larga nas datas"* para *"Meu fundo + efeito da data"*. Em cada data, o seu próprio fundo ganha o efeito dela. O original volta quando a data acaba.

| ![Neve de Natal](docs/media/wide-christmas-pt.gif)                               | ![Fogos de Réveillon](docs/media/wide-newyear-pt.gif)          | ![Morcegos de Halloween](docs/media/wide-halloween-pt.gif)       |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------- |
| ![Corações de Dia dos Namorados / Valentine's](docs/media/wide-valentine-pt.gif) | ![Bandeirinhas de Festa Junina](docs/media/wide-junina-pt.gif) | ![Trevos de St. Patrick's Day](docs/media/wide-stpatrick-pt.gif) |

<sub>Mostrado sobre um fundo neutro de demonstração, com um relógio de demonstração. No seu deck, o efeito vai por cima do seu fundo e do relógio do Studio.</sub>

Outros fundos que você pode gerar na sua máquina:

- **Desfile de mascotes** (a tela larga no topo desta página): `node scripts/make-parade.js` (com `--season auto` para as fantasias da data) cria `orca-deck/mascot-parade.gif`. Escolha-o como fundo no Studio, ou use o modo sazonal *"Desfile da data"*. Precisa do pacote de mascotes.
- **Aquário do Orca** (a tela larga na visão geral das teclas, acima): `node scripts/make-aquarium.js` renderiza o protetor de tela do orca.dev em `orca-deck/orca-aquarium.gif` (use `--scale 2` para pixels maiores). A animação é baixada do orca.dev quando você roda o comando.
- **Mascote da atividade sobre o seu fundo** (experimental, desligado por padrão): o mascote da atividade atual do agente, composto num canto do seu fundo.

**Páginas novas:** com o Ulanzi Studio **fechado**, `node scripts/fill-wide-pages.js` copia o fundo da tela larga da página principal para as páginas do perfil do Orca que estão sem fundo. Use `--dry-run` para ver antes o que ele faria. O backup vai para `orca-deck/page-backups`.

A pasta de dados `orca-deck` fica em `%APPDATA%\orca-deck` (Windows) ou `~/Library/Application Support/orca-deck` (macOS).

### Mascotes (opcional)

Os mascotes em pixel art vêm do **[Mascot Studio](https://github.com/Harriszed/mascot-studio)**, um projeto comunitário não oficial. O personagem do Claude pertence à Anthropic, e o projeto não concede licença de redistribuição. Por isso o Orca Deck **não os inclui**: você os copia do seu próprio clone, e eles ficam só no seu computador.

```bash
git clone --depth 1 https://github.com/Harriszed/mascot-studio.git
git clone --depth 1 https://github.com/Harriszed/claude-desktop-pet.git   # opcional: mais animações de espera
node scripts/import-mascots.js mascot-studio claude-desktop-pet
```

Nenhum script dos clones é executado. Os `.gif` são copiados, e os SVGs em pixel art do claude-desktop-pet são lidos como texto e convertidos.

Depois de importados, o mascote acompanha o agente nas teclas **Status** e **Needs You**: pensando, rodando comandos, lendo, escrevendo, buscando, aguardando você, concluído ou dormindo. Cada estado alterna entre várias animações, então o deck nunca fica igual.

![Mascotes do dia a dia: pensando, no terminal, escrevendo, na web, concluído e dormindo](docs/media/mascots-everyday-pt.gif)

| Atividade no Orca | Mascote | Alterna com |
|---|---|---|
| Sem agentes | `idle` | `idle-breathe`, `idle-look-around`, `gag-dance`, `gag-coffee`, `gag-robot`, `idle-wizard-hat` |
| Pensando | `thinking` | `thinking-wizard-hat`, `gag-buffering`, `gag-tokens`, `gag-hallucinate`, `gag-context` |
| Bash / terminal | `running-commands` | `running-commands-sunglasses`, `gag-deploy`, `server-running` |
| Edit / Write | `writing` | `writing-sunglasses`, `typing`, `gag-prompt` |
| Read | `reading` | `reading-wizard-hat` |
| Grep / Glob · Web · Subagentes · Outra ferramenta | `searching-code` · `searching-web` · `directing-helpers` · `using-tool` | |
| Precisa de você | `waiting-for-you` (em espera: `walking`, `idle-look-around`, `idle-breathe`) | |
| Concluído | `done` | `greeting-crown`, `gag-dance` |
| Orca fechado | `asleep` | `asleep-nightcap`, `gag-nap` |

Outras opções de mascote:
- **Fantasias das datas** (desligado por padrão, no painel da tecla Status): chapéu, objeto e efeito em todas as teclas com mascote, nestas datas.

  | Data | Quando | Visual |
  |---|---|---|
  | Natal | 1–26/12 | Gorro de Papai Noel, neve |
  | Réveillon | 27/12–2/1 | Chapéu de festa, fogos |
  | Páscoa | Semana da Páscoa (calculada) | Orelhas de coelho, ovo, confete pastel |
  | St. Patrick's Day | 15–17/3 | Cartola verde, trevos |
  | Dia dos Namorados | **Brasil** 10–12/6 · **EUA** (Valentine's) 12–14/2 | Tiara de corações, corações subindo |
  | Festa Junina | Junho (Brasil) | Chapéu de palha, bandeirinhas |
  | Halloween | 25–31/10 | Chapéu de bruxa, abóbora, morcegos |
  | Thanksgiving | EUA, em torno da 4ª quinta de novembro | Chapéu de peregrino, folhas caindo |

  A região segue o seu fuso horário e o idioma do sistema, ou você escolhe Brasil, EUA ou ambos.

  ![Fantasias das datas: Natal, Réveillon, Páscoa, Festa Junina, Halloween e Dia dos Namorados](docs/media/mascots-seasonal-pt.gif)
- **Mascotes nos atalhos** (desligado por padrão, por tecla): o mascote segura um objeto ligado ao comando. Exemplos: placa de pare e apito em *Interromper*, lupa em *Buscar*, disquete em *Salvar*, chave inglesa em *Configurações*. A tecla **Abrir Orca** e o modo **Negar** da **Frota** também podem usar o mascote.

Montar o deck é metade da diversão: escolha quais teclas ganham mascote, dê um juiz com apito para o *Interromper*, uma lupa para o *Buscar*, e deixe as datas comemorativas fantasiarem todo mundo.

Os acessórios, chapéus e efeitos são pixel art própria do Orca Deck (`plugin/mascot-deco.js`, MIT).

## Como funciona (e por que é seguro)

O Orca expõe um **runtime local**, o mesmo usado pela CLI `orca`: um *named pipe* no Windows ou um *unix socket* no macOS. Ele é protegido por um token que o Orca grava em `orca-runtime.json`, na pasta de dados do usuário.

O plugin:
- lê esse arquivo **em tempo de execução, na máquina de cada usuário**. Nenhum token fica no repositório, numa predefinição ou num log;
- conversa **somente** com esse canal local: sem rede, sem nuvem;
- chama métodos de leitura (`worktree.ps`, `accounts.list`), além de `worktree.activate` (o mesmo que clicar num workspace) e `agent.launch` (as teclas Abrir Agente);
- descarta prompts, mensagens, caminhos e e-mails de conta. Só estados, nomes de ferramenta e números de uso chegam às teclas;
- nunca vê credenciais de provedores: as contas são conectadas **somente no Orca**.

Veja o [SECURITY.md](SECURITY.md).

## Desenvolvimento

```bash
npm run assets     # regera os PNGs das teclas + catálogo de atalhos do painel
npm run media      # regera as animações do README (docs/media)
npm run check      # validação de manifesto/assets + varredura de segredos, depois os testes
npm run profiles   # gera a sua predefinição em dist/ (profiles:install para instalar)
npm run package    # pacote de release em dist/release (plugin + predefinições genéricas)
```

Não precisa de `npm install`: não há dependências. Sem um Node global, rode os scripts com o Node do Studio, `C:\Program Files (x86)\Ulanzi Studio\nodejs\node.exe`. Depois de editar o plugin, reinicie o Ulanzi Studio. O log do plugin fica em `plugin/com.ulanzi.orcadeck.ulanziPlugin/debug.log` (ignorado pelo git).

Detalhes internos, notas de protocolo e decisões de design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (em inglês).

```text
plugin/com.ulanzi.orcadeck.ulanziPlugin/   o plugin do Ulanzi Studio (manifesto, ações, arte, painéis)
scripts/                                   instaladores, assets, validação, testes, predefinições, pacote
docs/                                      mídias do README e notas de arquitetura
```

## Licença e créditos

[MIT](LICENSE). Projeto não oficial, sem vínculo com o Orca (Lovecast Inc.), a Ulanzi ou a Anthropic. O logo do Orca vem do [repositório do Orca](https://github.com/stablyai/orca) (MIT). Os logos de agentes e provedores pertencem aos seus donos e são usados só para identificá-los. A arte dos mascotes e do aquário nas prévias do README não é nossa e não faz parte do plugin; veja [docs/CREDITS.md](docs/CREDITS.md).

---

## 🍻 Me paga uma gelada!

Se esta ferramenta deixou a sua vida de dev um pouco mais fácil, considere mandar uns trocados para eu tomar uma cerveja gelada depois de subir os commits. Qualquer valor ajuda e mantém este projeto vivo!

[![Doe pelo Liberapay](https://liberapay.com/assets/widgets/donate.svg)](https://en.liberapay.com/loserkids/donate)

> **Observação:** para doar uma única vez, é só cancelar a renovação logo depois do primeiro pagamento!
