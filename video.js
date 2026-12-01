// Ghost: korte video's (reels, 9:16, 10 seconden) van de story-plaatjes, voor TikTok, Instagram Reels, YouTube Shorts en X.
// Opbouw: het story-plaatje komt zacht in beeld en zoomt langzaam in (7,5 s), dan schuift het slotbeeld
// "Join de groep" erin (3 s). Met een stil geluidsspoor, zodat elke app de video accepteert (muziek kies je zelf in de app).
// Heeft ffmpeg nodig. In Termux installeert Ghost dat zelf (pkg install ffmpeg); ontbreekt het, dan geeft make() null.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, exec } = require('child_process');

let has = null, checkedAt = 0;
function available() {
  if (has !== null && (has || Date.now() - checkedAt < 5 * 60e3)) return Promise.resolve(has);
  return new Promise(res => execFile('ffmpeg', ['-hide_banner', '-version'], { timeout: 15000 }, err => { has = !err; checkedAt = Date.now(); res(has); }));
}

// In Termux ffmpeg vanzelf installeren (eenmalig, op de achtergrond).
let installing = false;
function ensure() {
  available().then(ok => {
    if (ok || installing || !/com\.termux/.test(process.env.PREFIX || '')) return;
    installing = true;
    console.log('  🎬 Video-maker (ffmpeg) installeren (eenmalig, een paar minuten)…');
    exec('yes | pkg install -y ffmpeg', { timeout: 20 * 60e3, maxBuffer: 1e7 }, err => {
      installing = false; has = null;
      console.log(err ? '  ⚠ ffmpeg installeren lukte niet. Typ in Termux: pkg install ffmpeg' : '  ✅ Video-maker geïnstalleerd: Ghost maakt nu ook korte video\'s.');
    });
  });
}

// Eén video tegelijk (de telefoon niet overbelasten).
let queue = Promise.resolve();
function make(storyPng, endPng, opts = {}) {
  const job = queue.then(() => run(storyPng, endPng, opts));
  queue = job.catch(() => {});
  return job;
}

async function run(storyPng, endPng, { seconds = 10 } = {}) {
  if (!storyPng || !(await available())) return null;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ghost-video-'));
  try {
    const a = path.join(tmp, 'a.png'), b = path.join(tmp, 'b.png'), out = path.join(tmp, 'out.mp4');
    fs.writeFileSync(a, storyPng);
    const fps = 30, tEnd = endPng ? 3 : 0, x = endPng ? 0.5 : 0;
    const tA = Math.max(4, seconds - tEnd + x);
    const nA = Math.round(tA * fps), nB = Math.round(tEnd * fps);
    // zoompan op één (2× vergroot) beeld: vloeiende zoom zonder schokken, en het vergroten gebeurt maar één keer.
    const zoom = (n, amount, yBias) => `scale=2160:3840:flags=lanczos,zoompan=z='1+${amount}*on/${n}':x='iw/2-iw/zoom/2':y='(ih-ih/zoom)*${yBias}':d=${n}:s=1080x1920:fps=${fps},setsar=1`;
    let filter = `[0:v]${zoom(nA, 0.07, 0.35)},fade=t=in:st=0:d=0.4[va]`;
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', a];
    if (endPng) {
      fs.writeFileSync(b, endPng);
      args.push('-i', b);
      filter += `;[1:v]${zoom(nB, 0.04, 0.5)}[vb];[va][vb]xfade=transition=slideup:duration=${x}:offset=${(tA - x).toFixed(2)},fade=t=out:st=${(seconds - 0.4).toFixed(2)}:d=0.4,format=yuv420p[v]`;
    } else filter += `,fade=t=out:st=${(tA - 0.4).toFixed(2)}:d=0.4,format=yuv420p[v]`;
    args.push('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo',
      '-filter_complex', filter, '-map', '[v]', '-map', `${endPng ? 2 : 1}:a`,
      '-t', String(endPng ? seconds : tA), '-r', String(fps),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '64k', '-shortest', '-movflags', '+faststart', out);
    await new Promise((res, rej) => execFile('ffmpeg', args, { timeout: 5 * 60e3, maxBuffer: 1e7 }, (err, _o, se) => err ? rej(new Error(String(se || err.message).split('\n')[0])) : res()));
    return fs.readFileSync(out);
  } catch (e) { console.log('  ⚠ Video maken lukte niet: ' + e.message); return null; }
  finally { fs.rm(tmp, { recursive: true, force: true }, () => {}); }
}

module.exports = { make, available, ensure };
