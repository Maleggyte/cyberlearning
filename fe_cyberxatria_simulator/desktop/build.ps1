param(
    [string]$SdkPackage,
    [switch]$SmokeTest,
    [string]$OutputDirectory
)

$ErrorActionPreference = 'Stop'
$version = '1.0.4370.26'
$build = Join-Path $PSScriptRoot '.build'
$sdk = Join-Path $build ('webview2-' + $version)
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $compiler)) {
    throw 'The Windows .NET Framework x64 compiler is required.'
}

New-Item -Path $build -ItemType Directory -Force | Out-Null
$cachePackage = Join-Path $build ('webview2-' + $version + '.nupkg')
$library = Join-Path $sdk 'lib\net462'
$loader = Join-Path $sdk 'runtimes\win-x64\native\WebView2Loader.dll'
if (!(Test-Path -LiteralPath $loader) -or !(Test-Path -LiteralPath (Join-Path $library 'Microsoft.Web.WebView2.WinForms.dll'))) {
    if (!$SdkPackage) {
        if (!(Test-Path -LiteralPath $cachePackage)) {
            $packageUrl = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
            $pendingPackage = $cachePackage + '.partial'
            Invoke-WebRequest -UseBasicParsing -Uri $packageUrl -OutFile $pendingPackage -TimeoutSec 90
            Move-Item -LiteralPath $pendingPackage -Destination $cachePackage
        }
        $SdkPackage = $cachePackage
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $extraction = Join-Path $build ('sdk-' + [guid]::NewGuid().ToString('N'))
    [System.IO.Compression.ZipFile]::ExtractToDirectory((Resolve-Path -LiteralPath $SdkPackage).Path, $extraction)
    if (Test-Path -LiteralPath $sdk) {
        throw "The SDK cache at $sdk is incomplete. Move that folder out of .build before rebuilding."
    }
    Move-Item -LiteralPath $extraction -Destination $sdk
}

$core = Join-Path $library 'Microsoft.Web.WebView2.Core.dll'
$winForms = Join-Path $library 'Microsoft.Web.WebView2.WinForms.dll'
if (!$OutputDirectory) { $OutputDirectory = $build }
$output = (New-Item -Path $OutputDirectory -ItemType Directory -Force).FullName
$binary = Join-Path $output 'SatSimulator.exe'
$sources = @((Join-Path $PSScriptRoot 'SimulatorHost.cs'), (Join-Path $PSScriptRoot 'NativeBrowserSurface.cs'), (Join-Path $PSScriptRoot 'PortableServer.cs'))
$target = @('/target:winexe')
if ($SmokeTest) {
    $binary = Join-Path $output 'SatSimulator.SmokeTest.exe'
    $sources += Join-Path $PSScriptRoot 'tests\DesktopSmokeTest.cs'
    $target = @('/target:exe', '/main:DesktopSmokeTest')
}
& $compiler /nologo @target /platform:x64 /optimize+ /langversion:5 /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll "/r:$core" "/r:$winForms" "/out:$binary" @sources
if ($LASTEXITCODE -ne 0) { throw "Desktop host compilation failed ($LASTEXITCODE)." }

Copy-Item -LiteralPath $core, $winForms, $loader -Destination $output -Force
Write-Output $binary
