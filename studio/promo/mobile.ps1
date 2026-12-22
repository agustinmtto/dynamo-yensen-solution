$ErrorActionPreference = 'Stop'
$inFile = Join-Path $PSScriptRoot 'entrega/Yensen - Venta integrada HD.mp4'
$outFile = Join-Path $PSScriptRoot 'entrega/Yensen - Venta integrada WhatsApp.mp4'
ffmpeg -hide_banner -loglevel error -y -i $inFile -vf 'scale=720:1280:flags=lanczos' -c:v libx264 -threads 10 -preset medium -crf 21 -maxrate 2450k -bufsize 3200k -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart $outFile
if ($LASTEXITCODE -ne 0) { throw 'Falló la exportación para WhatsApp' }
