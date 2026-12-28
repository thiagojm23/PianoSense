# AGENTS.md — PianoSense

Diretrizes permanentes de governança, segurança de dependências e arquitetura para o projeto **PianoSense** (app web local de piano MIDI com foco inicial no Yamaha P-145).

---

## 1. Governança e Segurança de Dependências (OBRIGATÓRIO)

Antes de adicionar ou atualizar **qualquer** biblioteca (JavaScript/TypeScript ou qualquer outra linguagem no futuro), todo agente e desenvolvedor DEVE seguir a skill `.agents/skills/dependency-security/SKILL.md` e cumprir estas regras:

1. **Auditoria de incidentes antes da instalação:** Verificar previamente se há incidentes de segurança recentes declarados, CVEs ou comprometimentos de *supply chain* (GitHub Security Advisories, OSV, NVD, avisos do registro npm) para o pacote e a versão escolhida.
2. **Fontes oficiais e verificadas:** Baixar pacotes exclusivamente de repositórios oficiais e verificados (ex.: `registry.npmjs.org` vinculado ao repositório oficial do mantenedor). Nunca instalar pacotes duvidosos, forks obscuros ou nomes suspeitos (*typosquatting*).
3. **Minimização de dependências:** Preferir APIs nativas do navegador (como **Web MIDI API**, **Web Audio API**, **HTML5 Canvas 2D**, `ResizeObserver`, `localStorage`) sempre que resolverem o problema com limpeza, evitando pacotes desnecessários.
4. **Integridade e verificação:**
   - Manter `package-lock.json` travado e versionado no Git.
   - Evitar pacotes com scripts de instalação (`preinstall`/`postinstall`) suspeitos.
   - Executar `npm audit` após toda instalação ou atualização de dependências.
   - Informar explicitamente no resumo da entrega quais verificações de segurança foram feitas para cada biblioteca adicionada.

---

## 2. Regras de Ouro Arquiteturais

1. **Canvas fora da reatividade do Vue (PROIBIDO DOM reativo para o piano/notas):**
   - NÃO usar `v-for` de `<div>`, arrays reativos atualizados por frame ou CSS `top` animado para teclas e notas caindo.
   - Isolar todo o motor de tempo real em módulos TypeScript puros dentro de `src/engine/`, desenhando as 88 teclas e as notas em um único **HTML5 `<canvas>` 2D** (com suporte a HiDPI via `devicePixelRatio` e `ResizeObserver`) em loop próprio de `requestAnimationFrame`.
   - O Vue 3 deve cuidar apenas da interface ao redor (barra superior, controles de transporte, velocidade, toggle do Modo de Espera, modal de macros, HUD e painel de debug MIDI), consumindo snapshots leves/throttled.

2. **PROIBIDO `setInterval` ou `setTimeout` para clock/música:**
   - O relógio musical (`src/engine/Clock.ts`) deve ser ancorado em `AudioContext.currentTime` (Web Audio API), com fallback seguro para `performance.now()` apenas enquanto o `AudioContext` estiver suspenso.
   - Proteger contra saltos de tempo ao trocar de aba (`document.visibilitychange` e/ou clamp de `deltaRealTime`).

3. **Hardware alvo (Yamaha P-145) e botão `FUNCTION`:**
   - Teclado de 88 teclas (`A0` = MIDI 21 até `C8` = MIDI 108) e pedal de sustain (`CC 64`), mantendo compatibilidade com qualquer teclado MIDI padrão.
   - NÃO projetar lógica esperando sinal MIDI do botão `FUNCTION` do Yamaha P-145, pois o firmware do instrumento intercepta esse botão internamente e não o envia via USB-MIDI.

4. **Escopo local e navegador alvo:**
   - Aplicação **100% frontend** rodando localmente (`localhost`) apenas com `npm install && npm run dev`.
   - Foco em navegadores baseados em **Chromium** (Chrome/Edge) devido ao suporte completo à Web MIDI API.
   - Fora de escopo no MVP: backend, banco de dados, autenticação, configuração de deploy/nuvem, integrações externas ou IA/transcrição de áudio.

5. **Qualidade de código:**
   - Vue 3 (Composition API + `<script setup lang="ts">`) + TypeScript (`strict: true`) + Vite + Tailwind CSS v4 + Vitest.
   - Ordem obrigatória dos blocos em arquivos `.vue`: `<template>` primeiro, `<script setup lang="ts">` segundo e `<style scoped>` por último (somente quando ficar mais limpo do que classes utilitárias Tailwind).
   - Garantir `npm test`, `vue-tsc --noEmit` e `npm run build` passando sem erros antes de concluir entregas.

6. **Design-first no Paper (regra de fluxo):**
   - Sempre que houver alteração de layout ou interface, **atualizar primeiro o arquivo `PianoSense` no Paper** (respeitando o versionamento por páginas `0.1`, `0.2`, etc. e a página global `Design System`) e somente depois replicar as mudanças no código Vue 3.

---

## 3. Estrutura de Pastas Esperada

- `src/types/` — tipos TypeScript compartilhados (MIDI, música, macros, estado).
- `src/engine/` — módulos TypeScript puros fora da reatividade do Vue (`MidiInputService`, `MidiFileLoader`, `Clock`, `MacroEngine`, `WaitModeController`, `PianoCanvasRenderer`, `PlaybackController`).
- `src/components/` — componentes Vue da interface ao redor do canvas.
- `src/composables/` — composables Vue (ex.: persistência em `localStorage`).
- `src/stores/` — estado leve de UI, quando aplicável.
