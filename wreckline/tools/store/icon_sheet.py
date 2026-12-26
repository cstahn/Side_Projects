"""Shows icon ideas as a phone shows them: big, 180, 60 and 40 pixels, with the corners iOS cuts. For store/icon-concepts-*.jpg.
  python tools/store/icon_sheet.py OUT.jpg [--variants icon-dark.png,icon-tinted.png] name=picture.png name=picture.png ..."""
import sys
from PIL import Image, ImageDraw, ImageFont
A = sys.argv[1:]; OUT = A.pop(0); V = []
if '--variants' in A: i = A.index('--variants'); V = A[i+1].split(','); del A[i:i+2]
PLATE, INK, W = (30, 33, 40), (200, 205, 214), 512
def cut(f, s, tint=None):
    im = Image.open(f).convert('RGBA'); k = 4; m = Image.new('L', (s*k, s*k), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, s*k-1, s*k-1), s*k*.2237, fill=255); m = m.resize((s, s), Image.LANCZOS)
    g = Image.new('RGBA', im.size); d = ImageDraw.Draw(g)          # the dark plate iOS puts behind a picture with holes
    for y in range(im.height): c = round(49-31*y/im.height); d.line((0, y, im.width, y), fill=(c, c, c+1, 255))
    im = Image.alpha_composite(g, im).convert('RGB').resize((s, s), Image.LANCZOS)
    if tint: im = Image.merge('RGB', [im.getchannel(0).point(lambda v, t=t: int(v*t/255)) for t in tint])
    return im, m
items = [a.split('=', 1) for a in A]; n = len(items)+(1 if V else 0); S = Image.new('RGB', (24+n*(W+24), 24+W+24+180+44), PLATE); d = ImageDraw.Draw(S)
try: font = ImageFont.truetype('DejaVuSans.ttf', 17)
except OSError: font = ImageFont.load_default()
def put(f, s, x, y, tint=None): im, m = cut(f, s, tint); S.paste(im, (x, y), m)
for i, (name, f) in enumerate(items):
    x = 24+i*(W+24); put(f, W, x, 24); put(f, 180, x, 48+W); put(f, 60, x+204, 48+W); put(f, 40, x+288, 48+W); d.text((x+204, 48+W+150), name, INK, font)
if V:
    x = 24+len(items)*(W+24); h = (W-24)//2; tints = [None, None] if len(V) < 2 else [None, (255, 190, 120)]
    for k, f in enumerate(V): put(f, h, x+k*(h+24), 24, tints[k]); put(f, 180, x+k*(h+24), 24+h+24, tints[k]); put(f, 60, x+k*(h+24), 24+h+24+204, tints[k])
    d.text((x, 48+W+150), 'dark and tinted, about as iOS shows them', INK, font)
S.save(OUT, quality=92); print('saved', OUT, S.size)
