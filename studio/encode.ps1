$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
  $frames = 'studio/frames/p%04d.png'
  if ((Get-ChildItem studio/frames -Filter 'p????.png').Count -ne 127) {throw 'Se requieren los 127 fotogramas.'}
  foreach ($variant in @(@('mobile',900,20),@('hero',1620,18))) {
    $name,$width,$quality = $variant
    ffmpeg -loglevel error -y -framerate 30 -start_number 1 -i $frames -vf "scale=${width}:-2:flags=lanczos,setsar=1,format=yuv420p" -c:v libx264 -threads 6 -crf $quality -preset medium -movflags +faststart -an "public/208-$name.mp4"
    if ($LASTEXITCODE) { throw 'No se pudo codificar el video' }
  }
  ffmpeg -loglevel error -y -i studio/frames/p0001.png -vf 'scale=1000:600' -c:v libwebp -quality 87 public/208-start.webp
  ffmpeg -loglevel error -y -i studio/frames/p0127.png -vf 'scale=1440:864' -c:v libwebp -quality 92 public/208-cover.webp
  if ($LASTEXITCODE) {throw 'No se pudo crear la portada'}
} finally { Pop-Location }
