---
name: dependency-security
description: >-
  Audits and validates software dependencies before installation or upgrade.
  Use whenever adding, updating, or reviewing packages (npm/JS/TS or any other ecosystem)
  to check for CVEs, supply-chain incidents, official registry provenance, and minimal dependency footprint.
---

# Dependency Security Audit

Sempre execute este procedimento **antes** de instalar ou atualizar qualquer dependência no repositório.

## Diretrizes Permanentes

1. **Auditoria de incidentes antes da instalação:**
   - Consultar fontes confiáveis de vulnerabilidades e incidentes de *supply chain* (GitHub Security Advisories, OSV, NVD e avisos oficiais do registro npm) para cada pacote e versão planejada.
   - Bloquear a instalação se houver CVE crítico/alto não mitigado ou incidente recente de comprometimento de conta/pacote.

2. **Fontes oficiais e verificadas:**
   - Instalar exclusivamente de registros oficiais (ex.: `registry.npmjs.org`) com vínculo verificável ao repositório oficial do mantenedor.
   - Verificar grafia exata do nome do pacote para evitar *typosquatting*, forks obscuros ou pacotes abandonados sem manutenção confiável.

3. **Minimização de dependências:**
   - Antes de adicionar uma biblioteca, avaliar se APIs nativas do navegador (como Web MIDI API, Web Audio API, Canvas 2D, `ResizeObserver`, `localStorage`) resolvem o requisito de forma limpa.
   - Evitar wrappers redundantes ou frameworks pesados sem necessidade real.

4. **Integridade e verificação pós-instalação:**
   - Manter o lockfile (`package-lock.json`) travado e versionado no Git.
   - Inspecionar metadados do pacote (`npm view <pkg> repository maintainers dist-tags scripts`) para detectar scripts de instalação (`preinstall`/`postinstall`) suspeitos.
   - Executar `npm audit` após toda instalação ou atualização.
   - Registrar no resumo da entrega as verificações executadas para cada pacote adicionado e o resultado do `npm audit`.

## Fluxo Operacional

1. Listar os pacotes candidatos e justificar por que cada um é necessário (confirmando que não há API nativa suficiente).
2. Verificar procedência e metadados no registro oficial:
   ```powershell
   npm view <pacote> version repository.url maintainers scripts
   ```
3. Verificar advisories/CVEs recentes (OSV / GitHub Advisory Database / NVD / pesquisa web) para o pacote e versão alvo.
4. Instalar a versão validada mantendo `package-lock.json` atualizado.
5. Executar `npm audit` e confirmar `0 vulnerabilities` (ou documentar e mitigar qualquer alerta encontrado).
6. Reportar no resumo final:
   - Pacotes instalados e versões;
   - Checagens de procedência e CVEs realizadas;
   - Resultado do `npm audit`.
