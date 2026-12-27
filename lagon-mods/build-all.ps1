# Baut ALLE Lagon-Mods-Versionen in einem Lauf, damit kein Jar veraltet zurueckbleibt:
#   - 26.4 / 26.4.1 -> lagon-mods.jar            (Minecraft >=26.4)
#   - 26.3          -> lagon-mods-26.3.jar       (Minecraft >=26.3)
#   - 1.21.11       -> lagon-mods-1.21.11.jar    (offiziell -> Intermediary remappt)
#
# Aufruf:
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\lagon-mods\build-all.ps1 `
#     -Jdk "C:\Users\...\temurin-25.0.4"
#
# Fuer 1.21.11 werden die gemappte Client-Jar (offizielle Namen) sowie die
# official->intermediary-Mapping-Datei und tiny-remapper erwartet. Standardpfade
# liegen unter %TEMP%\opencode (wie beim bisherigen Build-Workflow).
param(
  [string]$Jdk = $env:JAVA_HOME,
  [string]$McRoot = (Join-Path $env:APPDATA '.lagon\versions'),
  [string]$OutDir = (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) '..\launcher\assets\lagon-mods'),
  [string]$WorkDir = (Join-Path $env:TEMP 'opencode'),
  [string]$MappedJar121 = (Join-Path $env:TEMP 'opencode\mapped\1.21.11\1.21.11.jar'),
  [string]$Mapping121 = (Join-Path $env:TEMP 'opencode\official-intermediary-1.21.11.tiny'),
  [string]$RemapperJar = (Join-Path $env:TEMP 'opencode\tiny-remapper-fat.jar')
)
$ErrorActionPreference = 'Stop'
$buildScript = Join-Path $PSScriptRoot 'build.ps1'
if (-not $Jdk) {
  $candidates = @(
    'C:\Users\leopo\.jdks\temurin-25.0.4',
    (Join-Path $env:USERPROFILE '.jdks\temurin-25.0.4')
  )
  foreach ($c in $candidates) { if (Test-Path -LiteralPath (Join-Path $c 'bin\javac.exe')) { $Jdk = $c; break } }
}
if (-not $Jdk -or -not (Test-Path -LiteralPath (Join-Path $Jdk 'bin\javac.exe'))) { throw 'JDK nicht gefunden (-Jdk angeben)' }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null
$OutDir = [System.IO.Path]::GetFullPath($OutDir)

function Build-Version([string]$Label, [string]$McJar, [string]$OutFile, [string]$FabricDep) {
  if (-not (Test-Path -LiteralPath $McJar)) { throw "Minecraft-Client-Jar fehlt ($Label): $McJar" }
  Write-Host "===== Baue $Label -> $(Split-Path -Leaf $OutFile)"
  & $buildScript -Jdk $Jdk -McJar $McJar -Out $OutFile -FabricDep $FabricDep
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $OutFile)) { throw "Build fehlgeschlagen: $Label" }
}

# 1) 26.4 + 26.4.1 (ein Jar, Abhaengigkeit >=26.4)
$jar2641 = Join-Path $McRoot '26.4.1\26.4.1.jar'
if (-not (Test-Path -LiteralPath $jar2641)) { $jar2641 = Join-Path $McRoot '26.4\26.4.jar' }
Build-Version '26.4 / 26.4.1' $jar2641 (Join-Path $OutDir 'lagon-mods.jar') '>=26.4'

# 2) 26.3
Build-Version '26.3' (Join-Path $McRoot '26.3\26.3.jar') (Join-Path $OutDir 'lagon-mods-26.3.jar') '>=26.3'

# 3) 1.21.11: gegen gemappte Jar kompilieren, danach offiziell -> Intermediary remappen
if (-not (Test-Path -LiteralPath $MappedJar121)) { throw "Gemappte 1.21.11-Jar fehlt: $MappedJar121" }
if (-not (Test-Path -LiteralPath $Mapping121)) { throw "1.21.11-Mapping fehlt: $Mapping121" }
if (-not (Test-Path -LiteralPath $RemapperJar)) { throw "tiny-remapper fehlt: $RemapperJar" }
$raw121 = Join-Path $WorkDir 'lagon-mods-1.21.11-raw.jar'
$final121 = Join-Path $OutDir 'lagon-mods-1.21.11.jar'
Build-Version '1.21.11 (compile)' $MappedJar121 $raw121 '1.21.11'

$remapClasses = Join-Path $WorkDir 'remap-classes'
$remapMain = Join-Path $WorkDir 'RemapMod.java'
if (-not (Test-Path -LiteralPath $remapMain)) { throw "RemapMod.java fehlt: $remapMain" }
if (-not (Test-Path -LiteralPath (Join-Path $remapClasses 'RemapMod.class'))) {
  New-Item -ItemType Directory -Force -Path $remapClasses | Out-Null
  $oldEap = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & (Join-Path $Jdk 'bin\javac.exe') -nowarn -Xlint:none -cp $RemapperJar -d $remapClasses $remapMain 2>$null
  $remapCompileCode = $LASTEXITCODE
  $ErrorActionPreference = $oldEap
  if ($remapCompileCode -ne 0) { throw 'RemapMod.java konnte nicht kompiliert werden' }
}
$remapped = Join-Path $WorkDir 'lagon-mods-1.21.11-remapped-new.jar'
Remove-Item -Force $remapped -ErrorAction SilentlyContinue
& (Join-Path $Jdk 'bin\java.exe') -cp "$RemapperJar;$remapClasses" RemapMod $raw121 $remapped $Mapping121 official intermediary $MappedJar121
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $remapped)) { throw '1.21.11-Remap fehlgeschlagen' }
Copy-Item -LiteralPath $remapped -Destination $final121 -Force

Write-Host ''
Write-Host 'Fertig gebaut:'
Get-ChildItem -LiteralPath $OutDir -Filter 'lagon-mods*.jar' | Sort-Object Name | ForEach-Object {
  Write-Host ("  {0,-24} {1,8:N0} Bytes  {2}" -f $_.Name, $_.Length, $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm'))
}
