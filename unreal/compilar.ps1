# Compila o Tour virtual com o Unreal Engine 5.9 para o navegador. Rode no PowerShell do Windows, nesta pasta:
#   .\compilar.ps1 -Unreal "C:\Program Files\Epic Games\UE_5.9" -Repositorio "C:\projetos\ifc-tour-unreal"
param([Parameter(Mandatory)][string]$Unreal, [Parameter(Mandatory)][string]$Repositorio)
$ErrorActionPreference = "Stop"
$projeto = Join-Path $PSScriptRoot "TourVirtual.uproject"; $saida = Join-Path $PSScriptRoot "Pacote"
function Passo($texto, [scriptblock]$acao) { Write-Host "`n== $texto" -ForegroundColor Cyan; & $acao; if ($LASTEXITCODE -ne 0) { throw "$texto falhou (código $LASTEXITCODE)." } }
$uat = Join-Path $Unreal "Engine\Build\BatchFiles\RunUAT.bat"; if (!(Test-Path $uat)) { throw "Não achei o Unreal em $Unreal." }
Passo "Conferir o Emscripten 6.0.10" { & $uat Turnkey -command=VerifySdk -platform=Wasm -unattended }
Passo "Compilar para o editor" { & (Join-Path $Unreal "Engine\Build\BatchFiles\Build.bat") TourVirtualEditor Win64 Development "-Project=$projeto" -WaitMutex }
Passo "Criar materiais e mapa" { & (Join-Path $Unreal "Engine\Binaries\Win64\UnrealEditor-Cmd.exe") $projeto -run=pythonscript "-script=$(Join-Path $PSScriptRoot 'Scripts\criar_conteudo.py')" -unattended -nosplash }
Passo "Gerar a versão para o navegador" { & $uat BuildCookRun "-project=$projeto" -platform=Wasm -clientconfig=Shipping -build -cook -stage -pak -iostore -package -archive "-archivedirectory=$saida" -unattended }
Passo "Preparar o repositório" { & node (Join-Path $PSScriptRoot "web\publicar.mjs") (Join-Path $saida "Wasm") $Repositorio }
Write-Host "`nPronto. Em ${Repositorio}: git add -A; git commit -m `"Motor Unreal`"; git push" -ForegroundColor Green
