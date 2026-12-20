# Ejecutar desde la raíz
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = (Get-Location).Path
$catalog = Get-Content -LiteralPath app/catalog.json -Encoding UTF8 -Raw | ConvertFrom-Json
function New-YensenArchive([string]$name) {
  $file = [IO.File]::Open((Join-Path $root $name),[IO.FileMode]::Create)
  return [IO.Compression.ZipArchive]::new($file,[IO.Compression.ZipArchiveMode]::Create,$false,[Text.Encoding]::UTF8)
}
function Add-YensenFile($zip,[string]$path,[string]$entry) {
  [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,(Join-Path $root $path),$entry)
}
$zip=New-YensenArchive "Yensen - Catalogo.zip"
try {
  $rows=foreach ($car in $catalog) {
    $code=$car.src
    $folder=("$code - "+$car.name+" "+$car.year).Trim()
    foreach($n in 1..3) { Add-YensenFile $zip "public/catalogo/$code-$n.webp" "$folder/$n.webp" }
    $shot=if($code -in @("4635","4700")){"Una toma y dos detalles"}else{"Tres tomas"}
    [pscustomobject][ordered]@{ID=$code;Vehiculo=$car.name;Version=$car.version;Anio=$car.year;Km=$car.km;Caja=$car.gear;Combustible=$car.fuel;Publicacion=$car.note;Precio_ARS="";Disponibilidad="A confirmar";Fotos=$shot;Carpeta=$folder}
  }
  $csv=($rows | ConvertTo-Csv -Delimiter ';' -NoTypeInformation) -join "`r`n"
  $writer=[IO.StreamWriter]::new($zip.CreateEntry("Catalogo Yensen.csv").Open(),[Text.UTF8Encoding]::new($true))
  $writer.WriteLine($csv)
  $writer.Dispose()
} finally { $zip.Dispose() }
$html=Get-Content -LiteralPath docs/panorama.html -Raw -Encoding UTF8
$zip=New-YensenArchive "Yensen - Guia de reunion.zip"
try {
  Add-YensenFile $zip "docs/panorama.html" "panorama.html"
  foreach($match in [regex]::Matches($html,'(?:href|src)="([\w-]+\.(?:jpg|mp4))"')){
    $name=$match.Groups[1].Value
    Add-YensenFile $zip "docs/$name" $name
    $mime=if($name.EndsWith('.mp4')){'video/mp4'}else{'image/jpeg'}
    $base64=[Convert]::ToBase64String([IO.File]::ReadAllBytes((Join-Path $root "docs/$name")))
    $html=$html.Replace('"'+$name+'"','"data:'+$mime+';base64,'+$base64+'"')
  }
}finally{$zip.Dispose()}
[IO.File]::WriteAllText((Join-Path $root 'Yensen - Panorama.html'),$html,[Text.UTF8Encoding]::new($false))

