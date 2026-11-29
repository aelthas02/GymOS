# Roteiro manual: agente da catraca com o equipamento real (T24b)

**Antes:** hoje só existe o adapter de catraca **simulado** (ADR-010). As partes A, B e D valem com ele;
a parte C só pode ser feita quando houver o adapter do fabricante.

O CI já confere, num Windows descartável, instalação, conta do serviço, atualização, recusa de pacotes,
rollback e desinstalação (`tools/agente/testar-instalacao.ps1`). Aqui entra o que só o ambiente real
mostra.

**Preparo:** computador da recepção com Windows 10 ou 11 (x64), usuário com senha de administrador,
academia de teste (nunca uma em operação), a catraca na rede local e um aluno em dia e outro em atraso.
Anote versão do Windows, antivírus, fabricante, modelo e firmware da catraca.

## A. Instalação feita pela recepção

| #   | Passo                                                                            | Esperado                                                            |
| --- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| A1  | No Passo 4 (e em Configurações › Catraca), clique em "Baixar agente".            | Baixa `GymOS-Agente-Instalador_<endereço>.exe`.                     |
| A2  | Abra o instalador. Anote o que o SmartScreen e o antivírus mostram.              | Instala; o endereço da academia já vem preenchido e correto.        |
| A3  | Digite o código de pareamento do painel e conclua.                               | Sem erro; o painel mostra "Conectado" em até 30 s.                  |
| A4  | `Get-CimInstance Win32_Service -Filter "Name='GymOSAgente'"`                     | `Auto`, `Running`, conta `NT SERVICE\GymOSAgente`.                  |
| A5  | Reinicie o computador e **não** faça login. Confira no painel.                   | O agente fica online.                                               |
| A6  | Encerre `gymos-agente.exe` pelo Gerenciador de Tarefas.                          | Volta sozinho em até 1 min.                                         |
| A7  | Com um usuário **sem** administrador, tente abrir `C:\ProgramData\GymOS\agente`. | Acesso negado.                                                      |
| A8  | Pareie de novo pelo atalho do menu Iniciar ("Executar como administrador").      | "Agente pareado"; o agente volta online sem reiniciar o computador. |

## B. Operação offline

| #   | Passo                                               | Esperado                                                      |
| --- | --------------------------------------------------- | ------------------------------------------------------------- |
| B1  | Tire a internet (não a rede da catraca) por 10 min. | O serviço continua rodando; o painel mostra o agente offline. |
| B2  | Reconecte.                                          | Os acessos do período aparecem no painel, sem repetição.      |
| B3  | Reinicie o computador sem internet.                 | O serviço sobe e segue decidindo pelo cache.                  |

## C. Equipamento (quando houver o adapter do fabricante)

| #   | Passo                                                          | Esperado                                                             |
| --- | -------------------------------------------------------------- | -------------------------------------------------------------------- |
| C1  | "Testar conexão" no painel.                                    | Confirma em até 30 s; com o cabo da catraca solto, falha com motivo. |
| C2  | Cadastre face e digital de um aluno com consentimento.         | O template fica no equipamento; o painel mostra o cadastro.          |
| C3  | Aluno em dia e aluno em atraso, na entrada e na saída.         | Libera o em dia, nega o em atraso e nunca barra a saída.             |
| C4  | QR do app, e o mesmo QR de novo.                               | Libera uma vez; nega a repetição.                                    |
| C5  | Repita C3 e C4 sem internet. Meça o tempo até a catraca abrir. | Mesmo resultado, em menos de 1 s.                                    |
| C6  | Desligue e religue só a catraca.                               | O agente reconecta sozinho e o painel registra a queda e a volta.    |

## D. Atualização e desinstalação

| #   | Passo                                                             | Esperado                                                                   |
| --- | ----------------------------------------------------------------- | -------------------------------------------------------------------------- |
| D1  | Publique uma versão maior em staging e espere (até 1 h e 15 min). | O agente passa à versão nova sozinho; o painel mostra a versão.            |
| D2  | Repita D1 desligando o computador durante a troca (veja o log).   | Ao religar, em até 15 min o agente está no ar na versão antiga ou na nova. |
| D3  | Anote quanto tempo a catraca ficou sem agente durante a troca.    | Menos de 1 min; o que o equipamento faz nesse intervalo está documentado.  |
| D4  | Desinstale por "Aplicativos" do Windows.                          | Somem serviço, tarefa, pasta do programa e `C:\ProgramData\GymOS\agente`.  |
| D5  | Revogue o agente no painel.                                       | A credencial antiga deixa de valer.                                        |

## Registro

| Data | Windows e antivírus | Equipamento | Versões (de → para) | Passos que falharam | Quem testou |
| ---- | ------------------- | ----------- | ------------------- | ------------------- | ----------- |
|      |                     |             |                     |                     |             |
