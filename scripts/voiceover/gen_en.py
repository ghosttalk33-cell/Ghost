import json, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro("kokoro-v1.0.onnx", "voices-v1.0.bin")
for i, t in enumerate(json.load(open("lines.json"))["en"]):
    s, sr = k.create(t, voice="af_heart", speed=0.95, lang="en-us"); sf.write(f"en_{i}.wav", s, sr); print(i, round(len(s)/sr, 2), sr)
