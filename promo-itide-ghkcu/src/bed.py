import numpy as np, soundfile as sf
sr=48000; D=8.6; t=np.arange(int(sr*D))/sr; out=np.zeros((len(t),2))
bpm=120; beat=60/bpm
def env(n,a,r): x=np.arange(n)/sr; return np.minimum(1,x/a)*np.exp(-x/r)
# pad chords Am F C G, one bar each (2s)
ch=[[57,60,64],[53,57,60],[48,52,55,60],[55,59,62]]
f=lambda m:440*2**((m-69)/12)
for b,c in enumerate(ch):
    s=int(b*2*sr); n=min(int(2.2*sr),len(t)-s)
    if n<=0: break
    x=np.arange(n)/sr; e=np.minimum(1,x/0.25)*np.minimum(1,(2.2-x)/0.4)
    for k,m in enumerate(c):
        for det in (-0.08,0.08):
            ph=2*np.pi*f(m+det/1)*x
            w=(np.sin(ph)+0.3*np.sin(2*ph))*e*0.05
            out[s:s+n,0 if det<0 else 1]+=w
# end: hold Am chord with shimmer from 8s
# soft kick + hat on beats up to 6s
for i in range(int(6/beat)):
    s=int(i*beat*sr); n=int(0.3*sr); x=np.arange(n)/sr
    k=np.sin(2*np.pi*(45+90*np.exp(-x*30))*x)*np.exp(-x*9)*0.35
    out[s:s+n]+=k[:,None]
    hs=int((i+0.5)*beat*sr); hn=int(0.05*sr)
    if hs+hn<len(t): out[hs:hs+hn]+=(np.random.randn(hn)*np.exp(-np.arange(hn)/sr*80)*0.04)[:,None]
# bass
for i in range(int(6/beat)*2):
    bar=int(i*beat/2//2); root=[45,41,36,43][min(bar,3)]
    s=int(i*beat/2*sr); n=int(beat/2*sr*0.9); x=np.arange(n)/sr
    out[s:s+n]+=(np.tanh(2*np.sin(2*np.pi*f(root)*x))*np.exp(-x*6)*0.08)[:,None]
# whoosh into end card at 6.0
s=int(5.6*sr); n=int(0.8*sr); x=np.arange(n)/sr; nz=np.random.randn(n)
from numpy.fft import rfft,irfft
out[s:s+n]+=(nz*np.sin(np.pi*x/0.8)**2*0.06)[:,None]
# impact at 6.04
s=int(6.04*sr); n=int(1.5*sr); x=np.arange(n)/sr
out[s:s+n]+=(np.sin(2*np.pi*(40+60*np.exp(-x*12))*x)*np.exp(-x*3)*0.4)[:,None]
fade=np.minimum(1,(D-t)/0.6)[:,None]; out*=fade
sf.write('bed.wav',out/np.abs(out).max()*0.5,sr)
