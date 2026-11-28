# build_vo.py <film> <lang> <bpm> <min_beats,...>   -> <film>/vo.json + film.json duration + copies line wavs
import sys, json, math, shutil, soundfile as sf
film, lang, bpm, mins = sys.argv[1], sys.argv[2], float(sys.argv[3]), [int(x) for x in sys.argv[4].split(',')]
T = '/tmp/claude-0/-home-user-Ghost/12e96f2c-a8d5-506e-9ddb-ad323e7c010f/scratchpad/tts/'
lines = json.load(open(T + 'lines.json'))[lang]
per = 60 / bpm
slots, durs = [], []
for i, t in enumerate(lines):
    d = sf.info(f'{T}{lang}_{i}.wav').duration; durs.append(d)
    need = math.ceil((d + 0.25) / per + 0.3 + 0.9)       # lead-in 0.3 beat, 0.9 beat breath before the next cut
    slots.append(max(mins[i], need))
tot = sum(slots); pad = (-tot) % 4; slots[-1] += pad; tot += pad
starts = [sum(slots[:i]) for i in range(len(slots))]
json.dump({'bpm': bpm, 'slots': slots, 'starts': starts, 'lines': lines, 'durs': durs, 'lead': 0.3}, open(f'{film}/vo.json', 'w'), indent=1, ensure_ascii=False)
fj = json.load(open(f'{film}/film.json')); fj['duration'] = round(tot * per, 4); fj['poster'] = round((starts[-1] + 2.5) * per, 2)
json.dump(fj, open(f'{film}/film.json', 'w'), indent=1, ensure_ascii=False)
import os; os.makedirs(f'{film}/audio/vo_lines', exist_ok=True)
for i in range(len(lines)): shutil.copy(f'{T}{lang}_{i}.wav', f'{film}/audio/vo_lines/{i}.wav')
print(film, 'slots', slots, 'beats', tot, 'seconds', round(tot * per, 2))
