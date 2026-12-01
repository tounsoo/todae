import json,glob,sys,os
from PIL import Image,ImageDraw,ImageFont
out=sys.argv[1]; os.makedirs(out+'/tree-motion',exist_ok=True)
def font(sz,bold=False):
    for p in ['/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf'%('-Bold' if bold else ''),'/usr/share/fonts/truetype/liberation/LiberationSans-%s.ttf'%('Bold' if bold else 'Regular')]:
        if os.path.exists(p): return ImageFont.truetype(p,sz)
    return ImageFont.load_default()
names={'chromium':'Chrome','webkit':'Safari (WebKit)','firefox':'Firefox'}
for f in sorted(glob.glob(out+'/frames/*.json')):
    d=json.load(open(f))
    for st in d['steps']:
        ims=[Image.open(fr['file']).convert('RGB') for fr in st['frames']]
        sc=0.75; ims=[im.resize((int(im.width*sc),int(im.height*sc)),Image.LANCZOS) for im in ims]
        w,h=ims[0].size; pad=12; top=44; bot=34
        W=pad+len(ims)*(w+pad); H=top+h+bot
        strip=Image.new('RGB',(W,H),'white'); dr=ImageDraw.Draw(strip)
        title=f"{d['which']} · {d['scenario']} · {names[d['engine']]}{' · reduced motion' if d['reduced'] else ''} · {st['label']} (timing slowed to 2400ms, linear, for stills only)"
        dr.text((pad,10),title,fill='black',font=font(20,True))
        for i,(im,fr) in enumerate(zip(ims,st['frames'])):
            x=pad+i*(w+pad); strip.paste(im,(x,top)); dr.rectangle([x,top,x+w-1,top+h-1],outline='#999')
            dr.text((x,top+h+6),fr['label'],fill='black',font=font(18))
        strip.save(f"{out}/tree-motion/{d['tag']}-{st['step']}.png",optimize=True)
print(len(glob.glob(out+'/tree-motion/*.png')),'strips')
