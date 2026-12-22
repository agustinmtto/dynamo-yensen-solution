"""Render independent segments, then mux AAC and the uninterrupted 30 fps stream."""

import os

os.environ["OPENBLAS_NUM_THREADS"] = "1"
import subprocess as sp
import sys
from concurrent.futures import ProcessPoolExecutor, as_completed

from film import frame, out, root

dest = root / "studio/promo/entrega/Yensen - Venta integrada HD.mp4"
dest.parent.mkdir(exist_ok=True)
work = out / "promo-render"
work.mkdir(exist_ok=True)


def encode(j):
    path = work / f"clip{j:02}.mp4"
    command = [
        "ffmpeg",
        "-loglevel",
        "error",
        "-y",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "bgra",
        "-s",
        "1080x1920",
        "-r",
        "30",
        "-i",
        "pipe:0",
        "-an",
        "-c:v",
        "libx264",
        "-threads",
        "2",
        "-preset",
        "fast",
        "-crf",
        "16",
        "-vf",
        "scale=out_color_matrix=bt709",
        "-pix_fmt",
        "yuv420p",
        "-colorspace",
        "bt709",
        "-color_primaries",
        "bt709",
        "-color_trc",
        "bt709",
        str(path),
    ]
    with sp.Popen(command, stdin=sp.PIPE) as proc:
        for i in range(j * 30, (j + 1) * 30):
            proc.stdin.write(frame(i / 30).tobytes())
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError(path)
    return j


def mux():
    (work / "list.txt").write_text(
        "".join(f"file 'clip{j:02}.mp4'\n" for j in range(39))
    )
    sp.run(
        [
            "ffmpeg",
            "-loglevel",
            "error",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(work / "list.txt"),
            "-i",
            str(out / "pagos-master.wav"),
            "-map",
            "0:v",
            "-map",
            "1:a",
            "-c:v",
            "copy",
            "-af",
            "volume=-1.9dB",
            "-c:a",
            "aac",
            "-b:a",
            "224k",
            "-movflags",
            "+faststart",
            "-metadata",
            "title=Yensen Automotores | Dynamo IT",
            str(dest),
        ],
        check=True,
    )


if __name__ == "__main__":
    jobs = list(map(int, sys.argv[1:])) if sys.argv[1:] else list(range(39))
    with ProcessPoolExecutor(max_workers=9) as pool:
        for job in as_completed([pool.submit(encode, j) for j in jobs]):
            print(job.result(), flush=True)
    mux()
    print("OK")
