; Instalador do agente da catraca (T24b), Inno Setup 6. Compilado por tools/agente/empacotar.mjs, que
; passa Versao, Executavel e PastaDoServico. Instalação silenciosa:
;   GymOS-Agente-Instalador.exe /VERYSILENT /SUPPRESSMSGBOXES [/ENDERECO=https://... /CODIGO=ABC123]

[Setup]
AppId={{9B1F4E2A-6C3D-4F71-A5E8-2D0C7B94E613}
AppName=GymOS - Agente da catraca
AppVersion={#Versao}
AppPublisher=GymOS
; Sempre em Arquivos de Programas: o atualizador roda como sistema, e a pasta não pode ser gravável.
DefaultDirName={autopf}\GymOS Agente
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputBaseFilename=GymOS-Agente-Instalador
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "ptbr"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Files]
Source: "{#Executavel}"; DestDir: "{app}"; DestName: "gymos-agente.exe"; Flags: ignoreversion
Source: "{#PastaDoServico}\GymOSAgente.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#PastaDoServico}\GymOSAgente.xml"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
; Clique com o botão direito e "Executar como administrador".
Name: "{autoprograms}\GymOS - Parear o agente da catraca"; Filename: "{app}\gymos-agente.exe"; Parameters: "parear --servico --aguardar"

[UninstallRun]
; Remove o serviço, a tarefa de atualização e a pasta de dados (credencial, cache e fila).
Filename: "{app}\gymos-agente.exe"; Parameters: "desinstalar"; Flags: runhidden waituntilterminated; RunOnceId: "RemoverServico"

[Code]
var
  Pareamento: TInputQueryWizardPage;

{ O painel baixa o arquivo como GymOS-Agente-Instalador_<endereço da academia>.exe. }
function EnderecoDoNomeDoArquivo: String;
var
  Nome: String;
  Posicao, I: Integer;
begin
  Result := '';
  Nome := ChangeFileExt(ExtractFileName(ExpandConstant('{srcexe}')), '');
  Posicao := Pos('_', Nome);
  if Posicao = 0 then
    exit;
  Nome := Lowercase(Copy(Nome, Posicao + 1, Length(Nome)));
  { O navegador acrescenta " (1)" a um download repetido. }
  I := 1;
  while (I <= Length(Nome)) and (Pos(Nome[I], 'abcdefghijklmnopqrstuvwxyz0123456789.-') > 0) do
    I := I + 1;
  Nome := Copy(Nome, 1, I - 1);
  if Pos('.', Nome) > 0 then
    Result := 'https://' + Nome;
end;

function SoCom(const Texto, Permitidos: String): Boolean;
var
  I: Integer;
begin
  Result := True;
  for I := 1 to Length(Texto) do
    if Pos(Lowercase(Texto[I]), Permitidos) = 0 then
      Result := False;
end;

{ Os dois valores vão para uma linha de comando: só passam os caracteres de um código e de um endereço. }
function PareamentoValido(const Endereco, Codigo: String): Boolean;
begin
  Result := (Endereco <> '') and
    SoCom(Endereco, 'abcdefghijklmnopqrstuvwxyz0123456789.-:/') and
    SoCom(Codigo, 'abcdefghijklmnopqrstuvwxyz0123456789-');
end;

procedure InitializeWizard;
begin
  Pareamento := CreateInputQueryPage(wpSelectDir, 'Pareamento',
    'Ligue este computador à sua academia',
    'No painel, em Primeiros passos ou Configurações, pegue o código de pareamento. ' +
    'Deixe o código em branco para parear depois.');
  Pareamento.Add('Endereço da academia:', False);
  Pareamento.Add('Código de pareamento:', False);
  Pareamento.Values[0] := ExpandConstant('{param:ENDERECO|}');
  if Pareamento.Values[0] = '' then
    Pareamento.Values[0] := EnderecoDoNomeDoArquivo;
  Pareamento.Values[1] := ExpandConstant('{param:CODIGO|}');
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if (CurPageID = Pareamento.ID) and (Trim(Pareamento.Values[1]) <> '') and
    not PareamentoValido(Trim(Pareamento.Values[0]), Trim(Pareamento.Values[1])) then
  begin
    MsgBox('Confira o endereço da academia e o código.', mbError, MB_OK);
    Result := False;
  end;
end;

{ Numa reinstalação, o serviço precisa parar para os arquivos serem trocados. }
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Retorno: Integer;
begin
  Result := '';
  Exec(ExpandConstant('{sys}\net.exe'), 'stop GymOSAgente', '', SW_HIDE, ewWaitUntilTerminated, Retorno);
end;

function RodarAgente(const Parametros: String): Boolean;
var
  Retorno: Integer;
begin
  Result := Exec(ExpandConstant('{app}\gymos-agente.exe'), Parametros, '', SW_HIDE,
    ewWaitUntilTerminated, Retorno) and (Retorno = 0);
end;

var
  FalhaNaInstalacao: Boolean;

procedure CurStepChanged(CurStep: TSetupStep);
var
  Endereco, Codigo: String;
begin
  if CurStep <> ssPostInstall then
    exit;
  if not RodarAgente('instalar') then
  begin
    FalhaNaInstalacao := True;
    SuppressibleMsgBox('Não foi possível registrar o serviço do agente. Reinicie o computador e ' +
      'instale de novo.', mbCriticalError, MB_OK, IDOK);
    exit;
  end;
  Endereco := Trim(Pareamento.Values[0]);
  Codigo := Trim(Pareamento.Values[1]);
  if (Codigo <> '') and not (PareamentoValido(Endereco, Codigo) and
    RodarAgente('parear ' + Codigo + ' --servico --api ' + Endereco)) then
    SuppressibleMsgBox('O agente foi instalado, mas o pareamento falhou. Gere um novo código no ' +
      'painel e use "GymOS - Parear o agente da catraca" no menu Iniciar, como administrador.',
      mbError, MB_OK, IDOK);
end;

function GetCustomSetupExitCode: Integer;
begin
  Result := 0;
  if FalhaNaInstalacao then
    Result := 1;
end;
