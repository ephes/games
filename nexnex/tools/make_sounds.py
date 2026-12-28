#!/usr/bin/env python3
"""Synthesises every sound effect into assets/audio/*.wav.

Needs numpy: python3 tools/make_sounds.py
"""

import wave
from pathlib import Path

import numpy as np

OUT = Path(__file__).resolve().parent.parent / "assets" / "audio"
RATE = 32000
rng = np.random.default_rng(28)


def time(length):
    return np.arange(int(length * RATE)) / RATE


def sweep(length, *points):
    """Phase of a tone gliding through (position 0-1, hertz) points."""
    t = np.linspace(0, 1, int(length * RATE))
    hz = np.exp(np.interp(t, [p[0] for p in points], [np.log(p[1]) for p in points]))
    return 2 * np.pi * np.cumsum(hz) / RATE


def tri(phase):
    return 2 / np.pi * np.arcsin(np.sin(phase))


def fade(length, attack=0.004, curve=5.0):
    t = time(length)
    return np.minimum(t / attack, 1) * np.exp(-curve * t / length) * np.minimum((length - t) / 0.01, 1).clip(0)


def noise(length, low=None, high=None):
    n = int(length * RATE)
    spectrum = np.fft.rfft(rng.normal(size=n))
    hz = np.fft.rfftfreq(n, 1 / RATE)
    if low:
        spectrum *= 1 / (1 + (low / np.maximum(hz, 1)) ** 4)
    if high:
        spectrum *= 1 / (1 + (hz / high) ** 4)
    x = np.fft.irfft(spectrum, n)
    return x / np.abs(x).max()


def mix(*parts):
    """Adds (start in seconds, samples) pairs."""
    n = max(int(s * RATE) + len(x) for s, x in parts)
    out = np.zeros(n)
    for s, x in parts:
        i = int(s * RATE)
        out[i : i + len(x)] += x
    return out


def bell(hz, length, curve=5.0, bright=0.35):
    """A small glassy bell."""
    t = time(length)
    x = np.zeros_like(t)
    for ratio, loud, quick in ((1, 1, 1), (2.0, bright, 1.6), (3.01, bright * 0.6, 2.4), (5.4, bright * 0.35, 4)):
        x += loud * np.sin(2 * np.pi * hz * ratio * t) * np.exp(-curve * quick * t / length)
    return x * np.minimum(t / 0.003, 1) * np.minimum((length - t) / 0.02, 1).clip(0)


def echo(x, delay=0.09, amount=0.35, times=3):
    return mix(*[(delay * i, x * amount**i) for i in range(times + 1)])


def save(name, x, peak=0.8):
    x = x / np.abs(x).max() * peak
    with wave.open(str(OUT / f"{name}.wav"), "wb") as f:
        f.setnchannels(1)
        f.setsampwidth(2)
        f.setframerate(RATE)
        f.writeframes((x * 32767).astype("<i2").tobytes())


C5, D5, E5, G5, A5, C6, E6, G6 = 523.3, 587.3, 659.3, 784.0, 880.0, 1046.5, 1318.5, 1568.0


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    save("jump", tri(sweep(0.16, (0, 230), (1, 520))) * fade(0.16, curve=4) + 0.12 * noise(0.16, 1500) * fade(0.16, curve=12))
    save("land", noise(0.11, None, 420) * fade(0.11, curve=6) + 0.6 * np.sin(sweep(0.11, (0, 150), (1, 70))) * fade(0.11))
    # The signature: two notes crossing each other, one up, one down.
    up = tri(sweep(0.24, (0, C5), (0.5, C6), (1, G6))) * fade(0.24, curve=4)
    down = np.sin(sweep(0.24, (0, G6), (0.5, C6), (1, C5))) * fade(0.24, curve=4)
    save("swap", echo(mix((0, up * 0.6 + down * 0.6), (0, 0.25 * noise(0.2, 3000) * fade(0.2, 0.05, 6)), (0.1, 0.5 * bell(C6 * 2, 0.35))), 0.07, 0.3, 2))
    save("fail", mix((0, tri(sweep(0.08, (0, 210), (1, 180))) * fade(0.08, curve=2)), (0.09, tri(sweep(0.1, (0, 170), (1, 140))) * fade(0.1, curve=3))))
    save("die", mix((0, tri(sweep(0.4, (0, 700), (0.3, 320), (1, 80))) * fade(0.4, curve=3.5)), (0, 0.5 * noise(0.3, 500, 5000) * fade(0.3, curve=8)), (0.05, 0.4 * bell(420, 0.5))))
    save("respawn", mix(*[(i * 0.05, bell(h, 0.35) * (0.5 + i * 0.15)) for i, h in enumerate((G5, C6, E6))]))
    save("glimmer", mix((0, bell(C6, 0.3, 6)), (0.045, 0.7 * bell(C6 * 1.5, 0.3, 6))))
    save("star", echo(mix(*[(i * 0.075, bell(h, 0.7, 4)) for i, h in enumerate((C5, E5, G5, C6, E6, G6))]), 0.16, 0.3, 2))
    save("lamp", echo(mix((0, bell(G5, 0.8, 4)), (0.1, bell(C6, 0.9, 4)), (0, 0.2 * noise(0.35, 800, 4000) * fade(0.35, 0.1, 4))), 0.13, 0.3, 2))
    save("spring", tri(sweep(0.3, (0, 160), (0.25, 620), (0.4, 480), (0.6, 760), (0.75, 640), (1, 900))) * fade(0.3, curve=3.5))
    save("plate", mix((0, 0.8 * noise(0.05, 600, 3000) * fade(0.05)), (0.01, tri(sweep(0.12, (0, 240), (1, 190))) * fade(0.12))))
    rumble = noise(0.4, 60, 500) * (0.6 + 0.4 * np.sin(2 * np.pi * 23 * time(0.4)))
    save("door", mix((0, rumble * fade(0.4, 0.04, 2)), (0.36, 0.9 * noise(0.1, None, 300) * fade(0.1))))
    save("crumble", mix(*[(i * 0.05, noise(0.09, 200 + 130 * (i % 3), 1800) * fade(0.09, curve=7) * (0.6 + 0.4 * (i % 2))) for i in range(6)]))
    save("lock", mix((0, noise(0.3, 700, 7000) * fade(0.3, curve=7)), (0, tri(sweep(0.25, (0, 300), (1, 70))) * fade(0.25)), *[(0.04 + i * 0.05, 0.45 * bell(h, 0.4)) for i, h in enumerate((1900, 2500, 2100, 3000))]))
    save("orb", np.sin(sweep(0.2, (0, 520), (1, 210))) * fade(0.2, 0.01, 4) + 0.3 * noise(0.2, 900, 2600) * fade(0.2, curve=8))
    save("pop", noise(0.12, 500, 3500) * fade(0.12, curve=8) + 0.6 * np.sin(sweep(0.12, (0, 420), (1, 130))) * fade(0.12))
    save("squish", mix((0, noise(0.22, 200, 1500) * fade(0.22, curve=6)), (0, tri(sweep(0.22, (0, 420), (0.4, 120), (1, 260))) * fade(0.22, curve=3))))
    save("thud", noise(0.2, None, 260) * fade(0.2, curve=6) + np.sin(sweep(0.2, (0, 120), (1, 48))) * fade(0.2, curve=4))
    save("break", mix(*[(d, noise(0.2, l, 5000) * fade(0.2, curve=9) * v) for d, l, v in ((0, 300, 1), (0.04, 900, 0.7), (0.1, 600, 0.5))], (0, np.sin(sweep(0.2, (0, 160), (1, 60))) * fade(0.2))))
    t = time(1.3)
    growl = tri(sweep(1.3, (0, 70), (0.3, 110), (1, 45)) + 3 * np.sin(2 * np.pi * 27 * t))
    save("roar", (growl + 0.5 * noise(1.3, 80, 900)) * np.minimum(t / 0.15, 1) * np.exp(-1.6 * t) * np.minimum((1.3 - t) / 0.1, 1).clip(0))
    save("boss_hit", mix((0, noise(0.35, 100, 3000) * fade(0.35, curve=6)), (0, tri(sweep(0.6, (0, 380), (0.3, 90), (1, 50))) * fade(0.6, curve=3)), (0.05, 0.5 * bell(C5, 0.7))))
    save("boom", np.sin(sweep(0.5, (0, 110), (1, 32))) * fade(0.5, curve=4) + 0.7 * noise(0.5, None, 350) * fade(0.5, curve=6))
    chord = [(i * 0.16, bell(h, 2.4, 3.2)) for i, h in enumerate((C5 / 2, G5 / 2, C5, E5, G5, C6, E6, G6))]
    save("dawn", echo(mix((0, 0.5 * noise(2.2, 1200, 7000) * fade(2.2, 0.9, 3)), *chord), 0.22, 0.35, 3))
    save("win", echo(mix(*[(d, bell(h, 0.9, 3.5)) for d, h in ((0, G5), (0.12, C6), (0.24, E6), (0.42, G6), (0.42, C6))]), 0.15, 0.3, 2))
    save("move", bell(E6, 0.07, 4, 0.1))
    save("pick", mix((0, bell(C6, 0.12, 4)), (0.05, bell(G6, 0.2, 4))))


if __name__ == "__main__":
    main()
