# Agente local da catraca

App Node (ADR-016) que roda no computador da recepção. Decide cada leitura pelo cache local, com ou sem
internet, e envia os acessos depois. Núcleo do T24a; instalador, serviço do Windows e atualização
assinada do T24b. Por enquanto só há o adapter de catraca **simulado** (ADR-010).

## Rodar contra a API local

Com a API no ar (`pnpm nx serve api`, depois do seed):

```sh
pnpm nx build turnstile-agent

export GYMOS_AGENTE_API_URL=http://localhost:3000
export GYMOS_AGENTE_TENANT=ritmo          # x-tenant, só em desenvolvimento
export GYMOS_AGENTE_DADOS=./tmp/agente    # opcional

# Gere o código no painel (Passo 4 ou Configurações › Acesso e catraca).
node dist/apps/turnstile-agent/main.js parear 4F7-92K --nome "PC da recepção"
node dist/apps/turnstile-agent/main.js iniciar
node dist/apps/turnstile-agent/main.js status
```

No PowerShell, use `$env:GYMOS_AGENTE_API_URL='http://localhost:3000'`. Com o agente rodando, o terminal
controla a catraca simulada (`ajuda` lista os comandos): `face <alunoId>`, `digital <alunoId>`,
`qr <token>`, `alunos`, `equipamentos`, `desligar <n>`, `status` e `sair`. Depois de um novo pareamento,
reinicie o agente.

| Variável                          | Padrão                                                 |
| --------------------------------- | ------------------------------------------------------ |
| `GYMOS_AGENTE_API_URL`            | sem padrão; só no pareamento (https fora de local)     |
| `GYMOS_AGENTE_TENANT`             | vazio; envia `x-tenant` (a API só aceita fora de prod) |
| `GYMOS_AGENTE_DADOS`              | `%LOCALAPPDATA%\GymOS\agente` ou `~/.gymos/agente`     |
| `GYMOS_AGENTE_CATRACA`            | `simulada`                                             |
| `GYMOS_AGENTE_CARGA_COMPLETA_MIN` | `60`                                                   |

## No computador da recepção

O instalador (`GymOS-Agente-Instalador.exe`, baixado no Passo 4 ou em Configurações) pede o código de
pareamento e registra:

| O quê                                                        | Onde                                 | Conta                                               |
| ------------------------------------------------------------ | ------------------------------------ | --------------------------------------------------- |
| Serviço `GymOSAgente` (WinSW), automático, reinicia em falha | `Arquivos de Programas\GymOS Agente` | `NT SERVICE\GymOSAgente` (virtual, sem privilégios) |
| Tarefa "GymOS - Atualizacao do agente", a cada 15 min        | `gymos-atualizador.exe`, ao lado     | SYSTEM                                              |
| Dados: credencial, cache, fila e log                         | `ProgramData\GymOS\agente`           | só sistema, administradores e o serviço             |

- **Pareamento**: a credencial é cifrada pela DPAPI **da conta do serviço**, então é ele que pareia.
  `parear <código> --servico --api <url>` (como administrador) deixa um pedido na pasta de dados; o
  serviço troca o código, responde e se reinicia por dentro. O atalho "Parear o agente da catraca" do
  menu Iniciar faz o mesmo.
- **Uma instância por pasta de dados** (`trava.db`): `iniciar` com o serviço no ar é recusado.
- **Atualização**: de hora em hora o serviço pergunta à API; se há versão maior com assinatura válida,
  baixa para `ProgramData\...\atualizacao`. O atualizador confere assinatura, versão e SHA-256 outra vez,
  troca o executável e espera até 60 s o serviço declarar a versão nova (`saude.json`) e continuar vivo.
  Se não subir, volta ao anterior e não tenta mais aquela versão. Log em
  `GymOS Agente\log\atualizador.log`.
- **Desinstalar** apaga serviço, tarefa e a pasta de dados, inclusive acessos ainda não enviados. A
  credencial continua válida no servidor até ser revogada no painel.

Empacotar, publicar e cuidar da chave: [runbook](../../docs/runbooks/agente-catraca.md). Teste com o
equipamento: [roteiro](../../docs/qa/catraca.md).

## Como funciona

```
leitura ─▶ [uma transação SQLite: QR e nonce → regras do @gymos/shared-acesso → fila e passagem] ─▶ catraca
a cada 30 s ─ batimento ─▶ lista de equipamentos ─▶ comandos (ping, biometria) ─▶ cache ─▶ fila
```

Pastas: `domain/` (regras puras), `application/` (casos de uso e portas), `infra/` (SQLite, HTTP, cofre,
log, catraca simulada) e `interface/` (linha de comando).

- **QR offline**: assinatura, academia e validade de 60 s pelo `validarQrOffline`; o nonce é gravado em
  disco antes de a catraca abrir e fica 30 dias. Chave desconhecida dispara uma busca das chaves (3 s no
  máximo), porque a primeira chave da academia só nasce no primeiro QR emitido.
- **Relógio**: a diferença para o servidor, medida no batimento, corrige a validade do QR e o horário dos
  acessos, inclusive sem internet.
- **Fila**: um acesso só sai quando a resposta confirma o lote inteiro; reenviar é seguro (`idDeOrigem`).
  Lote recusado (400, 413, 422) é dividido até isolar o acesso ruim, que fica guardado e volta à fila na
  próxima carga completa. A fila só vai à academia em que o acesso aconteceu.
- **Cache**: carga completa ao subir, a cada hora e na virada do dia; entre elas, só o que mudou.
- **Credencial recusada (401)**: a fila é guardada e novas entradas são negadas até um batimento aceito ou
  um novo pareamento. A saída não é barrada.
- **Credencial em repouso**: DPAPI no Windows (mesma conta e mesma máquina); arquivo `0600` nos demais.
- **Biometria**: o template fica no equipamento; ao servidor volta só a referência do cadastro.
- **Log**: `log/agente.log`, uma linha JSON por evento, 5 MB por arquivo e 5 antigos; sem nomes e com
  credencial e token de QR mascarados.

## Limites conhecidos

- O agente só conhece as passagens registradas por ele: anti-passback e limites não somam o que a
  Recepção ou outro agente registraram. Um QR usado em outro lugar nos mesmos 60 s também passa; a API
  conta o caso na sincronização (`qrRepetidos`).
- Sem internet, o `diasDeAtraso` e o contrato são os da última sincronização, sem prazo de expiração.
- O banco local guarda os nomes e contratos dos alunos sem cifra própria.
