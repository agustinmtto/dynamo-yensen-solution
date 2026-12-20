# Peugeot Argentina · GT Exterior · lanzamiento del 208 GT T200 AM25
# https://www.media.stellantis.com/ar-es/peugeot/media-library/video/2507707/578821?folderTitle=208
# Usar únicamente con material autorizado. Ejecutar desde la raíz del proyecto.
$ErrorActionPreference = 'Stop'
$source = "studio/gt.mp4"
$clips = @(@("478.20","2.28"),@("455","0.92"),@("548.8","1.12"),@("160.0","1.32"),@("44.48","2.56"))
$inputs = @()
$filters = ""
$all = ""
foreach ($clip in $clips) {
  $i = [int]($inputs.Length/6)
  $inputs += @("-ss",$clip[0],"-t",$clip[1],"-i",$source)
  $filters += "[$i"+":v]setpts=PTS-STARTPTS,fps=25[v$i];"
  $all += "[v$i]"
}
$filters += $all+"concat=n=5:v=1:a=0,split=2[desktop][mobile];[desktop]scale=1440:810:flags=lanczos[hero];[mobile]scale=800:450:flags=lanczos[small]"
$codec = @("-c:v","libx264","-pix_fmt","yuv420p","-movflags","+faststart","-preset","medium","-an")
ffmpeg -loglevel error -y @inputs -filter_complex $filters -map "[hero]" @codec -crf 20 public/gt208-hero.mp4 -map "[small]" @codec -crf 22 public/gt208-mobile.mp4
if($LASTEXITCODE){throw 'Falló la edición del video'}
foreach ($name in 'cover','start') {
  $seek=if ($name -eq 'cover') {'8.16'} else {'0'}
  ffmpeg -loglevel error -y -ss $seek -i public/gt208-hero.mp4 -frames:v 1 -quality 89 "public/gt208-$name.webp"
  if($LASTEXITCODE){throw 'Falló la exportación del póster'}
}
Copy-Item public/gt208-mobile.mp4 docs/208-mobile.mp4

