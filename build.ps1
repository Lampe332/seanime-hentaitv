[CmdletBinding()]
param([string]$Repository = "")
$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true
Push-Location $PSScriptRoot
try {
    $project = "helper/HentaiTV.csproj"
    $version = ([xml](Get-Content $project -Raw)).Project.PropertyGroup.Version
    $name = "HentaiTV-v$version-win-x64.zip"
    New-Item -ItemType Directory -Force dist, dist/publish, dist/package | Out-Null
    node manifest.mjs $Repository
    Get-Content -Encoding utf8 provider.ts,tests/assertions.js | Set-Content -Encoding utf8 dist/offline.cts
    node dist/offline.cts
    dotnet restore $project --locked-mode
    dotnet publish $project -c Release --no-restore -o dist/publish
    $cache = (dotnet nuget locals global-packages --list | Select-Object -Last 1) -replace '^.*?:\s+', ''
    $sdk = ([xml](Get-Content $project -Raw)).Project.ItemGroup.PackageReference.Version
    $webview = Join-Path $cache "microsoft.web.webview2/$sdk"
    Copy-Item "$webview/LICENSE.txt" dist/package/WebView2-LICENSE.txt -Force
    Copy-Item "$webview/NOTICE.txt" dist/package/WebView2-NOTICE.txt -Force
    Copy-Item dist/publish/HentaiTV.exe,dist/hentaitv.json,INSTALL.txt,NOTICE.md dist/package/ -Force
    dotnet publish $project -c Release --no-restore -p:PublishSingleFile=false -p:UseAppHost=false -o dist/managed
    node bundle/generate.mjs $Repository
    node tests/bundle.mjs
    $files = @('HentaiTV.exe','hentaitv.json','INSTALL.txt','NOTICE.md','WebView2-LICENSE.txt','WebView2-NOTICE.txt')
    $inputs = $files | ForEach-Object { Join-Path dist/package $_ }
    Compress-Archive -LiteralPath $inputs -DestinationPath "dist/$name" -Force
    $assets = @("dist/$name", "dist/hentaitv.json", "dist/hentaitv-bundle.json")
    if ($Repository) { $assets += "dist/marketplace.json" }
    $checks = foreach ($path in $assets) {
        (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant() + "  " + (Split-Path $path -Leaf)
    }
    $checks | Set-Content -Encoding ascii dist/SHA256SUMS.txt
    Write-Output "Built $name"
} finally { Pop-Location }
