# The garment round the body, cut open, and the body it will hang on: an implicit surface, meshed
import bpy,numpy as np
bpy.utils.expose_bundled_modules()
import openvdb as vdb,bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from figure import sewn,ss
def seg(X,a,b): d=b-a; t=np.clip(((X-a)@d)/(d@d),0,1); return np.linalg.norm(X-a-t[...,None]*d,axis=-1),t
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def blur(f,n):
    for _ in range(n):
        for ax in range(3): f=.25*np.roll(f,1,ax)+.5*f+.25*np.roll(f,-1,ax)
    return f
class Space:
    def __init__(s,B,S):
        s.B,s.S=B,S; s.lo=np.array([-.72,.18,-.42]); s.n=n=np.ceil(np.array([1.44,1.45,.84])/S).astype(int); s.X=X=np.stack(np.meshgrid(*[s.lo[i]+S*np.arange(n[i]) for i in range(3)],indexing='ij'),-1); P,F=B.P,B.F
        keep=(B.foreW[F].max(1)<.35)&(P[F][:,:,1].min(1)>.70)&~((P[F][:,:,1].max(1)>1.475)&(abs(P[F][:,:,0]).max(1)<.105)); tri=P[F[keep]]
        tree=BVHTree.FromPolygons([Vector(v) for v in P],[tuple(map(int,f)) for f in F[keep]]); s.D=np.full(n,.06); s.SIDE=np.zeros(n); near=np.zeros(n,bool)
        q=np.concatenate([tri[:,0]*(1-a-b)+tri[:,1]*a+tri[:,2]*b for a in np.linspace(0,1,14) for b in np.linspace(0,1,14) if a+b<=1.0001]); near[tuple(np.unique(np.clip(((q-s.lo)/S).astype(int),0,n-1),axis=0).T)]=True
        for _ in range(int(.05/S)+1):
            for ax in range(3): near=near|np.roll(near,1,ax)|np.roll(near,-1,ax)
        for i in np.argwhere(near):
            i=tuple(i); r=tree.find_nearest(Vector(X[i]),.06)
            if r[3] is not None: s.D[i]=r[3]; s.SIDE[i]=1 if (X[i]-np.array(r[0]))@np.array(r[1])>=0 else -1
        z=B.zc; s.core=np.minimum(seg(X,np.array([0,.80,.01+z]),np.array([0,1.52,-.01+z]))[0]-(.065 if B.her else .075),seg(X,np.array([-.12,1.38,-.02+z*.5]),np.array([.12,1.38,-.02+z*.5]))[0]-(.055 if B.her else .07))
        s.core=np.minimum(s.core,np.maximum(abs(X[...,1]-.75)-.07,(np.sqrt((X[...,0]/.14)**2+((X[...,2]-z)/.10)**2)-1)*.10)) # the body is closed below
    def solid(s,ease,r3,skirt=None):
        X,B,D=s.X,s.B,s.D; R0=.022; out=(D>R0)&(s.core>0); seen=np.zeros(s.n,bool); seen[0]=seen[-1]=seen[:,-1]=True
        while True:
            c=seen.sum(); new=seen.copy()
            for ax in range(3):
                for sh in(1,-1): new|=np.roll(new,sh,ax)&out
            seen=new
            if seen.sum()==c: break
        f=np.clip(np.minimum(np.where(seen,D-ease,np.where((D<R0)&(s.SIDE!=0),D*s.SIDE-ease,-.03)),s.core),-.03,.05); BL=(.0065/s.S)**2
        fill=((1.36,-.075,.06),(1.405,-.066,.058),(1.45,-.055,.046),(1.42,.0,.05),(1.45,-.01,.042)) if B.her else ((1.36,-.05,.068),(1.405,-.045,.066),(1.45,-.036,.05),(1.38,.05,.066),(1.42,.035,.058),(1.45,.02,.045))
        for y,z,r in fill: f=smin(f,seg(X,np.array([-.055,y,z]),np.array([.055,y,z]))[0]-r-ease,.03)
        f=blur(f,max(1,round(14*BL)))
        for q in 'LR':
            A,E,H=B.A[q],B.E[q],B.H[q]; r1,r2,r_=r3; d1,t1=seg(X,A*[.82,1,1],E); d2,t2=seg(X,E,H+.04*(H-E)); f=smin(f,smin(d1-(r1+(r2-r1)*t1),d2-(r2+(r_-r2)*t2),.02),.035)
            k=np.sign(H[0]); d3,t3=seg(X,np.array([k*.05,1.462,-.022+.4*B.zc]),np.array([k*.185,1.420,-.024])); f=smin(f,d3-((.030 if B.her else .034)+.012*t3+ease),.04)
        if skirt:
            y0,hem,(dx,dz),wave=skirt; y=np.clip((y0-X[...,1])/(y0-hem),0,1); w,d,cz=(.140,.114,-.016) if B.her else (.158,.135,.012); hip=(.03*np.sin(np.clip((y0-X[...,1])/.24,0,1)*np.pi/2) if B.her else 0)
            zz=X[...,2]-(cz-.006*y); r=np.sqrt((X[...,0]/(w+hip+ease+dx*y**.7))**2+(zz/(d+hip*.6+ease+dz*y**.7))**2); sk=(r-1)*np.minimum(w+hip+dx*y**.7,d+hip*.6+dz*y**.7)
            if wave: sk=sk-wave*ss(0,.5,y)*np.sin(np.arctan2(X[...,0],zz)*22)
            f=smin(f,np.maximum(sk,X[...,1]-y0),.05)
        air=np.zeros(s.n,bool); air[0]=air[-1]=air[:,-1]=air[:,0]=True
        while True: # hollows inside are filled: only the outside is cloth
            c=air.sum()
            for ax in range(3):
                for sh in(1,-1): air|=np.roll(air,sh,ax)&(f>0)
            if air.sum()==c: break
        return blur(np.where((f>0)&~air,-s.S,f),max(1,round(2*BL)))
    def mesh(s,f):
        G=vdb.FloatGrid(1.0); G.copyFromArray(f.astype(np.float32)); G.transform=vdb.createLinearTransform(s.S); v,q=G.convertToQuads(0.0); v=v+s.lo; q=q.astype(int); t=v[q[:,:3]]; return v,(q if (t[:,0]*np.cross(t[:,1],t[:,2])).sum()>0 else q[:,::-1])
def radii(B,c): r=(.057,.046,.036) if B.her else (.071,.057,.042); return tuple(x+c['arm']+(c['ease']-.013)*.5 for x in r)
def opening(B,c,V):
    """> 0 where the front is open: the V above the button, the cut away corners below it, or two edges"""
    x,y,z=abs(V[:,0]),V[:,1],V[:,2]; f=np.full(len(V),-1.); fr=z>B.zc
    if c['front']=='open': g=c['gap'][0]+(c['gap'][1]-c['gap'][0])*ss(.95,1.42,y); f=np.where(fr,g-x,f)
    if c['front']=='v':
        b=c['button']; w=np.where(y>b,vee(c,y),-.01); f=np.where(fr,w-x,f)
        if c['cutaway']: low=min([b-.03]+[h-.02 for _,h in c['buttons']]); f=np.where(fr&(y<low),c['cutaway']*np.clip((low-y)/(low-c['hem']),0,1)**2.2-x+1e-4,f)
    return f
def vee(c,y): t=np.clip((y-c['button'])/(1.50-c['button']),0,1.1); return .078*t**.92
def neckline(B,c,V): z=V[:,2]-(B.nz+.006); return np.where((abs(V[:,0])<.14)&(V[:,1]>1.40),(V[:,1]-(1.530+(-.004 if B.her else 0)-c['neck']-.55*z))/1.14,-1)
def hemline(B,c,V):
    h=np.full(len(V),c['hem'])
    if c['points']: h=np.where(V[:,2]>B.zc,h-c['points']*np.clip(1-abs(abs(V[:,0])-.045)/.075,0,1)+.0*V[:,0],h+.01)
    return h-V[:,1]
def armhole(V): return np.where(V[:,1]>.9,sewn(V)+.022,-1)
def cuffs(B,c,V,q): E,H=B.E[q],B.H[q]; d=H-E; k=np.sign(H[0]); on=(V[:,0]*k>.36)&(V[:,1]>.9)|(V[:,0]*k>.45); return np.where(on,(V-E)@d/np.linalg.norm(d)-c['sleeve']*np.linalg.norm(d),-1)
def clip(V,Q,field,eps):
    """drops what lies where field(V) > 0, with a clean edge along field = 0"""
    f=field(V); f=np.where(abs(f)<eps,0,f); V=list(map(tuple,V)); new={}; out=[]
    def mid(a,b):
        k=(min(a,b),max(a,b))
        if k not in new: t=f[a]/(f[a]-f[b]); new[k]=len(V); V.append(tuple(np.array(V[a])*(1-t)+np.array(V[b])*t))
        return new[k]
    for q in Q:
        s=[f[i] for i in q]
        if max(s)<=0: out.append(list(q)); continue
        if min(s)>=0: continue
        p=[]
        for i,a in enumerate(q):
            b=q[(i+1)%len(q)]
            if f[a]<=0: p.append(a)
            if f[a]*f[b]<0 and abs(f[a]-f[b])<.2: p.append(mid(a,b))
        if len(p)>2: out.append(p)
    return np.array(V),out
def cut(B,c,V,Q,S):
    m=bpy.data.meshes.new('g'); m.from_pydata(np.asarray(V).tolist(),[],[list(map(int,q)) for q in Q]); b=bmesh.new(); b.from_mesh(m); bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],dist=1e-4,plane_co=(0,0,0),plane_no=(1,0,0)); b.verts.index_update(); V=np.array([v.co for v in b.verts]); V[abs(V[:,0])<2e-4,0]=0; Q=[[v.index for v in f.verts] for f in b.faces]; e=.12*S # first in half: the cuts are measured from the middle
    for fl in [lambda v:hemline(B,c,v),lambda v:v[:,1]-1.60,lambda v:neckline(B,c,v)]+([lambda v,q=q:cuffs(B,c,v,q) for q in 'LR'] if c['sleeve'] else [armhole])+([lambda v:opening(B,c,v)] if c['front']!='closed' else []): V,Q=clip(V,Q,fl,e)
    m=bpy.data.meshes.new('g'); m.from_pydata(V.tolist(),[],Q); b=bmesh.new(); b.from_mesh(m); al=lambda:b.verts[:]+b.edges[:]+b.faces[:]
    bmesh.ops.bisect_plane(b,geom=al(),dist=1e-4,plane_co=(0,0,0),plane_no=(1,0,0)); bmesh.ops.remove_doubles(b,verts=b.verts[:],dist=.1*S)
    top=c['slit'] or (min([c['button']-.03]+[h-.02 for _,h in c['buttons']]) if c['cutaway'] else 0)
    bmesh.ops.split_edges(b,edges=[e for e in b.edges if all(abs(v.co.x)<1e-5 and v.co.z>B.zc and v.co.y<top for v in e.verts)])
    if c['sides']:
        bmesh.ops.bisect_plane(b,geom=al(),dist=1e-4,plane_co=(0,0,B.zc),plane_no=(0,0,1)); bmesh.ops.split_edges(b,edges=[e for e in b.edges if all(abs(v.co.z-B.zc)<1e-5 and abs(v.co.x)<.4 and v.co.y<c['sides'] for v in e.verts)])
    seen=set(); parts=[]
    for v0 in b.verts:
        if v0 in seen: continue
        st=[v0]; seen.add(v0); comp=[]
        while st:
            v=st.pop(); comp.append(v)
            for e in v.link_edges:
                o=e.other_vert(v)
                if o not in seen: seen.add(o); st.append(o)
        parts.append(comp)
    big=set(max(parts,key=len)); bmesh.ops.delete(b,geom=[v for v in b.verts if v not in big or not v.link_faces],context='VERTS'); b.verts.index_update(); return np.array([v.co for v in b.verts]),[[v.index for v in f.verts] for f in b.faces]
def garment(B,c,S,collider=False):
    sp=Space(B,S); f=sp.solid(c['ease'],radii(B,c),(c['start']+(.03 if B.her else 0),c['hem']-.02,c['flare'],c['wave']) if c['flare'] else None); V,Q=sp.mesh(f); r=cut(B,c,V,Q,S)
    return (*r,*sp.mesh(sp.solid(.004,tuple(x-.013 for x in radii(B,dict(arm=0,ease=.013))))) ) if collider else r
