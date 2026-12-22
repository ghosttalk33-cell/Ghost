from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math
F7='/home/user/Ghost/promo-itide-brand/fonts/ui-700.ttf'; F5='/home/user/Ghost/promo-itide-brand/fonts/ui-500.ttf'
base=Image.open('last.png').convert('RGB'); W,H=base.size
fps=24; n=int(round((8.6-6.0417)*fps))
ease=lambda x:1-(1-max(0,min(1,x)))**3
for i in range(n):
    tt=i/fps
    z=1+0.05*ease(tt/2.5)
    im=base.resize((int(W*z),int(H*z)),Image.LANCZOS); l=(im.width-W)//2; im=im.crop((l,int((im.height-H)*0.3),l+W,int((im.height-H)*0.3)+H))
    ov=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(ov)
    # bottom gradient panel
    k=ease(tt/0.4)
    for y in range(H-330,H):
        a=int(235*k*min(1,(y-(H-330))/120)); d.line([(0,y),(W,y)],fill=(15,27,45,a))
    def ctext(txt,y,font,fill,p):
        e=ease(p); x=W/2; dy=(1-e)*30
        f=ImageFont.truetype(*font); w=d.textlength(txt,font=f)
        c=fill[:3]+(int(fill[3]*e),)
        d.text((x-w/2,y+dy),txt,font=f,fill=c)
        return w
    ctext('THE GOLD STANDARD',H-292,(F7,46),(232,190,92,255),(tt-0.05)/0.45)
    # chip
    p=ease((tt-0.25)/0.45)
    f=ImageFont.truetype(F7,60); a,b='itide','labs.com'; tw=d.textlength(a+b,font=f)
    cw,chh=tw+90,100; cx,cy=W/2,H-185+(1-p)*30
    d.rounded_rectangle([cx-cw/2,cy-chh/2,cx+cw/2,cy+chh/2],radius=50,fill=(255,255,255,int(255*p)))
    x=cx-tw/2; d.text((x,cy),a,font=f,fill=(31,95,191,int(255*p)),anchor='lm'); d.text((x+d.textlength(a,font=f),cy),b,font=f,fill=(15,27,45,int(255*p)),anchor='lm')
    ctext('Trust the best.',H-112,(F5,40),(255,255,255,255),(tt-0.75)/0.45)
    ctext('For research use only. Not for human consumption.',H-50,(F5,22),(180,195,215,255),(tt-0.9)/0.5)
    Image.alpha_composite(im.convert('RGBA'),ov).convert('RGB').save(f'end/{i:03d}.png')
print(n)
