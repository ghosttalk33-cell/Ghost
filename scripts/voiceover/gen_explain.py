import json, sys, re, torch, torchaudio as ta
from chatterbox.mtl_tts import ChatterboxMultilingualTTS
from faster_whisper import WhisperModel
key = sys.argv[1]
lines = json.load(open('explain_lines.json'))[key]
m = ChatterboxMultilingualTTS.from_pretrained(device="cpu")
asr = WhisperModel("medium", device="cpu", compute_type="int8")
norm = lambda s: re.sub(r"[^a-z0-9 ]+", " ", s.lower()).split()
meta = []
for i, t in enumerate(lines):
    best = None
    for seed in range(1, 9):
        torch.manual_seed(seed)
        wav = m.generate(t, language_id="nl", audio_prompt_path="ref_ronnie.wav", exaggeration=0.45, cfg_weight=0.5, temperature=0.7)
        ta.save('tmpx.wav', wav, m.sr)
        segs = list(asr.transcribe('tmpx.wav', language='nl', word_timestamps=True)[0])
        hyp = ' '.join(s.text for s in segs).strip()
        words = [(w.start, w.end) for s in segs for w in s.words]
        ref, h = norm(t), norm(hyp)
        overlap = len(set(ref) & set(h)) / max(1, len(set(ref)))
        extra = len(h) - len(ref)
        score = overlap - max(0, extra) * 0.1
        print(key, i, seed, round(wav.shape[-1] / m.sr, 2), round(score, 2), hyp, flush=True)
        if best is None or score > best[0]: best = (score, wav.clone(), words, hyp)
        if overlap >= 0.85 and extra <= 1: break
    sc, wav, words, hyp = best
    # trim to the spoken part (+ small tails) so hallucinated tails are cut
    end = min(wav.shape[-1], int((words[-1][1] + 0.25) * m.sr)) if words else wav.shape[-1]
    wav = wav[..., :end]
    ta.save(f'ex_{key}_{i}.wav', wav, m.sr)
    meta.append({'text': t, 'dur': wav.shape[-1] / m.sr, 'speech': [words[0][0], words[-1][1]] if words else [0, wav.shape[-1] / m.sr], 'heard': hyp, 'score': sc})
json.dump(meta, open(f'ex_{key}.json', 'w'), ensure_ascii=False, indent=1)
