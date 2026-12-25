# Baut die Mini-Testmod tools/testmod (>350 Bytes, 1:1-SHA256) mit einem JDK (javac + jar).
# Aufruf:  .\build.ps1 -Jdk "C:\Pfad\zum\jdk-21"
param([string]$Jdk = $env:JAVA_HOME)
$ErrorActionPreference = 'Stop'
if (-not $Jdk) { throw 'JDK-Pfad fehlt (-Jdk)' }
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$out = Join-Path $root 'build'
Remove-Item -Recurse -Force $out -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path (Join-Path $out 'classes') | Out-Null

# Fabric-API-Client-Entrypoint-Stub (nur für die Kompilierung – zur Laufzeit stellt Fabric die Klasse)
$stubDir = Join-Path $out 'src\net\fabricmc\api'
New-Item -ItemType Directory -Force -Path $stubDir | Out-Null
Set-Content -Path (Join-Path $stubDir 'ClientModInitializer.java') -Encoding ASCII `
  -Value 'package net.fabricmc.api; public interface ClientModInitializer { void onInitializeClient(); }'

# Ressourcen + Quellen einsammeln
$srcs = @((Join-Path $stubDir 'ClientModInitializer.java'), (Join-Path $root 'src\main\java\lagon\testmod\LagonTestMod.java'))
& (Join-Path $Jdk 'bin\javac.exe') -encoding UTF-8 -d (Join-Path $out 'classes') @srcs
if ($LASTEXITCODE -ne 0) { throw 'javac fehlgeschlagen' }

# Stub-Klassen und Java-Quellen nicht ins Jar, nur echte Klassen + Ressourcen
$fabricPkg = Join-Path $out 'classes\net\fabricmc'
if (Test-Path $fabricPkg) { Remove-Item -Recurse -Force $fabricPkg }
Copy-Item (Join-Path $root 'src\main\resources\fabric.mod.json') (Join-Path $out 'classes') -Force
Copy-Item (Join-Path $root 'src\main\resources\lagontest.mixins.json') (Join-Path $out 'classes') -Force
New-Item -ItemType Directory -Force -Path (Join-Path $out 'classes\assets\lagontest\lang') | Out-Null
Copy-Item (Join-Path $root 'src\main\resources\assets\lagontest\lang\en_us.json') (Join-Path $out 'classes\assets\lagontest\lang') -Force

$jar = Join-Path $root 'lagon-testmod-1.0.0.jar'
Remove-Item -Force $jar -ErrorAction SilentlyContinue
& (Join-Path $Jdk 'bin\jar.exe') --create --file $jar -C (Join-Path $out 'classes') .
if ($LASTEXITCODE -ne 0) { throw 'jar fehlgeschlagen' }
Get-Item $jar | Select-Object FullName, Length
