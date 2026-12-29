"""Neutrale, lokal gerechnete Stimme (Kokoro, deutsche Stimme aus Voxhelm). Liest je Zeile {"text","aus"}."""
import json, os, shutil, sys
from pathlib import Path
V = Path(sys.argv[1]); sys.dont_write_bytecode = True; sys.path.insert(0, str(V))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "voxhelm_project.settings")
from synthesis import kokoro
from synthesis.service import SynthesizeParams
o = V / "var/kokoro"
s = kokoro.KokoroBackend(models={"martin": kokoro.KokoroModelConfig("martin", o / "kokoro-martin.onnx", o / "voices-martin.npz", "martin", "de")}, default_voice="martin")
for z in sys.stdin:
    d = json.loads(z); e = s.synthesize(d["text"], SynthesizeParams("kokoro", "martin", "de", d.get("tempo", 1.0), routing=False))
    shutil.move(e.audio_path, d["aus"]); print("FERTIG", e.duration_seconds, flush=True)
