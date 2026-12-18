# build_explain.py <film> <key> <tts_dir>
# Lays the generated lines (ex_<key>_<i>.wav + ex_<key>.json) end to end with short pauses,
# writes <film>/vo.json (line start, length, word timings for captions), <film>/audio/vo.wav (48 kHz stereo)
# and sets film.json duration to whole 4/4 bars at 100 bpm so the music bed loops cleanly.
import sys, json, math, subprocess, numpy as np, soundfile as sf

film, key, T = sys.argv[1], sys.argv[2], sys.argv[3].rstrip('/') + '/'
meta = json.load(open(f'{T}ex_{key}.json'))
SR, GAP, LEAD, BPM = 48000, 0.32, 0.45, 100
lines, clips, t = [], [], LEAD
for i, m in enumerate(meta):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{T}ex_{key}_{i}.wav', '-af',
                          'highpass=f=70,acompressor=threshold=-20dB:ratio=3:attack=5:release=90,loudnorm=I=-16:TP=-2',
                          '-ar', str(SR), '-ac', '2', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2)
    dur = len(x) / SR
    s0, s1 = m['speech']
    toks = m.get('show', m['text']).split()
    weights = np.array([len(w.strip('.,:?!')) + 1.5 for w in toks], dtype=float)
    cum = np.concatenate([[0], np.cumsum(weights)]) / weights.sum()
    words = [{'w': w, 't': round(t + s0 + (s1 - s0) * cum[j], 3)} for j, w in enumerate(toks)]
    lines.append({'t0': round(t, 3), 'dur': round(dur, 3), 'text': m.get('show', m['text']), 'words': words})
    clips.append((t, x))
    t += dur + GAP
end = t + 2.2                                    # hold the end card
bar = 4 * 60 / BPM
total = math.ceil(end / bar) * bar
out = np.zeros((int(total * SR) + 1, 2), dtype=np.float32)
for t0, x in clips:
    a = int(t0 * SR); out[a:a + len(x)] += x[: len(out) - a]
sf.write(f'{film}/audio/vo.wav', out, SR, subtype='FLOAT')
json.dump({'lines': lines}, open(f'{film}/vo.json', 'w'), ensure_ascii=False, indent=1)
fj = json.load(open(f'{film}/film.json'))
fj.update({'duration': round(total, 3), 'poster': round(lines[0]['t0'] + 1.6, 2), 'variant': key})
json.dump(fj, open(f'{film}/film.json', 'w'), ensure_ascii=False, indent=1)
print(film, 'lines', len(lines), 'speech ends', round(end, 2), 'duration', round(total, 2))
