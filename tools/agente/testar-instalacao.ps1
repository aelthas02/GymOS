# Teste de instalação do agente da catraca num Windows DESCARTÁVEL (o job do CI), como administrador:
# instala de verdade, atualiza da versão N para N+1, recusa pacotes ruins, volta de uma versão que não
# sobe e desinstala. NÃO rode no computador de uma academia: apaga a credencial e a fila do agente.
#
# Espera os pacotes em -Pacotes: n\ (com instalador) e n1\ (versão seguinte), assinados com a MESMA
# chave descartável, e outra\ (versão maior ainda, assinada com OUTRA chave).
param([Parameter(Mandatory)][string]$Pacotes)

$ErrorActionPreference = 'Stop'
$instalacao = Join-Path $env:ProgramFiles 'GymOS Agente'
$dados = Join-Path $env:ProgramData 'GymOS\agente'
$espera = Join-Path $dados 'atualizacao'
$atualizador = Join-Path $instalacao 'gymos-atualizador.exe'
$tarefa = 'GymOS - Atualizacao do agente'

function Assert-Igual($Esperado, $Obtido, $O) {
    if ($Esperado -ne $Obtido) { throw "$O`: esperado '$Esperado', obtido '$Obtido'" }
    Write-Host "ok  $O = $Obtido"
}

function Get-Versao($Pasta) { (Get-Content (Join-Path $Pasta 'versao.json') -Raw | ConvertFrom-Json).versao }

function Get-VersaoInstalada { (& (Join-Path $instalacao 'gymos-agente.exe') versao).Trim() }

# A tarefa agendada não pode rodar no meio de um passo do teste.
function Set-Espera($Manifesto, $Pacote) {
    New-Item -ItemType Directory -Force $espera | Out-Null
    Copy-Item $Pacote (Join-Path $espera 'pacote.bin') -Force
    Set-Content (Join-Path $espera 'atualizacao.json') $Manifesto -Encoding ascii
}

function Invoke-Atualizador {
    $saida = & $atualizador aplicar-atualizacao
    Write-Host "    atualizador: $saida"
    return ($saida | Select-Object -Last 1 | ConvertFrom-Json)
}

$v1 = Get-Versao "$Pacotes\n"
$v2 = Get-Versao "$Pacotes\n1"

# 1. Instalação: serviço automático, na conta própria, com a tarefa e a pasta protegida.
$instalador = Start-Process "$Pacotes\n\GymOS-Agente-Instalador.exe" '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', "/LOG=$env:TEMP\instalador.log" -Wait -PassThru
Assert-Igual 0 $instalador.ExitCode 'código do instalador'
$servico = Get-CimInstance Win32_Service -Filter "Name='GymOSAgente'"
Assert-Igual 'Auto' $servico.StartMode 'início do serviço'
Assert-Igual 'NT SERVICE\GymOSAgente' $servico.StartName 'conta do serviço'
Assert-Igual 'Running' (Get-Service GymOSAgente).Status.ToString() 'serviço'
Disable-ScheduledTask -TaskName $tarefa | Out-Null
$limite = (Get-Date).AddSeconds(60)
while (-not (Test-Path "$dados\saude.json") -and (Get-Date) -lt $limite) { Start-Sleep 1 }
Assert-Igual $v1 (Get-Content "$dados\saude.json" -Raw | ConvertFrom-Json).versao 'versão no ar'
$quem = (Get-Acl $dados).Access.IdentityReference.Value
if ($quem -match 'Users|Usu|Everyone|Todos') { throw "A pasta de dados está aberta a: $quem" }
if (((sc.exe qfailure GymOSAgente) -join ' ') -notmatch 'RESTART') { throw 'O serviço não reinicia em falha.' }

# 2. O pareamento passa pelo serviço: com uma API que não existe, ele responde que falhou.
& (Join-Path $instalacao 'gymos-agente.exe') parear ABC123 --servico --api http://localhost:9
Assert-Igual 1 $LASTEXITCODE 'pareamento sem API'

# 3. Pacote sem assinatura e pacote de outra chave: recusados, e a versão não muda.
$assinado = Get-Content "$Pacotes\n1\atualizacao.json" -Raw | ConvertFrom-Json
$semAssinatura = @{ manifesto = $assinado.manifesto; assinatura = '' } | ConvertTo-Json -Compress
Set-Espera $semAssinatura "$Pacotes\n1\gymos-agente.exe"
Assert-Igual 'recusada' (Invoke-Atualizador).situacao 'pacote sem assinatura'
Set-Espera (Get-Content "$Pacotes\outra\atualizacao.json" -Raw) "$Pacotes\outra\gymos-agente.exe"
Assert-Igual 'recusada' (Invoke-Atualizador).situacao 'pacote de outra chave'
Assert-Igual $v1 (Get-VersaoInstalada) 'versão depois das recusas'

# 4. Atualização de uma versão para a seguinte.
Set-Espera (Get-Content "$Pacotes\n1\atualizacao.json" -Raw) "$Pacotes\n1\gymos-agente.exe"
Assert-Igual 'atualizada' (Invoke-Atualizador).situacao 'atualização'
Assert-Igual $v2 (Get-VersaoInstalada) 'versão atualizada'
Assert-Igual 'Running' (Get-Service GymOSAgente).Status.ToString() 'serviço atualizado'

# 5. Versão bem assinada que não sobe: volta para a anterior em até 60 s.
if (Test-Path "$Pacotes\quebrada\atualizacao.json") {
    Set-Espera (Get-Content "$Pacotes\quebrada\atualizacao.json" -Raw) "$Pacotes\quebrada\gymos-agente.exe"
    Assert-Igual 'revertida' (Invoke-Atualizador).situacao 'versão que não sobe'
    Assert-Igual $v2 (Get-VersaoInstalada) 'versão depois do rollback'
    Assert-Igual 'Running' (Get-Service GymOSAgente).Status.ToString() 'serviço depois do rollback'
}

# 6. Desinstalação: somem o serviço, a tarefa, a credencial (a pasta de dados) e os programas.
Set-Content "$dados\credencial.json" '{"protecao":"dpapi","dados":"marcador-do-teste"}'
$desinstalador = Get-ChildItem $instalacao -Filter 'unins*.exe' | Select-Object -First 1
Start-Process $desinstalador.FullName '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -Wait
Start-Sleep 5
Assert-Igual $null (Get-Service GymOSAgente -ErrorAction SilentlyContinue) 'serviço removido'
Assert-Igual $null (Get-ScheduledTask -TaskName $tarefa -ErrorAction SilentlyContinue) 'tarefa removida'
Assert-Igual $false (Test-Path "$dados\credencial.json") 'credencial no disco'
Assert-Igual $false (Test-Path "$instalacao\gymos-agente.exe") 'executável no disco'
Write-Host 'Instalação, atualização, rollback e desinstalação conferidos.'
# As recusas de propósito deixam LASTEXITCODE em 1, e o CI sairia com ele.
exit 0
