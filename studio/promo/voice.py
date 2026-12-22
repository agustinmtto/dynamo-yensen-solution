import asyncio
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
out = here.parent / "frames"
sys.path.insert(0, str(out / "voice-lib"))
import edge_tts

lines = [
    (0.09, 2.82, "¿Sabés cuánto te cuesta realmente cada auto?"),
    (3.14, 1.83, "Mirá este Chevrolet."),
    (5.28, 3.33, "Lo cargás una vez, con foto y precio."),
    (9.06, 1.86, "Y ya está en tu portal."),
    (11.08, 2.64, "Listo para que te consulten por WhatsApp."),
    (14.04, 1.85, "¿Le cambiaste los frenos?"),
    (16.06, 2.26, "Sumás el arreglo a su ficha."),
    (18.58, 1.65, "Doce millones de compra."),
    (20.33, 1.61, "Quinientos mil de taller."),
    (22.08, 3.17, "Lo vendés en quince millones y registrás el pago."),
    (25.55, 1.32, "¿Cuánto te quedó?"),
    (27.04, 2.34, "Dos millones y medio de margen."),
    (29.56, 2.46, "Toda la historia, en una sola ficha."),
    (32.18, 3.57, "Stock, ventas y gastos. Desde tu celular."),
    (36.07, 1.94, "Yensen Automotores."),
]


async def run():
    for i, (_, _, s) in enumerate(lines):
        dst = out / ("v%d.mp3" % i if i != 1 else "chevrolet.mp3")
        if dst.exists() and dst.stat().st_size:
            continue
        for trial in range(3):
            try:
                await edge_tts.Communicate(
                    s, "es-AR-ElenaNeural", rate="+11%", pitch="+3Hz"
                ).save(str(dst))
                print(i, s)
                break
            except Exception as e:
                print(e)


if __name__ == "__main__":
    asyncio.run(run())
