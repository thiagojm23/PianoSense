# PianoSense

Aplicação web local (**100% frontend**) em **Vue 3 + TypeScript + Vite** para estudo de piano digital via **Web MIDI API** (foco inicial no **Yamaha P-145**), com visualização em `<canvas>` 2D, Modo de Espera, controle de velocidade e macros pelo próprio teclado do piano.

> **Status atual:** Setup inicial do projeto Vue 3 + TypeScript + Vite, governança de segurança (`AGENTS.md` e skill `dependency-security`) e estrutura de pastas base.

## Requisitos de ambiente local

- **Node.js** 20+ (com `npm`)
- **Navegador Chromium** (Google Chrome ou Microsoft Edge) para suporte completo à Web MIDI API

## Como rodar localmente

```bash
npm install
npm run dev
```

## Estrutura de pastas

```text
PianoSense/
├── AGENTS.md
├── .agents/
│   └── skills/
│       └── dependency-security/
│           └── SKILL.md
└── src/
    ├── components/   # Interface Vue ao redor do canvas
    ├── composables/  # Composables Vue (ex.: localStorage)
    ├── engine/       # Motor TS puro (MIDI, Clock, Canvas 2D, WaitMode, Macros)
    ├── stores/       # Estado leve de UI
    └── types/        # Tipos TypeScript compartilhados
```

## Verificações de qualidade

```bash
npm run typecheck
npm run build
npm audit
```
