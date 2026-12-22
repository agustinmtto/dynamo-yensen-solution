"""Original 120 bpm score, foley, ElevenLabs narration and stereo mix."""

import subprocess as sp
import sys

from pathlib import Path

out = Path(__file__).resolve().parents[1] / "frames"

sys.path.insert(0, str(out / "promo-lib"))
import numpy as np
from scipy import signal as sig
from scipy.io.wavfile import write

R = 48000
length = 39
N = length * R
vox, mus, fx = [np.zeros((N, 2)) for _ in range(3)]
rng = np.random.default_rng(788)


def time(d):
    return np.arange(round(d * R)) / R


def sine(t):
    return np.sin(2 * np.pi * t)


def hz(n):
    return 440 * 2 ** ((n - 69) / 12)


def add(buf, k, s, vol=1, p=0):
    start = round(k * R)
    s = s[: N - start, None] * vol
    buf[start : start + len(s)] += s * np.sqrt([1 - p, 1 + p])


def band(s, lo, hi):
    return sig.sosfilt(sig.butter(2, [lo, hi], fs=R, output="sos", btype="bandpass"), s)


def noise(t, lo, hi):
    s = band(rng.standard_normal(len(t)), lo, hi)
    return s / (s.std() + 1e-8)


def env(t, a, d):
    return (1 - np.exp(-t / a)) * np.exp(-t / d) * np.clip((t[-1] - t) * 60, 0, 1)


def decode(path):
    return np.frombuffer(
        sp.check_output(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-i",
                str(path),
                "-ar",
                str(R),
                "-ac",
                "1",
                "-f",
                "f32le",
                "pipe:1",
            ]
        ),
        dtype=np.float32,
    )


# Source in/out, then the placement on the 39-second edit. Keep original speech tempo.
cues = [
    (0, 2.89, 0.02),  # Opening question
    (3.365, 4.48, 3.17),  # Chevrolet
    (4.705, 5.87, 5.39),  # Lo cargás una vez
    (5.87, 7.34, 6.91),  # Con foto y precio
    (7.407, 8.60, 9.01),  # Portal
    (8.72, 10.81, 11.12),  # WhatsApp
    (11.09, 12.37, 14.08),  # Frenos
    (12.69, 14.14, 16.11),  # Arreglo
    (23.76, 25.98, 29.51),  # Ficha
    (26.11, 28.09, 32.10),  # Indicadores
    (28.11, 29.17, 34.35),  # Celular
    (29.48, 31.007, 36.29),  # Yensen Automotores
]
source = decode(Path(sys.argv[1]) if len(sys.argv) > 1 else out / "gery.mp3")
if abs(len(source) / R - 31.007) > 0.04:
    raise ValueError("El audio no corresponde a los tiempos de la locución de Gery.")
for start, stop, at in cues:
    v = band(source[round(start * R) : round(stop * R)], 72, 17300)
    v[:480] *= np.linspace(0, 1, 480)
    v[-1200:] *= np.linspace(1, 0, 1200)
    # Gently match the loudness of phrases while keeping the emphasis of the read.
    level = min(2.5, 0.199 / v.std())
    v = np.tanh(v * level)
    add(vox, at, v)


# The second ElevenLabs take stays at its original speed. Leave the confirmation
# tap clear between the list of payment methods and the two linked records.
extra = decode(Path(sys.argv[2]) if len(sys.argv) > 2 else out / "venta.mp3")
if abs(len(extra) / R - 8.908) > 0.04:
    raise ValueError("Revisar los cortes de la locución de pagos.")
for start, stop, at in [
    (0.035, 1.13, 18.54),  # ¿Cómo te pagaron?
    (1.465, 5.955, 19.83),  # Efectivo, cheques, cuotas y usado
    (6.24, 7.50, 25.64),  # Entrada a stock
    (7.50, 8.907, 27.23),  # Cheque en cartera
]:
    v = band(extra[round(start * R) : round(stop * R)], 72, 17300)
    v[:480] *= np.linspace(0, 1, 480)
    v[-1200:] *= np.linspace(1, 0, 1200)
    add(vox, at, np.tanh(v * min(2.5, 0.199 / v.std())))


def pop(k, f=470, v=0.23, p=0):
    t = time(0.21)
    add(
        fx,
        k,
        (
            sine(f * t - 5 * np.exp(-t * 34))
            + 0.16 * sine(f * 2 * t - 10 * np.exp(-t * 34))
        )
        * env(t, 0.001, 0.041),
        v,
        p,
    )


def tap(k):
    t = time(0.08)
    add(
        fx,
        k,
        (0.58 * noise(t, 920, 6100) + sine(1240 * t + 16 * (1 - np.exp(-t * 56))))
        * env(t, 0.0007, 0.008),
        0.22,
    )
    add(fx, k + 0.023, sine(277 * t) * env(t, 0.0004, 0.012), 0.17)


def shine(k, notes, vol):
    for i, n in enumerate(notes):
        t = time(1.15)
        f = hz(n)
        x = (
            sine(f * t) + 0.32 * sine(2.003 * f * t) + 0.12 * sine(3.998 * f * t)
        ) * env(t, 0.002, 0.19)
        add(fx, k + i * 0.072, x, vol, (-1) ** i * 0.26)
        add(fx, k + 0.167 + i * 0.072, x, vol * 0.18, (-1) ** (i + 1) * 0.66)


for k in [
    2.98,
    5.18,
    8.92,
    11.04,
    13.98,
    15.98,
    18.42,
    20.00,
    23.86,
    25.42,
    27.39,
    29.43,
    32.06,
    35.9,
]:
    t = time(0.63)
    w = np.exp(-(((t - 0.322) / 0.144) ** 2))
    s = (noise(t, 340, 1050) * 0.8 + noise(t, 2600, 9000) * 0.26) * w + sine(
        t * 255 - 140 * t * t
    ) * w
    level = 0.09 if k in [2.98, 8.92, 13.98, 21.98, 27.39, 35.9] else 0.043
    add(fx, k - 0.34, s * (1 - t), level, -0.55)
    add(fx, k - 0.325, s * (t + 0.15), level, 0.55)
for k in [
    0.12,
    0.88,
    1.8,
    3.34,
    6.23,
    6.42,
    6.56,
    9.3,
    9.43,
    11.66,
    14.46,
    16.52,
    17.22,
    18.82,
    20.58,
    21.22,
    21.92,
    22.68,
    24.11,
    25.96,
    27.9,
    29.9,
    30.35,
    32.42,
    32.82,
    33.24,
    34.38,
]:
    pop(k, 280 + int(k * 143) % 370, 0.17)
for k in [5.87, 8.43, 11.71, 13.34, 15.76, 18.05, 19.66, 24.92]:
    tap(k)
for k in [8.57, 11.8, 18.16, 25.02, 26.12, 28.04, 36.18]:
    shine(k, [76, 83] if k != 36.18 else [71, 76, 78, 83], 0.12)
# Drum kit and an evolving plucked electric piano groove
chords = [
    (38, [57, 61, 64, 66]),
    (40, [56, 59, 62, 66]),
    (37, [56, 59, 61, 64]),
    (42, [57, 61, 64, 68]),
]


def key(k, n, v, d, p):
    t = time(d * 4.6)
    f = hz(n)
    a = 2 * np.pi * t * f
    m = 0.52 * np.sin(a * 3.001) * np.exp(-t * 14)
    x = (
        np.sin(a + m)
        + 0.49 * np.sin(a * 1.002 + m)
        + 0.22 * np.sin(a * 2 + m)
        + 0.09 * np.sin(a * 4.005) * np.exp(-t * 9)
    ) * env(t, 0.003, d)
    add(mus, k, x, v, p)
    add(mus, k + 0.188, x, 0.17 * v, -p)


def kick(k, vol):
    t = time(0.43)
    add(
        mus,
        k,
        (
            np.tanh(1.55 * sine(49 * t + 2.48 * (1 - np.exp(-t * 47))))
            + 0.15 * noise(t, 2300, 9300) * np.exp(-t * 260)
        )
        * env(t, 0.0006, 0.108),
        vol,
    )


def clap(k):
    for i in range(3):
        t = time(0.24)
        x = noise(t, 900, 9900) * 0.48 + noise(t, 630, 1640) * 0.43
        add(
            mus,
            k + i * 0.009 - 0.012,
            x * env(t, 0.0006, 0.008 if i != 2 else 0.057),
            0.14 if i != 2 else 0.128,
            (-1) ** i * 0.31,
        )
    add(mus, k, sine(t * 189 + 1 - np.exp(-t * 29)) * env(t, 0.001, 0.043), 0.115)


for bar in range(18):
    k = 3 + 2 * bar
    bass, notes = chords[bar % 4]
    for beat in range(4):
        pos = k + beat * 0.5
        if pos >= 36 or 25.5 <= pos < 27:
            continue
        if pos < 35.5:
            kick(pos, 0.33)
        if beat % 2:
            clap(pos)
        for j in range(4):
            t = time(0.17)
            x = noise(t, 6900, 14600) * env(t, 0.0009, 0.028 if j == 2 else 0.009)
            add(
                mus,
                pos + j * 0.125 + (j % 2) * 0.011,
                x,
                [0.02, 0.014, 0.063, 0.018][j],
                [-0.22, 0.3, 0.17, -0.28][j],
            )
    for a, o, d in [
        (0, 0, 0.32),
        (0.375, 12, 0.117),
        (0.77, 0, 0.21),
        (1, 0, 0.21),
        (1.25, 7, 0.19),
        (1.625, 12, 0.11),
        (1.755, 7 if bar % 2 else 0, 0.166),
    ]:
        if 25.35 <= k + a < 27 or k + a >= 36:
            continue
        t = time(d)
        f = hz(bass + o)
        x = (
            sine(t * f)
            + 0.42 * sine(t * f * 2)
            + 0.26 * sine(t * f * 3) * np.exp(-t * 6)
            + 0.12 * sine(t * f * 4) * np.exp(-t * 17)
        )
        add(mus, k + a, np.tanh(x) * env(t, 0.006, 0.33), 0.213)
    for a in [0, 0.27, 0.76, 1.39, 1.752]:
        if 25.23 <= k + a < 27 or k + a >= 36:
            continue
        for i, n in enumerate(notes):
            key(
                k + a + i * 0.008,
                n,
                0.044 if a != 0 else 0.055,
                0.122 if a != 0 else 0.32,
                (-1) ** i * 0.42,
            )
    if bar in (0, 2, 3, 5, 7, 8, 10, 12, 13, 15):
        for j, i in enumerate([2, 1, 3, 2]):
            key(k + 0.505 + j * 0.25, notes[i] + 12, 0.044, 0.116, (-1) ** j * 0.47)
for k in [0, 25.5, 36]:
    for j, n in enumerate([38, 57, 61, 64, 66]):
        key(k + 0.032 * j, n, 0.068, 0.57 if k != 36 else 0.79, 0.23 * (-1) ** j)
    kick(k, 0.25)
for k in [2.52, 8.52, 13.52, 21.52, 26.52, 31.52, 35.52]:
    t = time(0.57)
    add(mus, k, noise(t, 2400, 11000) * np.sin(np.pi * t / 0.57) ** 3, 0.037)
for k in [3, 9, 14, 22, 27, 32, 36]:
    t = time(1.22)
    add(mus, k, noise(t, 5000, 12500) * env(t, 0.003, 0.236), 0.051)
# Delayed stereo ambience, voice ducking and peak control
for c in [0, 1]:
    for delay, g in [(0.029, 0.07), (0.061, 0.046), (0.113, 0.026)]:
        n = int((delay + 0.008 * c) * R)
        vox[n:, c] += vox[:-n, c] * g
duck = np.interp(
    time(length),
    np.arange(0, N, 1200) / R,
    np.clip(vox[:, 0].reshape(-1, 1200).std(axis=1) * 9, 0, 1),
)
duck = sig.sosfiltfilt(sig.butter(1, 3, fs=R, output="sos"), duck)
mix = vox + mus * (0.86 - 0.39 * duck[:, None]) + fx * 0.78
mix = np.tanh(mix * 1.33) * 0.88
mix[-R:] *= np.linspace(1, 0, R)[:, None]
write(out / "pagos-master.wav", R, (mix * 32767).astype("int16"))
