import json, numpy as np, soundfile as sf
from TTS.utils.synthesizer import Synthesizer
d = "nl/tts_models--nl--css10--vits"
syn = Synthesizer(tts_checkpoint=f"{d}/model_file.pth.tar", tts_config_path=f"{d}/config.json", use_cuda=False)
syn.tts_model.length_scale = 0.92
for i, t in enumerate(json.load(open("lines.json"))["nl"]):
    w = np.array(syn.tts(t)); sf.write(f"nl_{i}.wav", w, syn.output_sample_rate); print(i, round(len(w)/syn.output_sample_rate, 2), syn.output_sample_rate)
