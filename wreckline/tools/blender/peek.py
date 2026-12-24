"""Quick look at a packed body in about a second (software renderer, no queue needed): for searching. The judge is studio.py, and the game's own shader in viewer.html.
  /opt/bvenv/bin/python tools/blender/peek.py out.png 34f,34r,side zebra|paint|clay --pack x.bin --mesh rivet [--size 900x500] [--drop 4,5 (parts taken off)] [--only 10] [--flip (triangles seen from behind in magenta)]
  [--wire (with clay)] [--hdri potsdamer_platz|...] [--ev 0] [--paint 8f1d14 --paint2 101014] [--true (cameras for a 4.65 m car, no fitting)]
  A camera of your own instead of a view: "(3,1,-4);(0,.6,0);50" (several: separated by |). Views: see cams.py. Needs gcc; light files in $WL_HDRI."""
import sys, ctypes, numpy as np, json, struct, os, warnings; from PIL import Image
O=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,O); from cams import VIEW, fit; import subprocess, tempfile
T=os.path.join(tempfile.gettempdir(),'wl-peek'); os.makedirs(T,exist_ok=True); SO=f'{T}/peek{int(os.path.getmtime(O+"/peek.c"))}.so'
if not os.path.exists(SO): subprocess.check_call(['gcc','-O3','-march=native','-ffast-math','-shared','-fPIC','-o',SO+str(os.getpid()),O+'/peek.c','-lm']); os.replace(SO+str(os.getpid()),SO)
L=ctypes.CDLL(SO); fp=ctypes.POINTER(ctypes.c_float); HD=os.environ.get('WL_HDRI','/tmp/claude-0/s/826104784036/scratchpad/hdri')
def hdr(p):
    d=open(p,'rb').read(); i=d.index(b'\n\n')+2; j=d.index(b'\n',i); s=d[i:j].split(); h,w=int(s[1]),int(s[3]); b=np.frombuffer(d,np.uint8,offset=j+1); k=0; out=np.zeros((h,w,4),np.uint8)
    for y in range(h):
        k+=4
        for c in range(4):
            x=0
            while x<w:
                n=int(b[k]); k+=1
                if n>128: out[y,x:x+n-128,c]=b[k]; k+=1; x+=n-128
                else: out[y,x:x+n,c]=b[k:k+n]; k+=n; x+=n
    return (out[...,:3]*(2.0**(out[...,3:].astype(np.float32)-136))).astype(np.float32)
def load(path,name):
    d=open(path,'rb').read(); n=struct.unpack('<I',d[4:8])[0]; e=json.loads(d[8:8+n])['meshes'][name]; b=8+n; v=e['vc']
    P=np.frombuffer(d,'<u2',v*4,b+e['pos']).reshape(-1,4)[:,:3]/65535*np.array(e['ext'])+np.array(e['lo']); N=np.frombuffer(d,'<i2',v*4,b+e['nrm']).reshape(-1,4)[:,:3]/32767 if e.get('n16') else np.frombuffer(d,'i1',v*4,b+e['nrm']).reshape(-1,4)[:,:3]/127
    C=np.frombuffer(d,'u1',v*4,b+e['col']).reshape(-1,4)/255; M=np.frombuffer(d,'u1',v*4,b+e['mat']).reshape(-1,4); I=np.frombuffer(d,'<u4' if e['i32'] else '<u2',e['ic'],b+e['idx']).reshape(-1,3); return P,N,C,M,I,e
lin=lambda c: np.where(c>.04045,((c+.055)/1.055)**2.4,c/12.92)
def main():
    a=[x for x in sys.argv[1:] if not x.startswith('--')]; opt=lambda k,d=None: sys.argv[sys.argv.index('--'+k)+1] if '--'+k in sys.argv else d
    out,views,mode=a[:3]; W,H=[int(x) for x in opt('size','900x500').split('x')]; ss=2; P,N,C,M,I,e=load(opt('pack'),opt('mesh','rivet')); lo=e['lo']; hi=[a+b for a,b in zip(e['lo'],e['ext'])]; C=C.copy(); C[:,:3]=lin(C[:,:3])
    if opt('drop'): dr=[int(x) for x in opt('drop').split(',')]; I=I[~np.isin(M[I[:,0],3],dr)]
    if opt('only'): dr=[int(x) for x in opt('only').split(',')]; I=I[np.isin(M[I[:,0],3],dr)]
    hf=HD+'/'+opt('hdri','potsdamer_platz')+'.hdr'; cf=T+'/'+os.path.basename(hf)[:-4]+'.npy'
    if not os.path.exists(cf): np.save(cf,hdr(hf))
    E=np.load(cf); 
    while E.shape[1]>1024: E=(E[::2,::2]+E[1::2,::2]+E[::2,1::2]+E[1::2,1::2])/4
    E=np.minimum(E,30); B=E
    while B.shape[1]>64: B=(B[::2,::2]+B[1::2,::2]+B[::2,1::2]+B[1::2,1::2])/4
    y=np.linspace(-1,1,B.shape[0]); w=np.cos((np.arange(32)+.5)/32*np.pi-np.pi/2)
    for _ in range(6): q=np.pad(B,((1,1),(0,0),(0,0)),'edge'); B=(np.roll(B,1,1)+B*2+np.roll(B,-1,1))/8+(q[:-2]+B*2+q[2:])/8
    E=np.ascontiguousarray(E,np.float32); B=np.ascontiguousarray(B,np.float32); ex=float(opt('ev',0)); k=.35/B.mean()*2**ex
    f32=lambda x: np.ascontiguousarray(x,np.float32); P,N,C=f32(P),f32(N),f32(C); M=np.ascontiguousarray(M,np.uint8); I=np.ascontiguousarray(I,np.int32); ptr=lambda x: x.ctypes.data_as(fp); hx=lambda h: f32(lin(np.array([int(h[i:i+2],16)/255 for i in (0,2,4)])))
    pa,pb=hx(opt('paint','8f1d14')),hx(opt('paint2','101014')); sh=[]
    for v in (views.split(',') if '(' not in views else views.split('|')):
        p,t,l=(VIEW[v] if '--true' in sys.argv else fit(v,e.get('meta',{}),lo,hi)) if v in VIEW else [eval(q) for q in v.split(';')]; p,t=np.array(p,float),np.array(t,float); fw=t-p; fw/=np.linalg.norm(fw); r=np.cross(fw,(0,1,0)); r/=np.linalg.norm(r); u=np.cross(r,fw); cam=f32(np.r_[p,r,u,fw,l/36*W*ss]); o=np.zeros((H*ss,W*ss,3),np.float32)
        L.draw(ptr(P),ptr(N),ptr(C),M.ctypes.data_as(ctypes.c_void_p),I.ctypes.data_as(ctypes.c_void_p),len(I),ptr(cam),W*ss,H*ss,dict(zebra=0,paint=1,clay=2)[mode],(0 if '--flip' in sys.argv else 1)+(2 if '--wire' in sys.argv else 0),ptr(E),E.shape[1],E.shape[0],ptr(B),B.shape[1],B.shape[0],ctypes.c_float(float(opt('rot',.25))),ptr(pa),ptr(pb),ptr(o))
        o=o.reshape(H,ss,W,ss,3)
        if mode=='paint': o=o*k; o=(o*(2.51*o+.03))/(o*(2.43*o+.59)+.14)
        o=np.clip(o.mean((1,3)),0,1); sh.append(Image.fromarray((255*np.where(o>.0031308,1.055*o**(1/2.4)-.055,12.92*o)).astype(np.uint8)))
    c=1 if len(sh)<2 else 2; S=Image.new('RGB',(W*c,H*(-(-len(sh)//c)))); [S.paste(im,((i%c)*W,(i//c)*H)) for i,im in enumerate(sh)]; S.save(out)
main()
