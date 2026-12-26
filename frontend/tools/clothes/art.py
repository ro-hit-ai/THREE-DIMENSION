# The embroidery: drawn here from scratch (vine border, small scattered flower), as height pictures 0..1
import numpy as np,math
from PIL import Image,ImageDraw,ImageFilter
SS=4
def canvas(w,h): im=Image.new('L',(w*SS,h*SS),0); return im,ImageDraw.Draw(im)
def leaf(d,x,y,a,l,w,wrap=None):
    pts=[]
    for i in range(25): t=i/24; pts.append((t*l,w*math.sin(math.pi*t**.8)))
    pts+= [(t*l,-w*math.sin(math.pi*t**.8)) for t in [i/24 for i in range(24,-1,-1)]]
    c,s=math.cos(a),math.sin(a); q=[(x+c*u-s*v,y+s*u+c*v) for u,v in pts]
    for o in((0,) if not wrap else(-wrap,0,wrap)): d.polygon([((u)*SS,(v+o)*SS) for u,v in q],fill=255); d.line([(x*SS,(y+o)*SS),((x+c*l*.8)*SS,(y+s*l*.8+o)*SS)],fill=90,width=SS)
def flower(d,x,y,r,n,wrap=None,turn=0):
    for o in((0,) if not wrap else(-wrap,0,wrap)):
        for k in range(n):
            a=turn+k*2*math.pi/n; leaf(d,x+math.cos(a)*r*.25,y+o+math.sin(a)*r*.25,a,r*.8,r*.24)
        d.ellipse([(x-r*.26)*SS,(y+o-r*.26)*SS,(x+r*.26)*SS,(y+o+r*.26)*SS],fill=255); d.ellipse([(x-r*.12)*SS,(y+o-r*.12)*SS,(x+r*.12)*SS,(y+o+r*.12)*SS],fill=120)
def dots(d,x,h,step,r):
    for k in range(-1,int(h/step)+2): y=k*step; d.ellipse([(x-r)*SS,(y-r)*SS,(x+r)*SS,(y+r)*SS],fill=255)
def done(im): im=im.resize((im.width//SS,im.height//SS),Image.LANCZOS); return np.asarray(im,float)/255
PX=2400 # pixels per metre
def border(width=.05,rep=.08):
    w,h=round(width*PX),round(rep*PX); im,d=canvas(w,h)
    for x in(.04,.96): d.rectangle([(w*x-1.6)*SS,0,(w*x+1.6)*SS,h*SS],fill=255)
    for x in(.115,.885): dots(d,w*x,h,h/12,2.6)
    pts=[(w/2+w*.17*math.sin(2*math.pi*y/h),y) for y in range(-4,h+5)]; d.line([(x*SS,y*SS) for x,y in pts],fill=255,width=int(3.2*SS),joint='curve')
    for k in range(12):
        y=(k+.5)/12*h; x=w/2+w*.17*math.sin(2*math.pi*y/h); s=1 if k%2 else -1; leaf(d,x,y,math.pi/2-s*1.05,w*.17,w*.04,h)
    for y,s in((.25,-1),(.75,1)): flower(d,w/2+s*w*.13,y*h,w*.21,8,h,.2)
    return done(im)
def buti(size=.07):
    n=round(size*PX); im,d=canvas(n,n)
    def one(x,y):
        for ox in(-n,0,n):
            for oy in(-n,0,n):
                X,Y=x+ox,y+oy
                if -40<X<n+40 and -60<Y<n+60: flower(d,X,Y-5,13,6,None,math.pi/6); d.line([(X*SS,(Y+6)*SS),(X*SS,(Y+30)*SS)],fill=255,width=2*SS); leaf(d,X,Y+24,-.6,15,3.6); leaf(d,X,Y+24,math.pi+.6,15,3.6)
    one(n*.25,n*.25); one(n*.75,n*.75); return done(im)
def tile(t,u,v): # bilinear, repeating; u,v in pixels
    h,w=t.shape; x0=np.floor(u).astype(int); y0=np.floor(v).astype(int); a,b=u-x0,v-y0; g=lambda i,j:t[(y0+j)%h,(x0+i)%w]
    return (g(0,0)*(1-a)+g(1,0)*a)*(1-b)+(g(0,1)*(1-a)+g(1,1)*a)*b
if __name__=='__main__':
    b=np.tile(border(),(3,1)); q=np.tile(buti(),(2,3))[:b.shape[0]]; q=np.pad(q,((0,b.shape[0]-q.shape[0]),(10,0))); Image.fromarray((np.concatenate([b,q],1)*255).astype('uint8')).save('art.png')
