$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$fx = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319"
$sdk = $env:SC_WEBVIEW_SDK
if ($sdk) {
    $loader = "$sdk\runtimes\win-x64\native\WebView2Loader.dll"
    $sdk = "$sdk\lib\net462"
} else {
    $sdk = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\2022\BuildTools\Common7\IDE\PrivateAssemblies"
    $loader = "$sdk\..\CommonExtensions\Microsoft\Markdown\runtimes\win-x64\native\WebView2Loader.dll"
}
$runtime = Join-Path $root 'runtime'
New-Item $runtime -ItemType Directory -Force | Out-Null
foreach ($lib in @("$sdk\Microsoft.Web.WebView2.Core.dll", "$sdk\Microsoft.Web.WebView2.Wpf.dll", $loader)){
    Copy-Item -LiteralPath $lib -Destination $runtime -Force
}
$name = 'ScKaibunshoStudio-Open'
$exe = "$root\$name.exe"
Add-Type -AssemblyName PresentationCore
$icon = Join-Path $runtime 'Studio.ico'
[xml]$mark = Get-Content -LiteralPath "$root\studio\web\mark.svg" -Raw
# Keep the paths in WPF/SVG common path syntax. Render each shell size directly.
$sizes = @(16,20,24,32,40,48,64,128,256)
$frames = foreach ($size in $sizes) {
    $visual = [Windows.Media.DrawingVisual]::new()
    $ctx = $visual.RenderOpen()
    try {
        $ctx.PushTransform([Windows.Media.ScaleTransform]::new($size/100, $size/100))
        foreach ($part in $mark.svg.path) {
            $brush = [Windows.Media.SolidColorBrush]::new([Windows.Media.ColorConverter]::ConvertFromString($part.fill))
            $ctx.DrawGeometry($brush, $null, [Windows.Media.Geometry]::Parse($part.d))
        }
        $ctx.Pop()
    } finally { $ctx.Close() }
    $bitmap = [Windows.Media.Imaging.RenderTargetBitmap]::new($size,$size,96,96,[Windows.Media.PixelFormats]::Pbgra32)
    $bitmap.Render($visual)
    $png = [Windows.Media.Imaging.PngBitmapEncoder]::new()
    $png.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
    $stream = [IO.MemoryStream]::new()
    try {
        $png.Save($stream)
        [pscustomobject]@{ Width=($size % 256); Bytes=$stream.ToArray() }
    } finally { $stream.Dispose() }
}
$writer = New-Object System.IO.BinaryWriter([IO.File]::Create($icon))
try {
    $writer.Write([byte[]](0,0,1,0,$frames.Count,0))
    $offset = 6 + 16 * $frames.Count
    foreach ($frame in $frames) {
        $writer.Write([byte[]]($frame.Width,$frame.Width,0,0,1,0,32,0))
        $writer.Write([int]$frame.Bytes.Length)
        $writer.Write([int]$offset)
        $offset += $frame.Bytes.Length
    }
    foreach ($frame in $frames) { $writer.Write($frame.Bytes) }
} finally { $writer.Dispose() }
$refs = @("WindowsBase","PresentationFramework","PresentationCore") | ForEach-Object { "/r:$fx\WPF\$_.dll" }
$refs += @("/r:System.Xaml.dll","/r:System.Drawing.dll","/r:$runtime\Microsoft.Web.WebView2.Core.dll","/r:$runtime\Microsoft.Web.WebView2.Wpf.dll")
& "$fx\csc.exe" /nologo /target:winexe /platform:x64 /codepage:65001 /optimize+ "/win32icon:$icon" "/out:$exe" $refs "$PSScriptRoot\Studio.cs"
if($LASTEXITCODE){throw 'Compilation failed'}
Set-Content -Path "$exe.config" -Encoding ASCII -Value '<configuration><runtime><assemblyBinding xmlns="urn:schemas-microsoft-com:asm.v1"><probing privatePath="runtime" /></assemblyBinding></runtime></configuration>'
Write-Output $exe
