# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["mlx-audio==0.6.13"]
# ///
"""Künstliche Stimme der Filme: Qwen3-TTS, auf dem eigenen Mac gerechnet. Start: uv run --script voice.py

Liest je Zeile {"text", "wer", "versuch", "aus"} und schreibt eine WAV-Datei.
Beide Stimmen sind erfunden: Die Vorlagen in voices/ hat Qwen3-TTS VoiceDesign aus einer Beschreibung erzeugt (siehe ../README.md).
"""
import json, sys
from pathlib import Path
import mlx.core as mx
import numpy as np
from huggingface_hub import snapshot_download
from mlx_audio.audio_io import write
from mlx_audio.tts.utils import load_model

MODELL = ("mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16", "a6eb4f68e4b056f1215157bb696209bc82a6db48")
VORLAGE = "Das ist Lampenfieber. Der große Leuchtturm ist aus. Nur Docht, die kleine Kerze, brennt noch. Docht kann seine Flamme werfen und ihr hinterherspringen. So kommt er über jeden Abgrund."


def putze(x, r):
    """Stille vorn und hinten weg, alle Sätze gleich laut."""
    n = r // 100
    e = np.sqrt((x[: len(x) // n * n].reshape(-1, n) ** 2).mean(1))
    da = np.flatnonzero(e > e.max() * 0.02)
    x = x[max(0, da[0] - 5) * n : (da[-1] + 9) * n].copy()
    laut = np.sqrt(np.mean(e[e > e.max() * 0.1] ** 2))
    x *= min(0.13 / laut, 0.97 / np.abs(x).max())
    b = r // 50
    x[-b:] *= np.linspace(1, 0, b)
    return x


m = load_model(Path(snapshot_download(MODELL[0], revision=MODELL[1])))
for z in sys.stdin:
    d = json.loads(z)
    mx.random.seed(d["versuch"])
    teile = list(m.generate(d["text"], ref_audio=str(Path(__file__).parent / "voices" / (d["wer"] + ".wav")), ref_text=VORLAGE, lang_code="german", max_tokens=250))
    r = teile[0].sample_rate
    write(d["aus"], putze(np.concatenate([np.array(t.audio, dtype=np.float32).reshape(-1) for t in teile]), r), r)
    print("FERTIG", d["aus"], flush=True)
