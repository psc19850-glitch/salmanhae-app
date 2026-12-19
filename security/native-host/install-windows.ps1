# Windows에서 Chrome native messaging 호스트를 등록한다.
# 문서: https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging
#   - 호스트 manifest(JSON)를 만들고
#   - HKCU\Software\Google\Chrome\NativeMessagingHosts\<이름> 의 기본값에 manifest 경로를 넣는다.
# 사용법 (PowerShell):
#   .\install-windows.ps1 -ExtensionId <chrome://extensions 에서 복사한 확장 ID>
param(
  [Parameter(Mandatory = $true)]
  [ValidatePattern('^[a-p]{32}$')]
  [string]$ExtensionId
)

$ErrorActionPreference = 'Stop'
$HostName = 'com.salmanhae.vault_keeper'
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$ManifestPath = Join-Path $Here "$HostName.json"
$BatPath = Join-Path $Here 'host.bat'

$manifest = [ordered]@{
  name            = $HostName
  description     = 'salmanhae vault keeper fill host'
  path            = $BatPath
  type            = 'stdio'
  allowed_origins = @("chrome-extension://$ExtensionId/")
}
# BOM 없는 UTF-8로 저장
$json = $manifest | ConvertTo-Json
[System.IO.File]::WriteAllText($ManifestPath, $json, (New-Object System.Text.UTF8Encoding($false)))

$Key = "HKCU:\Software\Google\Chrome\NativeMessagingHosts\$HostName"
New-Item -Path $Key -Force | Out-Null
Set-Item -Path $Key -Value $ManifestPath

Write-Host "Registered: $Key -> $ManifestPath"
