# place_vo.py <film>: put each line on the beat grid -> <film>/audio/vo.wav (48 kHz stereo)
import sys, json, subprocess, numpy as np, soundfile as sf
film = sys.argv[1]
B = json.load(open(f'{film}/beats.json')); V = json.load(open(f'{film}/vo.json')); F = json.load(open(f'{film}/film.json'))
SR = 48000; out = np.zeros((int(F['duration'] * SR) + SR, 2), dtype=np.float32)
for i, st in enumerate(V['starts']):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{film}/audio/vo_lines/{i}.wav', '-af', 'highpass=f=80,acompressor=threshold=-20dB:ratio=3:attack=5:release=80,loudnorm=I=-16:TP=-2',
                          '-ar', str(SR), '-ac', '2', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2)
    t0 = int((B['offset'] + (st + V['lead']) * B['period']) * SR)
    out[t0:t0 + len(x)] += x[: len(out) - t0]
    print(f'line {i} at {t0 / SR:.2f}s ({len(x) / SR:.2f}s)')
out = out[: int(F['duration'] * SR)]
sf.write(f'{film}/audio/vo.wav', out, SR, subtype='FLOAT')
