param(
    [string]$SimulatorUrl = 'http://127.0.0.1:3000',
    [string]$SdkPackage
)

$ErrorActionPreference = 'Stop'
& (Join-Path $PSScriptRoot 'build.ps1') -SdkPackage $SdkPackage
$binary = Join-Path $PSScriptRoot '.build\SatSimulator.exe'
& $binary $SimulatorUrl
