# Baut die Lagon-Mods (Zoom, Fullbright + Lagon-Menü im Spiel) mit einem JDK 21 – ohne Gradle/Maven.
# Mixin-, Fabric-Loader-, LWJGL-, JOML- und Minecraft-Client-Klassen kommen aus dem
# Launcher-/Spielordner (%APPDATA%\.lagon). Die Minecraft-Jar wird nur zum Kompilieren
# benutzt und nicht mit ins Mod-Jar gepackt (26.4.1 ist deobfuskiert -> Mojang-Namen).
#
# Aufruf:  .\build.ps1 -Jdk "C:\Pfad\jdk-21" -LibDir "$env:APPDATA\.lagon\libraries" -McJar "$env:APPDATA\.lagon\versions\26.4.1\26.4.1.jar" -Out "..\launcher\assets\lagon-mods\lagon-mods.jar"
param(
  [string]$Jdk = $env:JAVA_HOME,
  [string]$LibDir = (Join-Path $env:APPDATA '.lagon\libraries'),
  [string]$McJar = (Join-Path $env:APPDATA '.lagon\versions\26.4.1\26.4.1.jar'),
  [string]$Out = (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) '..\launcher\assets\lagon-mods\lagon-mods.jar')
)
$ErrorActionPreference = 'Stop'
if (-not $Jdk) { throw 'JDK-Pfad fehlt (-Jdk)' }
if (-not (Test-Path -LiteralPath $McJar)) { throw "Minecraft-Client-Jar nicht gefunden: $McJar (Launcher einmal 26.4.1 installieren lassen oder -McJar setzen)." }
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$build = Join-Path $root 'build'
$classes = Join-Path $build 'classes'
Remove-Item -Recurse -Force $build -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $classes | Out-Null

$patterns = @(
  'sponge-mixin-*.jar', 'fabric-loader-*.jar',
  'asm-*.jar', 'asm-tree-*.jar', 'asm-analysis-*.jar', 'asm-commons-*.jar', 'asm-util-*.jar',
  'lwjgl-3.4.3-mojang.jar', 'joml-*.jar', 'brigadier-*.jar', 'jspecify-*.jar', 'fastutil-*.jar'
)
$jars = [System.Collections.Generic.List[string]]::new()
foreach ($pattern in $patterns) {
  $hit = Get-ChildItem -Path $LibDir -Recurse -Filter $pattern -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
  if ($hit -and -not $jars.Contains($hit.FullName)) { $jars.Add($hit.FullName) }
}
if (-not ($jars | Where-Object { $_ -like '*sponge-mixin*' })) { throw "sponge-mixin nicht gefunden unter $LibDir (Launcher einmal eine Fabric-Version installieren lassen)." }
if (-not ($jars | Where-Object { $_ -like '*fabric-loader*' })) { throw "fabric-loader nicht gefunden unter $LibDir." }
if (-not ($jars | Where-Object { $_ -like '*joml-*' })) { throw "joml nicht gefunden unter $LibDir." }
$jars.Add((Resolve-Path -LiteralPath $McJar).Path)
$cp = ($jars -join ';')
Write-Host "Classpath ($($jars.Count) Jars, inkl. Minecraft-Client-Jar)"

$srcs = Get-ChildItem -Path (Join-Path $root 'src\main\java') -Recurse -Filter '*.java' | ForEach-Object { $_.FullName }
# -proc:none: Mixin-APT braucht den vollständigen Fabric-Kontext – das Jar wird direkt gebaut
& (Join-Path $Jdk 'bin\javac.exe') -encoding UTF-8 -source 21 -target 21 -nowarn -proc:none -cp $cp -d $classes @srcs
if ($LASTEXITCODE -ne 0) { throw 'javac fehlgeschlagen' }

Copy-Item (Join-Path $root 'src\main\resources\fabric.mod.json') $classes -Force
Copy-Item (Join-Path $root 'src\main\resources\lagonmods.mixins.json') $classes -Force

$outFull = [System.IO.Path]::GetFullPath($Out)
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $outFull) | Out-Null
Remove-Item -Force $outFull -ErrorAction SilentlyContinue
& (Join-Path $Jdk 'bin\jar.exe') --create --file $outFull -C $classes .
if ($LASTEXITCODE -ne 0) { throw 'jar fehlgeschlagen' }
Get-Item $outFull | Select-Object FullName, Length
