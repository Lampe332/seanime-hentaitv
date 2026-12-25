[CmdletBinding()]
param([string]$Repository = "", [switch]$Manual)
$ErrorActionPreference = "Stop"
$PSNativeCommandUseErrorActionPreference = $true
Push-Location $PSScriptRoot
try {
    $project = "helper/HentaiTV.csproj"
    $version = ([xml](Get-Content $project -Raw)).Project.PropertyGroup.Version
    New-Item -ItemType Directory -Force dist, dist/package | Out-Null
    node manifest.mjs
    Get-Content -Encoding utf8 provider.ts,tests/assertions.js | Set-Content -Encoding utf8 dist/offline.cts
    node dist/offline.cts
    dotnet restore $project --locked-mode
    $cache = (dotnet nuget locals global-packages --list | Select-Object -Last 1) -replace '^.*?:\s+', ''
    $sdk = (([xml](Get-Content $project -Raw)).Project.ItemGroup.PackageReference | Where-Object Include -eq 'Microsoft.Web.WebView2').Version
    $webview = Join-Path $cache "microsoft.web.webview2/$sdk"
    Copy-Item "$webview/LICENSE.txt" dist/package/WebView2-LICENSE.txt -Force
    Copy-Item "$webview/NOTICE.txt" dist/package/WebView2-NOTICE.txt -Force
    Copy-Item NOTICE.md dist/package/ -Force
    dotnet publish $project -c Release --no-restore -p:SeanimeBundle=true -o dist/managed
    # Pinned Microsoft Evergreen bootstrapper. Refresh URL and digest together
    # from https://go.microsoft.com/fwlink/p/?LinkId=2124703 after reviewing the signature.
    $setup = 'dist/managed/MicrosoftEdgeWebview2Setup.exe'
    $source = 'https://msedge.sf.dl.delivery.mp.microsoft.com/filestreamingservice/files/63f5c9e2-3ccf-47c3-88cc-36a62477a1c5/MicrosoftEdgeWebview2Setup.exe'
    $digest = '63E5BF691A7EF836950A28AB98DCA63A0572BDADABE15A69588E61CF7F1812A1'
    if (!(Test-Path -LiteralPath $setup) -or (Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash -ne $digest) {
        Invoke-WebRequest -Uri $source -OutFile $setup -TimeoutSec 90
    }
    if ((Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash -ne $digest) {
        throw 'Unexpected WebView2 installer. Review the pinned Microsoft release.'
    }
    $signature = Get-AuthenticodeSignature -LiteralPath $setup
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.GetNameInfo('SimpleName', $false) -ne 'Microsoft Corporation') {
        throw 'Invalid Microsoft signature on the WebView2 installer.'
    }
    node bundle/generate.mjs $Repository
    node tests/bundle.mjs
    if ($Manual) {
        # Development only. Never include this ZIP or the standalone manifest in a release.
        dotnet publish $project -c Release --no-restore -o dist/publish
        $name = "HentaiTV-v$version-win-x64.zip"
        $inputs = @('dist/publish/HentaiTV.exe','dist/publish/HentaiTV.exe.config',
                    'dist/publish/Microsoft.Web.WebView2.Core.dll','dist/publish/Microsoft.Web.WebView2.WinForms.dll',
                    'dist/publish/WebView2Loader.dll','dist/hentaitv.json','INSTALL.txt','NOTICE.md',
                    'dist/package/WebView2-LICENSE.txt','dist/package/WebView2-NOTICE.txt')
        Compress-Archive -LiteralPath $inputs -DestinationPath "dist/$name" -Force
        Write-Output "Built optional manual package dist/$name"
    }
    if ($Repository) {
        $assets = @("hentaitv-bundle.json", "marketplace.json")
        New-Item -ItemType Directory -Force dist/release | Out-Null
        $checks = foreach ($name in $assets) {
            $path = "dist/release/$name"
            Copy-Item -LiteralPath "dist/$name" -Destination $path -Force
            (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant() + "  " + $name
        }
        $checks | Set-Content -Encoding ascii dist/release/SHA256SUMS.txt
        node tests/release.mjs $Repository $version
        Write-Output "Verified release assets in dist/release for v$version"
    } else {
        Write-Output "Built local plugin dist/hentaitv-bundle.json (no update URL)"
    }
} finally { Pop-Location }
