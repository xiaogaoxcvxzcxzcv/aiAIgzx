param(
  [string]$TargetName = ""
)

$ErrorActionPreference = "Stop"
if ([string]::IsNullOrWhiteSpace($TargetName)) {
  $TargetName = "AI Code Hub " + [string]([char]0x6D4B) + [string]([char]0x8BD5) + [string]([char]0x7AEF)
}

$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$HandoffDir = Join-Path $ProjectRoot "runtime\customer-real-use-handoff-latest"
$PackageInfoPath = Join-Path $HandoffDir "CURRENT-PACKAGE.json"

if (!(Test-Path -LiteralPath $PackageInfoPath)) {
  throw "CURRENT-PACKAGE.json missing. Run scripts\prepare-customer-real-use-handoff.js first."
}

$PackageInfo = Get-Content -LiteralPath $PackageInfoPath -Raw -Encoding UTF8 | ConvertFrom-Json
$PackageFile = Join-Path $HandoffDir $PackageInfo.packageFile
if (!(Test-Path -LiteralPath $PackageFile)) {
  throw "Package missing: $PackageFile"
}

$ActualSha = (Get-FileHash -Algorithm SHA256 -LiteralPath $PackageFile).Hash.ToUpperInvariant()
$ExpectedSha = [string]$PackageInfo.packageSha256
if ($ActualSha -ne $ExpectedSha.ToUpperInvariant()) {
  throw "Package SHA256 mismatch. Expected $ExpectedSha, got $ActualSha"
}

$DesktopDir = [Environment]::GetFolderPath("Desktop")
if ([string]::IsNullOrWhiteSpace($DesktopDir)) {
  throw "Cannot locate Windows Desktop directory."
}

$TargetRoot = Join-Path $ProjectRoot "runtime\desktop-test-entry"
$AppRoot = Join-Path $TargetRoot "app"
$IconPath = Join-Path $TargetRoot "AI-Code-Hub-Test.ico"
$MarkerPath = Join-Path $TargetRoot ".ai-code-hub-test-entry.json"
$ShortcutPath = Join-Path $DesktopDir "$TargetName.lnk"
$OldDesktopRoot = Join-Path $DesktopDir $TargetName

function Assert-ChildPath([string]$Parent, [string]$Child) {
  $parentFull = [IO.Path]::GetFullPath($Parent).TrimEnd('\') + '\'
  $childFull = [IO.Path]::GetFullPath($Child)
  if (!$childFull.StartsWith($parentFull, [StringComparison]::OrdinalIgnoreCase)) {
    throw "Refusing to write outside target root: $Child"
  }
}

if (Test-Path -LiteralPath $OldDesktopRoot) {
  Write-Host "WARN old desktop folder exists, leaving it untouched: $OldDesktopRoot"
}

New-Item -ItemType Directory -Force -Path $TargetRoot | Out-Null
Assert-ChildPath $TargetRoot $AppRoot
if (Test-Path -LiteralPath $AppRoot) {
  Remove-Item -LiteralPath $AppRoot -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $AppRoot | Out-Null
Expand-Archive -LiteralPath $PackageFile -DestinationPath $AppRoot -Force

$ExePath = Join-Path $AppRoot "AI-Toolbox.exe"
if (!(Test-Path -LiteralPath $ExePath)) {
  throw "AI-Toolbox.exe missing after extraction: $ExePath"
}

function Write-TestIcon([string]$IconFilePath) {
  Add-Type -AssemblyName System.Drawing
  $bitmap = New-Object System.Drawing.Bitmap 256, 256
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.Clear([System.Drawing.Color]::Transparent)

  $rect = New-Object System.Drawing.Rectangle 18, 18, 220, 220
  $shapePath = New-Object System.Drawing.Drawing2D.GraphicsPath
  $radius = 48
  $diameter = $radius * 2
  $shapePath.AddArc($rect.X, $rect.Y, $diameter, $diameter, 180, 90)
  $shapePath.AddArc($rect.Right - $diameter, $rect.Y, $diameter, $diameter, 270, 90)
  $shapePath.AddArc($rect.Right - $diameter, $rect.Bottom - $diameter, $diameter, $diameter, 0, 90)
  $shapePath.AddArc($rect.X, $rect.Bottom - $diameter, $diameter, $diameter, 90, 90)
  $shapePath.CloseFigure()

  $brush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
    $rect,
    [System.Drawing.Color]::FromArgb(255, 31, 121, 255),
    [System.Drawing.Color]::FromArgb(255, 31, 202, 151),
    [System.Drawing.Drawing2D.LinearGradientMode]::ForwardDiagonal
  )
  $graphics.FillPath($brush, $shapePath)

  $glowBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(50, 255, 255, 255))
  $graphics.FillEllipse($glowBrush, 42, 36, 132, 132)

  $fontFamily = New-Object System.Drawing.FontFamily "Segoe UI"
  $font = New-Object System.Drawing.Font $fontFamily, 82, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
  $textBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
  $format = New-Object System.Drawing.StringFormat
  $format.Alignment = [System.Drawing.StringAlignment]::Center
  $format.LineAlignment = [System.Drawing.StringAlignment]::Center
  $graphics.DrawString("AI", $font, $textBrush, (New-Object System.Drawing.RectangleF 18, 26, 220, 170), $format)

  $smallFont = New-Object System.Drawing.Font $fontFamily, 20, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
  $graphics.DrawString("CODE HUB", $smallFont, $textBrush, (New-Object System.Drawing.RectangleF 18, 172, 220, 44), $format)

  $borderPen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(120, 255, 255, 255)), 4
  $graphics.DrawPath($borderPen, $shapePath)

  $pngStream = New-Object System.IO.MemoryStream
  $bitmap.Save($pngStream, [System.Drawing.Imaging.ImageFormat]::Png)
  $pngBytes = $pngStream.ToArray()

  $icoStream = New-Object System.IO.MemoryStream
  $writer = New-Object System.IO.BinaryWriter $icoStream
  $writer.Write([UInt16]0)
  $writer.Write([UInt16]1)
  $writer.Write([UInt16]1)
  $writer.Write([Byte]0)
  $writer.Write([Byte]0)
  $writer.Write([Byte]0)
  $writer.Write([Byte]0)
  $writer.Write([UInt16]1)
  $writer.Write([UInt16]32)
  $writer.Write([UInt32]$pngBytes.Length)
  $writer.Write([UInt32]22)
  $writer.Write($pngBytes)
  [IO.File]::WriteAllBytes($IconFilePath, $icoStream.ToArray())

  $writer.Dispose()
  $icoStream.Dispose()
  $pngStream.Dispose()
  $graphics.Dispose()
  $bitmap.Dispose()
  $shapePath.Dispose()
}

Write-TestIcon $IconPath

$Shell = New-Object -ComObject WScript.Shell
$Shortcut = $Shell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = $ExePath
$Shortcut.WorkingDirectory = $AppRoot
$Shortcut.IconLocation = "$IconPath,0"
$Shortcut.Description = "AI Code Hub desktop test entry"
$Shortcut.Save()

$Marker = [ordered]@{
  mode = "ai-code-hub-desktop-test-entry"
  updatedAt = (Get-Date).ToString("o")
  packageFile = $PackageInfo.packageFile
  packageSha256 = $ActualSha
  targetRoot = $TargetRoot
  appExe = $ExePath
  shortcut = $ShortcutPath
  icon = $IconPath
}
$Marker | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $MarkerPath -Encoding UTF8

Write-Host "PASS desktop test entry ready"
Write-Host "Storage:  $TargetRoot"
Write-Host "Shortcut: $ShortcutPath"
Write-Host "App:      $ExePath"
Write-Host "Icon:     $IconPath"
Write-Host "Package:  $($PackageInfo.packageFile)"
Write-Host "SHA256:   $ActualSha"
