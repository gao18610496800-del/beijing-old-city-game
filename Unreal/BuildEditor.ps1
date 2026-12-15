param([Parameter(Mandatory=$true)][string]$EngineRoot)
$ErrorActionPreference='Stop'
$project=Join-Path $PSScriptRoot 'Beijing.uproject'
$build=Join-Path $EngineRoot 'Engine/Build/BatchFiles/Build.bat'
foreach($name in @('manifest.json','story.json','player.bjc','t_3_8.bjc')){
    if(-not (Test-Path -LiteralPath (Join-Path $PSScriptRoot "Content/CityData/$name"))){throw "Missing city data: $name. Run npm run city."}
}
if(-not (Test-Path -LiteralPath $build)){throw "Engine build tool missing: $build"}
& $build BeijingEditor Win64 Development "-Project=$project" -WaitMutex
if($LASTEXITCODE -ne 0){throw "UnrealBuildTool failed with code $LASTEXITCODE"}
