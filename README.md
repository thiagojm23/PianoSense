# PianoSense

Aplicação web local (**100% frontend**) em **Vue 3 + TypeScript + Vite + Tailwind CSS v4** para estudo de piano digital via **Web MIDI API** (foco inicial no **Yamaha P-145**), com visualização de notas caindo em `<canvas>` 2D alinhado às **88 teclas**, **Modo de Espera**, controle de velocidade, **macros pelo próprio teclado do piano** e **emulador Yamaha P-145** integrado no painel de Debug.

## Requisitos de ambiente local

- **Node.js** 20+ (com `npm`)
- **Navegador Chromium** (Google Chrome ou Microsoft Edge) para suporte completo à Web MIDI API

## Como rodar localmente

```bash
npm install
npm run dev
```

Abra `http://localhost:5173` no Chrome ou Edge.

## Testes e validações

```bash
npm test          # Vitest (testes unitários do motor MIDI/Clock/Macros/WaitMode/Layout)
npm run typecheck # vue-tsc --noEmit
npm run build     # vue-tsc -b && vite build
npm audit         # Auditoria de segurança das dependências
```

## Como testar sem o Yamaha P-145 conectado

1. Abra o painel **Debug** no canto superior direito.
2. Use os controles do **Emulador Yamaha P-145** (`Segurar CTRL (A0+A#0)`, `Sustain CC 64`, `Tocar acorde esperado`, `Soltar notas`).
3. Você também pode clicar/arrastar diretamente nas **88 teclas** do `<canvas>` ou usar o teclado do computador (`Z–M` para `C4–B4`, `Q/W/E/R/T` para graves e `Espaço` para Play/Pause).

## Como validar com o Yamaha P-145 conectado

1. Conecte o cabo USB-B do Yamaha P-145 ao computador e ligue o piano.
2. Recarregue o app no Chrome/Edge e permita o acesso MIDI. O app prioriza automaticamente entradas contendo `Yamaha` ou `P-145`.
3. Abra o painel **Debug** para conferir os pacotes brutos em hexadecimal (`Note On`, `Note Off` e `CC 64` do pedal sustain).
4. Clique em **Macros & CTRL** para escolher entre `A0 + A#0 (MIDI 21 + 22)` ou `Duplo toque no Pedal Sustain (CC 64)` e mapear teclas via **MIDI Learn**.
   - Quando `CTRL` estiver ativo, as legendas nas teclas mapeadas (`-5s`, `+5s`, `0.75x`, ícone `play_pause`, etc.) acendem em vermelho carmesim.

## Estrutura principal

```text
PianoSense/
├── AGENTS.md                         # Regras de segurança e arquitetura
├── .agents/skills/dependency-security/
└── src/
    ├── components/
    │   ├── ui/                       # Design System (AppButton, AppSwitch, AppSpeedRail, AppStatusLed, AppModalShell, MaterialIcon)
    │   ├── layout/                   # TopBar, TimelineEngineBar
    │   ├── stage/                    # PianoStage (Canvas 2D), HudOverlay
    │   ├── modals/                   # MacroSettingsModal, MacroActionRow
    │   └── debug/                    # MidiDebugDrawer (log + emulador P-145)
    ├── composables/                  # usePianoEngine, useTheme, useStorage
    ├── engine/                       # TS puro fora da reatividade Vue (+ __tests__/)
    └── types/                        # Tipos TypeScript compartilhados
```
