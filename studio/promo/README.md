# Yensen Automotores · Promo móvil

El corte dura 39 segundos. Las versiones con la voz de Gery y el logo de Dynamo IT son `entrega/Yensen - Venta integrada HD.mp4` y `entrega/Yensen - Venta integrada WhatsApp.mp4`. La de 1080 × 1920 sirve como máster y la de 720 × 1280 como copia liviana.

El tramo nuevo va de 18,48 a 29,51 segundos. La segunda toma de Gery está sincronizada en cuatro partes, sin cambios de velocidad. El texto para la nueva toma está en `entrega/Guion - Venta integrada.txt`. El ejemplo combina efectivo, un cheque, seis cuotas y un Fiat Palio en parte de pago. La ficha del Sonic muestra el cheque vinculado, la venta y el cambio de frenos.

Para reconstruir la mezcla con los clips ya renderizados, usar la segunda toma de 8,908 segundos en `studio/frames/venta.mp3` y ejecutar desde la raíz.

```powershell
python studio/promo/audio.py studio/frames/gery.mp3 studio/frames/venta.mp3
python -c "import sys; sys.path.insert(0,'studio/promo'); import render; render.mux()"
pwsh -File studio/promo/mobile.ps1
```

## Edición

- `film.py` define el montaje, el teléfono, las transiciones y los rótulos. Los segundos de cada escena están en `stage()`.
- La versión final usa el MP3 de ElevenLabs de 31,007 segundos en `studio/frames/gery.mp3` y el logo de `studio/promo/dynamo.png`. Los cortes de voz y sus tiempos en el video se editan en `cues` en `audio.py`.
- `audio.py` mezcla la locución, la música original a 120 BPM y los efectos.
- `render.py` genera el máster. Para repetir solo un tramo, por ejemplo los segundos 12 y 13, ejecutar `python studio/promo/render.py 12 13` después del primer render.
- `mobile.ps1` genera la copia comprimida a partir del máster.

## Reproducción del proyecto

Usar PowerShell en la raíz, con las dependencias de la app, Node 22.16+, FFmpeg, Python 3.13 y Chrome. El entorno de este equipo ya tiene las capturas, el audio y las dependencias auxiliares en `studio/frames/`. Para otro entorno, instalar las bibliotecas de Python y generar los recursos.

```powershell
python -m pip install playwright skia-python==144.1 fonttools brotli numpy scipy
pwsh -File studio/promo/demo.ps1
```

Con el servidor de demostración activo, ejecutar en otra terminal desde la raíz.

```powershell
python studio/promo/capture.py
python studio/promo/audio.py
python studio/promo/film.py sample
python studio/promo/render.py
pwsh -File studio/promo/mobile.ps1
```

El servidor usa el puerto 3197 y una copia desechable en `studio/frames/promo-stage`. Se puede detener después de la captura. En otro equipo, copiar los dos MP3 a las rutas indicadas antes de mezclar. Los nombres de clientes, las cifras del tablero y la operación son ficticios. Las imágenes del auto provienen del catálogo local. Los destacados del portal incluyen las portadas de referencia de Fiat que se describen en el README principal.




