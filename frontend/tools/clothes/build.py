# Base garment + collider in the rest (A) pose, then cloth simulation while the arms come down. Saves sim.npz
import sys,time; sys.path.insert(0,'.')
import bpy,numpy as np
bpy.utils.expose_bundled_modules()
import openvdb as vdb
from mathutils import Matrix,Vector
from mathutils.bvhtree import BVHTree
from body import body
T0=time.time(); say=lambda *a: print(f'[{time.time()-T0:.0f}s]',*a,flush=True)
B=body('models/male08/male08.glb'); P,F,W,JI=B['p'],B['f'],B['w'],B['j']; NB=len(B['names']); ix=lambda n:B['names'].index('Bip01_'+n); REST=np.linalg.inv(B['inv']); J=REST[:,:3,3]
A,E,H={},{},{}
for s in 'LR': A[s],E[s],H[s]=J[ix(s+'_UpperArm')],J[ix(s+'_Forearm')],J[ix(s+'_Hand')]
full=np.zeros((len(P),NB)); np.put_along_axis(full,JI,0,1)
for k in range(JI.shape[1]): full[np.arange(len(P)),JI[:,k]]+=W[:,k]
foreW=sum(full[:,ix(f'{s}_{n}')] for s in 'LR' for n in('Forearm','Hand'))
def seg(X,a,b): d=b-a; t=np.clip(((X-a)@d)/(d@d),0,1); return np.linalg.norm(X-a-t[...,None]*d,axis=-1),t
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def blur(f,n):
    for _ in range(n):
        for ax in range(3): f=.25*np.roll(f,1,ax)+.5*f+.25*np.roll(f,-1,ax)
    return f
S=float(sys.argv[1]); lo=np.array([-.72,.30,-.30]); n=np.ceil(np.array([1.44,1.33,.63])/S).astype(int); BL=(.0065/S)**2; g=[lo[i]+S*np.arange(n[i]) for i in range(3)]
X=np.stack(np.meshgrid(*g,indexing='ij'),-1)
# body torso without collar, rolled sleeves and hands: distance to it
keep=(foreW[F].max(1)<.35)&(P[F][:,:,1].min(1)>.70)&~((P[F][:,:,1].max(1)>1.475)&(abs(P[F][:,:,0]).max(1)<.105))
tree=BVHTree.FromPolygons([Vector(v) for v in P],[tuple(map(int,f)) for f in F[keep]])
SIDE=np.zeros(n); near=np.zeros(n,bool); D=np.full(n,.06); tri=P[F[keep]]; q=np.concatenate([tri[:,0]*(1-a-b)+tri[:,1]*a+tri[:,2]*b for a in np.linspace(0,1,14) for b in np.linspace(0,1,14) if a+b<=1.0001])
idx=np.unique(np.clip(((q-lo)/S).astype(int),0,n-1),axis=0); near[tuple(idx.T)]=True
for _ in range(int(.06/S)+1):
    for ax in range(3): near=near|np.roll(near,1,ax)|np.roll(near,-1,ax)
for i in np.argwhere(near):
    r=tree.find_nearest(Vector(X[tuple(i)]),.06)
    if r[3] is not None: D[tuple(i)]=r[3]; SIDE[tuple(i)]=1 if (X[tuple(i)]-np.array(r[0]))@np.array(r[1])>=0 else -1
say('distances',near.sum())
core=np.minimum(seg(X,np.array([0,.80,.01]),np.array([0,1.52,-.01]))[0]-.075,seg(X,np.array([-.12,1.38,-.02]),np.array([.12,1.38,-.02]))[0]-.07)
def solid(ease,r3,skirt):
    d=D-ease; R0=.022; out=(D>R0)&(core>0); seen=np.zeros(n,bool); seen[0]=seen[-1]=seen[:,-1]=True
    while True: # what the air reaches
        c=seen.sum(); new=seen.copy()
        for ax in range(3):
            for sh in(1,-1): new|=np.roll(new,sh,ax)&out
        seen=new&(out|seen)
        if seen.sum()==c: break
    f=np.where(seen,d,np.where((D<R0)&(SIDE!=0),D*SIDE-ease,-.03)); f=np.minimum(f,core)
    f=np.clip(f,-.03,.05)
    for y,z,r in((1.36,-.05,.068),(1.405,-.045,.066),(1.45,-.036,.05),(1.38,.05,.066),(1.42,.035,.058),(1.45,.02,.045)): f=smin(f,seg(X,np.array([-.055,y,z]),np.array([.055,y,z]))[0]-r-ease,.03)
    f=blur(f,max(1,round(14*BL)))
    for s in 'LR':
        a=A[s]*[.82,1,1]; r1,r2,r3_=r3
        d1,t1=seg(X,a,E[s]); d2,t2=seg(X,E[s],H[s]+.04*(H[s]-E[s]))
        arm=smin(d1-(r1+(r2-r1)*t1),d2-(r2+(r3_-r2)*t2),.02); f=smin(f,arm,.035)
    # shoulders of a tailored coat: a line from the neck out to the sleeve head
    for s in(1,-1):
        d3,t3=seg(X,np.array([s*.05,1.462,-.022]),np.array([s*.185,1.420,-.024])); f=smin(f,d3-(.034+.012*t3+ease),.04)
    if skirt:
        y=np.clip((1.12-X[...,1])/(1.12-.44),0,1); ax,az=.158+ease+.075*y**.7,.135+ease+.07*y**.7; cz=.012-.006*y
        r=np.sqrt((X[...,0]/ax)**2+((X[...,2]-cz)/az)**2); sk=(r-1)*np.minimum(ax,az); sk=np.maximum(sk,X[...,1]-1.12); f=smin(f,sk,.05)
    return blur(f,max(1,round(2*BL)))
def mesh(f):
    G=vdb.FloatGrid(1.0); G.copyFromArray(f.astype(np.float32)); G.transform=vdb.createLinearTransform(S); v,q=G.convertToQuads(0.0); v=v+lo; q=q.astype(int); t=v[q[:,:3]]; vol=(t[:,0]*np.cross(t[:,1],t[:,2])).sum(); return v,(q if vol>0 else q[:,::-1])
V,Q=mesh(solid(.013,(.076,.060,.042),True)); say('garment',V.shape,Q.shape)
CV,CQ=mesh(solid(.004,(.062,.050,.034),False)); say('collider',CV.shape)

import bmesh
def cut(v,q):
    m=bpy.data.meshes.new('g'); m.from_pydata(v.tolist(),[],q.tolist()); b=bmesh.new(); b.from_mesh(m)
    def bis(co,no,ok=lambda v:True):
        fs=[f for f in b.faces if ok(f.verts[0].co)]; g=set(fs)|{e for f in fs for e in f.edges}|{v for f in fs for v in f.verts}
        bmesh.ops.bisect_plane(b,geom=list(g),dist=1e-4,plane_co=co,plane_no=no,clear_outer=True)
    bis((0,.46,0),(0,-1,0)); bis((0,1.60,0),(0,1,0))
    for s in 'LR': d=H[s]-E[s]; bis(E[s]+.95*d,d,lambda v,k=np.sign(H[s][0]): v.x*k>.36 and v.y>.9 or v.x*k>.45)
    bis((0,1.530,0),(0,1,.55),lambda v:abs(v.x)<.13 and v.y>1.40)
    g=b.verts[:]+b.edges[:]+b.faces[:]
    r=bmesh.ops.bisect_plane(b,geom=list(g),dist=1e-4,plane_co=(0,0,0),plane_no=(1,0,0))
    slit=[e for e in b.edges if all(abs(v.co.x)<1e-5 and v.co.z>0 and v.co.y<.90 for v in e.verts)]
    bmesh.ops.split_edges(b,edges=slit)
    # only the largest piece
    seen=set(); best=[]
    for v0 in b.verts:
        if v0 in seen: continue
        st=[v0]; seen.add(v0); comp=[]
        while st:
            v=st.pop(); comp.append(v)
            for e in v.link_edges:
                o=e.other_vert(v)
                if o not in seen: seen.add(o); st.append(o)
        if len(comp)>len(best): best=comp
    keep_=set(best); bmesh.ops.delete(b,geom=[v for v in b.verts if v not in keep_ or not v.link_faces],context='VERTS')
    b.verts.index_update(); return np.array([v.co for v in b.verts]),[[v.index for v in f.verts] for f in b.faces]
for x_ in(.06,.09,.12,.15): print('shoulder height',x_,V[(abs(V[:,0]-x_)<.008)&(abs(V[:,2]+.02)<.02)][:,1].max())
V,Q=cut(V,Q); say('cut',V.shape,len(Q))
import pickle; pickle.dump(dict(V=V,Q=Q,CV=CV,CQ=CQ.tolist()),open(sys.argv[2],'wb'))
