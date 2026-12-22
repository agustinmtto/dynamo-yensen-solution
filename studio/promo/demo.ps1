# Run from the repo root. Limit all writes and database access to a disposable demo.
$ErrorActionPreference = 'Stop'
$stage = Join-Path $PWD 'studio/frames/promo-stage'
New-Item -ItemType Directory -Force "$stage/YensenLocal" | Out-Null
Copy-Item app,public,package.json,tsconfig.json,next.config.ts -Destination $stage -Recurse -Force
$env:LOCALAPPDATA = $stage
$env:NEXT_TELEMETRY_DISABLED = '1'
Set-Location $stage
node ../../../node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port 3197
