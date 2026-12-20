# Ejecutar desde la raíz con las bandas de TV autorizadas en studio.
# https://www.media.stellantis.com/ar-es/peugeot/media-library/video/2507707/578821?folderTitle=208
# https://www.media.stellantis.com/ar-es/fiat/press/nuevo-fiat-cronos-el-auto-de-los-argentinos-presenta-su-rediseno-para-este-2025
# https://www.media.stellantis.com/ar-es/fiat/press/producida-en-argentina-la-nueva-pick-up-fiat-titano-desembarca-oficialmente-en-nuestro-mercado-con-una-propuesta-de-valor-superadora
param([ValidateSet('gt208','cronos','titano')][string[]]$Models=@('cronos','titano'))
$ErrorActionPreference='Stop'
$starts=@{
  gt208=@('478.20','455','548.8','160.0','44.48')
  cronos=@('56.8','248.8','52.96','307.12','373.24')
  titano=@('425.60','508.12','230.4','1030.24','601.88')
}
# 57 + 23 + 28 + 33 + 64 cuadros a 25 fps
$durations=@('2.28','0.92','1.12','1.32','2.56')
foreach($model in $Models){
$source=if($model -eq 'gt208'){'studio/gt.mp4'}else{"studio/$model-tv.mp4"}
$inputs = @()
$filters = ""
$all = ""
for ($i=0;$i -lt 5;$i++) {
  # Conservar la caja de la Titano dentro del encuadre al cerrar el plano.
  $slow = $model -eq "titano" -and $i -eq 4
  $duration=if($slow){"1.60"}else{$durations[$i]}
  $rate=if($slow){"1.6"}else{"1"}
  $inputs += @("-threads","3","-ss",$starts[$model][$i],"-t",$duration,"-i",$source)
  $filters += "[$i"+":v]setpts=(PTS-STARTPTS)*$rate,fps=25,scale=1440:810:flags=lanczos,setsar=1[v$i];"
  $all += "[v$i]"
}
$filters += $all+"concat=n=5:v=1:a=0,split=2[hero][mobile];[mobile]scale=800:450:flags=lanczos[small]"
$codec = @("-c:v","libx264","-pix_fmt","yuv420p","-movflags","+faststart","-preset","medium","-an")
ffmpeg -loglevel error -y @inputs -filter_complex $filters -map "[hero]" @codec -crf 20 "public/$model-hero.mp4" -map "[small]" @codec -crf 22 "public/$model-mobile.mp4"
if($LASTEXITCODE){throw 'Falló la edición del video'}
foreach ($name in 'cover','start') {
  $seek=if ($name -eq 'cover') {'8.16'} else {'0'}
  ffmpeg -loglevel error -y -ss $seek -i "public/$model-hero.mp4" -frames:v 1 -quality 89 "public/$model-$name.webp"
  if($LASTEXITCODE){throw 'Falló la exportación del póster'}
}
if ($model -eq "gt208"){Copy-Item public/gt208-mobile.mp4 docs/208-mobile.mp4}
}

