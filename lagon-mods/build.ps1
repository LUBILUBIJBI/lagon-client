# Baut die Lagon-Mods ohne Gradle/Maven.
# Mixin-, Fabric-Loader-, LWJGL-, JOML- und Minecraft-Client-Klassen kommen aus dem
# Launcher-/Spielordner (%APPDATA%\.lagon).
#
# Targets:
#   26.4.1 / 26.3        -> offizielle (deobfuskierte) Mojang-Namen, GuiGraphicsExtractor
#   1.21.11              -> Legacy-Overlay (GuiGraphics + KeyEvent), Java 21
#   1.20.1               -> Legacy-Overlay (GuiGraphics + klassische Events), Java 17
#
# Aufruf:  .\build.ps1 -Jdk "C:\Pfad\jdk-25" -McJar "...\versions\1.20.1\1.20.1.jar" -Out "...\lagon-mods-1.20.1.jar"
param(
  [string]$Jdk = $env:JAVA_HOME,
  [string]$LibDir = (Join-Path $env:APPDATA '.lagon\libraries'),
  [string]$McJar = (Join-Path $env:APPDATA '.lagon\versions\26.4.1\26.4.1.jar'),
  [string]$Out = (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) '..\launcher\assets\lagon-mods\lagon-mods.jar'),
  [string]$FabricDep = ''
)
$ErrorActionPreference = 'Stop'
if (-not $Jdk) { throw 'JDK path missing (-Jdk)' }
if (-not (Test-Path -LiteralPath $McJar)) { throw "Minecraft client jar not found: $McJar" }
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$build = Join-Path $root 'build'
$classes = Join-Path $build 'classes'
Remove-Item -Recurse -Force $build -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $classes | Out-Null

$patterns = @(
  'sponge-mixin-*.jar', 'fabric-loader-*.jar',
  'asm-*.jar', 'asm-tree-*.jar', 'asm-analysis-*.jar', 'asm-commons-*.jar', 'asm-util-*.jar',
  'lwjgl-*.jar', 'joml-*.jar', 'brigadier-*.jar', 'jspecify-*.jar', 'fastutil-*.jar',
  'datafixerupper-*.jar', 'guava-*.jar', 'gson-*.jar', 'slf4j-*.jar', 'log4j-*.jar', 'netty-*.jar'
)
$jars = [System.Collections.Generic.List[string]]::new()
foreach ($pattern in $patterns) {
  $hits = Get-ChildItem -Path $LibDir -Recurse -Filter $pattern -ErrorAction SilentlyContinue | Sort-Object FullName -Descending
  $preferred = $hits | Where-Object { $_.Name -like 'lwjgl-3.4.3-mojang.jar' } | Select-Object -First 1
  if (-not $preferred) { $preferred = $hits | Where-Object { $_.Name -notlike 'lwjgl-*' } | Select-Object -First 1 }
  if (-not $preferred) { $preferred = $hits | Select-Object -First 1 }
  if ($preferred -and -not $jars.Contains($preferred.FullName)) { $jars.Add($preferred.FullName) }
}
if (-not ($jars | Where-Object { $_ -like '*sponge-mixin*' })) { throw "sponge-mixin not found under $LibDir" }
if (-not ($jars | Where-Object { $_ -like '*fabric-loader*' })) { throw "fabric-loader not found under $LibDir" }
if (-not ($jars | Where-Object { $_ -like '*joml-*' })) { throw "joml not found under $LibDir" }
$jars.Add((Resolve-Path -LiteralPath $McJar).Path)
$cp = ($jars -join ';')
Write-Host "Classpath ($($jars.Count) jars incl. Minecraft client jar)"

$mcId = (Split-Path -Leaf $McJar) -replace '\.jar$', ''
$legacyTarget = ''
if ($mcId -like '1.21.11*') { $legacyTarget = '1.21.11' }
elseif ($mcId -like '1.20.1*') { $legacyTarget = '1.20.1' }

$srcs = @(Get-ChildItem -Path (Join-Path $root 'src\main\java') -Recurse -Filter '*.java' | ForEach-Object { $_.FullName })
if ($legacyTarget) {
  $srcs = @($srcs | Where-Object {
    $_ -notmatch '\\mixin\\' -and $_ -notmatch '\\LagonGraphics\.java$' -and $_ -notmatch '\\LagonCompat\.java$' -and $_ -notmatch '\\LagonClickGui\.java$' -and $_ -notmatch '\\LagonSkin\.java$'
  })
  $legacyJava = Join-Path $root "src\$legacyTarget\java"
  $srcs += @(Get-ChildItem -Path $legacyJava -Recurse -Filter '*.java' | ForEach-Object { $_.FullName })
  $srcs += (Join-Path $root 'src\legacy\java\lagon\mods\LagonGraphics.java')
  Write-Host "$legacyTarget build: legacy overlay active"
} elseif ($mcId -like '26.3*') {
  $srcs = @($srcs | Where-Object { $_ -notmatch '\\mixin\\HudMixin\.java$' -and $_ -notmatch '\\mixin\\FogRendererMixin\.java$' })
  $overlay = Join-Path $root 'src\26.3\java\lagon\mods\mixin\HudMixin.java'
  if (-not (Test-Path -LiteralPath $overlay)) { throw "26.3 overlay missing: $overlay" }
  $srcs += $overlay
  $overlayFog = Join-Path $root 'src\26.3\java\lagon\mods\mixin\FogRendererMixin.java'
  if (-not (Test-Path -LiteralPath $overlayFog)) { throw "26.3 overlay missing: $overlayFog" }
  $srcs += $overlayFog
  Write-Host '26.3 build: HudMixin + FogRendererMixin overlays active'
}

$javaVer = if ($legacyTarget -eq '1.20.1') { '17' } else { '21' }
& (Join-Path $Jdk 'bin\javac.exe') -encoding UTF-8 -source $javaVer -target $javaVer -nowarn -proc:none -cp $cp -d $classes @srcs
if ($LASTEXITCODE -ne 0) { throw 'javac failed' }

Copy-Item (Join-Path $root 'src\main\resources\fabric.mod.json') $classes -Force
$mixinsSrc = Join-Path $root 'src\main\resources\lagonmods.mixins.json'
if ($legacyTarget) {
  $legacyMixins = Join-Path $root "src\$legacyTarget\resources\lagonmods.mixins.json"
  if (Test-Path -LiteralPath $legacyMixins) { $mixinsSrc = $legacyMixins }
}
Copy-Item $mixinsSrc (Join-Path $classes 'lagonmods.mixins.json') -Force

$fmj = Join-Path $classes 'fabric.mod.json'
$fmjText = [System.IO.File]::ReadAllText($fmj, [System.Text.Encoding]::UTF8)
if ($legacyTarget) {
  $dep = if ($legacyTarget -eq '1.20.1') { '1.20.1' } elseif ($FabricDep) { $FabricDep } else { '1.21.11' }
  $fmjText = $fmjText.Replace('"minecraft": ">=26.4.1"', '"minecraft": "' + $dep + '"')
  if ($legacyTarget -eq '1.20.1') {
    $fmjText = $fmjText.Replace('"java": ">=21"', '"java": ">=17"')
  }
} else {
  $dep = if ($FabricDep) { $FabricDep } elseif ($mcId -like '26.3*') { '>=26.3' } else { '>=26.4.1' }
  $fmjText = $fmjText.Replace('"minecraft": ">=26.4.1"', '"minecraft": "' + $dep + '"')
}
[System.IO.File]::WriteAllText($fmj, $fmjText, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "Minecraft dependency: $dep (Java $javaVer)"

$outFull = [System.IO.Path]::GetFullPath($Out)
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $outFull) | Out-Null
Remove-Item -Force $outFull -ErrorAction SilentlyContinue
& (Join-Path $Jdk 'bin\jar.exe') --create --file $outFull -C $classes .
if ($LASTEXITCODE -ne 0) { throw 'jar failed' }
Get-Item $outFull | Select-Object FullName, Length
