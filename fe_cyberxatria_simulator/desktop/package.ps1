param(
    [string]$SdkPackage,
    [string]$BackendPath = (Join-Path $PSScriptRoot '..\..\be_cyberxatria_simulator')
)

$ErrorActionPreference = 'Stop'
$frontend = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$backend = (Resolve-Path -LiteralPath $BackendPath).Path
$build = Join-Path $PSScriptRoot '.build'
$stage = (New-Item (Join-Path $build ('portable-' + [guid]::NewGuid().ToString('N'))) -ItemType Directory -Force).FullName
$dist = (New-Item (Join-Path $PSScriptRoot 'dist') -ItemType Directory -Force).FullName
$cache = (New-Item (Join-Path $build 'node-runtime') -ItemType Directory -Force).FullName

$version = 'v22.23.5'
$nodeName = "node-$version-win-x64"
$archive = Join-Path $cache "$nodeName.zip"
$checks = Join-Path $cache 'SHASUMS256.txt'
$base = "https://nodejs.org/dist/$version"
if (!(Test-Path -LiteralPath $checks)) { Invoke-WebRequest -UseBasicParsing -Uri "$base/SHASUMS256.txt" -OutFile $checks -TimeoutSec 25 }
if (!(Test-Path -LiteralPath $archive)) { Invoke-WebRequest -UseBasicParsing -Uri "$base/$nodeName.zip" -OutFile $archive -TimeoutSec 120 }
$entry = Get-Content -LiteralPath $checks | Where-Object { $_ -match ('^[a-f0-9]{64}\s+' + [regex]::Escape("$nodeName.zip") + '$') }
if (!$entry -or (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ine ($entry -split '\s+')[0]) {
    throw "Node.js archive failed SHA-256 verification: $archive"
}

if (!(Test-Path -LiteralPath (Join-Path $frontend 'node_modules\next')) -or !(Test-Path -LiteralPath (Join-Path $backend 'node_modules\wrangler'))) {
    throw 'Run npm run install:app in the frontend and backend repositories before packaging.'
}
$previousApi = $env:NEXT_PUBLIC_API_BASE_URL
$previousExport = $env:SIMULATOR_STATIC_EXPORT
Push-Location $frontend
try {
    $env:NEXT_PUBLIC_API_BASE_URL = 'same-origin'
    $env:SIMULATOR_STATIC_EXPORT = '1'
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Frontend static export failed.' }
} finally {
    $env:NEXT_PUBLIC_API_BASE_URL = $previousApi
    $env:SIMULATOR_STATIC_EXPORT = $previousExport
    Pop-Location
}
$web = Join-Path $frontend 'out-portable'
if (!(Test-Path -LiteralPath (Join-Path $web 'index.html'))) { throw 'The frontend static export is missing index.html.' }
Copy-Item -LiteralPath $web -Destination (Join-Path $stage 'web') -Recurse

& node (Join-Path $PSScriptRoot 'bundle-portable.cjs') $stage $backend
if ($LASTEXITCODE -ne 0) { throw 'Portable API bundle failed.' }
& (Join-Path $PSScriptRoot 'build.ps1') -SdkPackage $SdkPackage -OutputDirectory $stage | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'BACA-DULU.txt') -Destination $stage
$runtime = (New-Item (Join-Path $stage 'runtime') -ItemType Directory).FullName
$licenses = Join-Path $stage 'licenses'
$sdkNotices = Join-Path $build 'webview2-1.0.4370.26'
Copy-Item -LiteralPath (Join-Path $sdkNotices 'LICENSE.txt') -Destination (Join-Path $licenses 'WebView2-LICENSE.txt')
Copy-Item -LiteralPath (Join-Path $sdkNotices 'NOTICE.txt') -Destination (Join-Path $licenses 'WebView2-NOTICE.txt')

Add-Type -AssemblyName System.IO.Compression.FileSystem
$nodeZip = [System.IO.Compression.ZipFile]::OpenRead($archive)
try {
    foreach ($item in @(@('node.exe', (Join-Path $runtime 'node.exe')), @('LICENSE', (Join-Path $licenses 'Node.js-LICENSE.txt')))) {
        $file = $nodeZip.GetEntry("$nodeName/" + $item[0])
        if (!$file) { throw "Missing Node.js distribution file: $($item[0])" }
        [System.IO.Compression.ZipFileExtensions]::ExtractToFile($file, $item[1])
    }
} finally { $nodeZip.Dispose() }

$temporary = Join-Path $dist ('portable-' + [guid]::NewGuid().ToString('N') + '.zip')
$package = Join-Path $dist 'SatSimulator-Windows-x64.zip'
[System.IO.Compression.ZipFile]::CreateFromDirectory($stage, $temporary, [System.IO.Compression.CompressionLevel]::Optimal, $false)
Move-Item -LiteralPath $temporary -Destination $package -Force
$hash = (Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath ($package + '.sha256') -Value "$hash  SatSimulator-Windows-x64.zip" -Encoding ASCII
Write-Output $package
