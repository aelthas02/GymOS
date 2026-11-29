# Runbook: agente da catraca (instalador e atualização)

## Chave de assinatura

A atualização só é aceita se o manifesto estiver assinado com a chave Ed25519 cuja pública foi embutida
no executável instalado. A **privada** existe só no cofre do CI (GitHub Actions secrets) e na cópia de
segurança offline de quem responde pela publicação. Nunca vai para o repositório, `.env`, chat ou ticket.

| Segredo                              | Usado em         |
| ------------------------------------ | ---------------- |
| `AGENTE_CHAVE_DE_ASSINATURA`         | tags (produção)  |
| `AGENTE_CHAVE_DE_ASSINATURA_STAGING` | `main` (staging) |

Gere uma por ambiente, numa máquina de confiança, e cole direto no segredo:

```sh
node -e "process.stdout.write(require('node:crypto').generateKeyPairSync('ed25519').privateKey.export({type:'pkcs8',format:'pem'}))" | gh secret set AGENTE_CHAVE_DE_ASSINATURA
```

Esse comando não grava a chave em disco, e o GitHub não a mostra de volta. Para ter a cópia offline,
gere para um cofre de senhas e cole de lá no segredo.

- **Perdeu a chave:** os agentes instalados não aceitam mais atualização. Gere outra e reinstale em cada
  academia.
- **A chave vazou:** gere outra, publique, **reinstale** os agentes e investigue quem serviu o quê. Um
  atacante ainda precisaria entregar o pacote pela API (ou ser administrador no computador). Troca de
  chave sem reinstalar (duas chaves embutidas) não está implementada.

## Publicar uma versão

1. Suba `version` em `apps/turnstile-agent/package.json`. **Sem subir a versão, nenhum agente atualiza.**
2. Faça o merge. O job "Agente da catraca" do workflow Deploy gera, assina e põe na imagem da API:
   `GymOS-Agente-Instalador.exe`, `gymos-agente.exe`, `atualizacao.json` e `versao.json`.
3. Implantada a API, cada agente baixa em até 1 h e aplica em até mais 15 min.

Não há liberação gradual: todos os agentes recebem a versão. Teste em staging antes da tag.

Sem o segredo do ambiente, o job avisa e a imagem sai sem instalador: o painel esconde "Baixar agente" e
os agentes não recebem atualização.

## Empacotar numa máquina Windows

```powershell
pnpm nx build turnstile-agent
# Chave descartável, só desta sessão. Um agente montado assim não aceita atualização oficial.
$env:AGENTE_CHAVE_DE_ASSINATURA = node -e "process.stdout.write(require('node:crypto').generateKeyPairSync('ed25519').privateKey.export({type:'pkcs8',format:'pem'}))"
node tools/agente/empacotar.mjs --saida dist/agente --instalador   # --instalador pede o Inno Setup 6.3+
```

Sirva localmente com `AGENTE_PACOTES_DIR=<caminho de dist/agente>` no `.env` da API.

O WinSW 2.12.0 é baixado no empacotamento e conferido pelo SHA-256 fixado em `empacotar.mjs`.

## Quando algo dá errado no cliente

- **Atualização revertida:** veja `C:\Program Files\GymOS Agente\log\atualizador.log`. A versão fica em
  `estado-da-atualizacao.json` como reprovada; corrija e publique uma versão **maior**.
- **Serviço parado:** `Get-Service GymOSAgente`; logs em `C:\ProgramData\GymOS\agente\log`.
- **Voltar uma versão ruim que subiu:** o agente nunca rebaixa. Publique o código antigo com número maior,
  ou desinstale e instale o instalador anterior (isso apaga a fila e exige novo pareamento).
- **Computador roubado ou descartado:** revogue o agente no painel.

## Pendente

- **Assinatura de código do Windows (Authenticode):** sem certificado, o SmartScreen avisa "editor
  desconhecido" ao rodar o instalador. É independente da assinatura da atualização.
