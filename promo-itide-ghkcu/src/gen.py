import soundfile as sf, numpy as np
from kokoro_onnx import Kokoro
T="Presenting G H K copper. Ninety-nine percent purity, from I-tide labs dot com. The gold standard. Trust the best."
k=Kokoro("../../tts/kokoro-v1.0.onnx","../../tts/voices-v1.0.bin")
for v in ["am_michael","am_fenrir","am_puck","am_onyx","bm_george","bm_fable"]:
    s,sr=k.create(T,voice=v,speed=1.12,lang="en-us"); sf.write(f"{v}.wav",s,sr); print(v,round(len(s)/sr,2))
