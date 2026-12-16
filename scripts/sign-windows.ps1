param(
  [Parameter(Mandatory)][ValidateSet('App','Installer')][string]$Stage,
  [Parameter(Mandatory)][ValidatePattern('^[A-Fa-f0-9]{40}$')][string]$Thumbprint
)
$ErrorActionPreference = 'Stop'
$target = if ($Stage -eq 'App') {'Forja-win32-x64/Forja.exe'} else {'Forja-Windows-x64.exe'}
$file = (Resolve-Path (Join-Path $PSScriptRoot "../dist/desktop/$target")).Path
& signtool.exe sign /sha1 $Thumbprint /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 $file
if ($LASTEXITCODE -ne 0) { throw 'Falha na assinatura' }
& signtool.exe verify /pa $file
if ($LASTEXITCODE -ne 0) { throw 'Falha na verificação' }
