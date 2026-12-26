<#
.SYNOPSIS
    Generates custom SUTRA Vermilion Hanko ("経") app icons for Windows Desktop (Tauri)
    and Android (Flutter launcher mipmaps + web icons) using our bundled Yuji Boku font.
#>
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$fontPath = Join-Path $root 'apps\mobile\assets\fonts\YujiBoku-Regular.ttf'
$pfc = New-Object System.Drawing.Text.PrivateFontCollection
$pfc.AddFontFile($fontPath)
$fontFamily = $pfc.Families[0]

function New-SutraIconBitmap([int]$size) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.Clear([System.Drawing.Color]::Transparent)

    $pad = [int][math]::Max(1, [math]::Round($size * 0.05))
    $rect = New-Object System.Drawing.Rectangle($pad, $pad, ($size - 2 * $pad), ($size - 2 * $pad))

    # Deep Edo Indigo Silk Base
    $bgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 29, 44, 60))
    $g.FillRectangle($bgBrush, $rect)

    # Outer Sumi Ink Frame + Brass Gold Inner Rule
    $outerPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 22, 17, 14), [float][math]::Max(1.5, $size * 0.045))
    $g.DrawRectangle($outerPen, $rect)

    $inset = [int][math]::Max(3, [math]::Round($size * 0.13))
    $innerRect = New-Object System.Drawing.Rectangle($inset, $inset, ($size - 2 * $inset), ($size - 2 * $inset))
    $goldPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(230, 201, 160, 82), [float][math]::Max(1.0, $size * 0.025))
    $g.DrawRectangle($goldPen, $innerRect)

    # Central Vermilion Hanko Stamp Seal
    $sealPad = [int][math]::Max(4, [math]::Round($size * 0.21))
    $sealRect = New-Object System.Drawing.Rectangle($sealPad, $sealPad, ($size - 2 * $sealPad), ($size - 2 * $sealPad))
    $vermilionBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 181, 59, 43))
    $g.FillRectangle($vermilionBrush, $sealRect)
    $washiPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(240, 246, 239, 224), [float][math]::Max(1.0, $size * 0.022))
    $g.DrawRectangle($washiPen, $sealRect)

    # Brush Calligraphy Glyph "経" in Handmade Washi Cream
    $emSize = [float]($size * 0.44)
    $font = New-Object System.Drawing.Font($fontFamily, $emSize, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
    $washiBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 246, 239, 224))
    $sf = New-Object System.Drawing.StringFormat
    $sf.Alignment = [System.Drawing.StringAlignment]::Center
    $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
    $textRect = New-Object System.Drawing.RectangleF(0, ($size * 0.02), $size, $size)
    $g.DrawString("経", $font, $washiBrush, $textRect, $sf)

    $font.Dispose(); $washiBrush.Dispose(); $sf.Dispose()
    $vermilionBrush.Dispose(); $washiPen.Dispose(); $goldPen.Dispose(); $outerPen.Dispose(); $bgBrush.Dispose()
    $g.Dispose()
    return $bmp
}

function Save-Png([int]$size, [string]$destPath) {
    $bmp = New-SutraIconBitmap $size
    $dir = Split-Path -Parent $destPath
    if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    $bmp.Save($destPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
}

function Save-Ico([string]$destPath) {
    # Multi-size PNG-in-ICO (32, 64, 128, 256) supported natively by Windows Vista+ & Tauri
    $sizes = @(32, 64, 128, 256)
    $pngBlobs = @()
    foreach ($s in $sizes) {
        $bmp = New-SutraIconBitmap $s
        $ms = New-Object System.IO.MemoryStream
        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
        $pngBlobs += ,($s, $ms.ToArray())
        $ms.Dispose()
        $bmp.Dispose()
    }
    $fs = [System.IO.File]::Create($destPath)
    $bw = New-Object System.IO.BinaryWriter($fs)
    $bw.Write([uint16]0) # reserved
    $bw.Write([uint16]1) # type = ICO
    $bw.Write([uint16]$pngBlobs.Count)
    $offset = 6 + (16 * $pngBlobs.Count)
    foreach ($entry in $pngBlobs) {
        $s = $entry[0]
        $bytes = $entry[1]
        $bw.Write([byte]($(if ($s -ge 256) { 0 } else { $s })))
        $bw.Write([byte]($(if ($s -ge 256) { 0 } else { $s })))
        $bw.Write([byte]0) # color palette
        $bw.Write([byte]0) # reserved
        $bw.Write([uint16]1) # planes
        $bw.Write([uint16]32) # bpp
        $bw.Write([uint32]$bytes.Length)
        $bw.Write([uint32]$offset)
        $offset += $bytes.Length
    }
    foreach ($entry in $pngBlobs) {
        $bw.Write($entry[1])
    }
    $bw.Flush(); $bw.Dispose(); $fs.Dispose()
}

# Desktop Tauri icons
$tauriIcons = Join-Path $root 'apps\desktop\src-tauri\icons'
Save-Png 32  (Join-Path $tauriIcons '32x32.png')
Save-Png 128 (Join-Path $tauriIcons '128x128.png')
Save-Png 256 (Join-Path $tauriIcons '128x128@2x.png')
Save-Png 512 (Join-Path $tauriIcons 'icon.png')
Save-Ico     (Join-Path $tauriIcons 'icon.ico')

# Android Flutter launcher mipmaps
$androidRes = Join-Path $root 'apps\mobile\android\app\src\main\res'
Save-Png 48  (Join-Path $androidRes 'mipmap-mdpi\ic_launcher.png')
Save-Png 72  (Join-Path $androidRes 'mipmap-hdpi\ic_launcher.png')
Save-Png 96  (Join-Path $androidRes 'mipmap-xhdpi\ic_launcher.png')
Save-Png 144 (Join-Path $androidRes 'mipmap-xxhdpi\ic_launcher.png')
Save-Png 192 (Join-Path $androidRes 'mipmap-xxxhdpi\ic_launcher.png')

# Mobile Web icons
$mobileWeb = Join-Path $root 'apps\mobile\web'
Save-Png 64  (Join-Path $mobileWeb 'favicon.png')
Save-Png 192 (Join-Path $mobileWeb 'icons\Icon-192.png')
Save-Png 512 (Join-Path $mobileWeb 'icons\Icon-512.png')
Save-Png 192 (Join-Path $mobileWeb 'icons\Icon-maskable-192.png')
Save-Png 512 (Join-Path $mobileWeb 'icons\Icon-maskable-512.png')

$pfc.Dispose()
Write-Host "Generated custom SUTRA Vermilion Hanko icons for Windows Tauri & Android!" -ForegroundColor Green
