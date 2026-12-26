import sys,time,json,pickle; sys.path.insert(0,'.')
import bpy,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from body import body
T0=time.time(); say=lambda *a: print(f'[{time.time()-T0:.0f}s]',*a,flush=True)
B=body('models/male08/male08.glb'); P,F=B['p'],B['f']; NB=len(B['names']); ix=lambda n:B['names'].index('Bip01_'+n)
full=np.zeros((len(P),NB)); [np.add.at(full,(np.arange(len(P)),B['j'][:,k]),B['w'][:,k]) for k in range(4)]
z=pickle.load(open(next((a[5:] for a in sys.argv if a.startswith('base=')),'base.pkl'),'rb')); V,Q=z['V'],z['Q']
st=json.load(open('stand.json')); SM=np.array(st['m']).reshape(-1,4,4).transpose(0,2,1); M0=np.linalg.inv(SM[st['names'].index('Bip01_Spine2')])
arm=[i for i,n in enumerate(B['names']) if any(k in n for k in('UpperArm','Forearm','Hand','Finger'))]
STAND=np.stack([M0@SM[st['names'].index(n)] if i in arm else np.eye(4) for i,n in enumerate(B['names'])])
def weights(X,rounds=12,adj=None):
    t=BVHTree.FromPolygons([Vector(v) for v in P],[tuple(map(int,f)) for f in F]); out=np.zeros((len(X),NB))
    for i,x in enumerate(X):
        c,_,k,_=t.find_nearest(Vector(x)); a,b,d=P[F[k]]; m=np.stack([b-a,d-a],1); uv=np.linalg.lstsq(m,np.array(c)-a,rcond=None)[0]; w=np.clip([1-uv.sum(),*uv],0,1); w/=w.sum(); out[i]=w@full[F[k]]
    return out
def edges(Q): return np.unique(np.sort(np.array([[f[i],f[(i+1)%len(f)]] for f in Q for i in range(len(f))]),1),axis=0)
def smoothW(w,E,n):
    deg=np.bincount(E.ravel(),minlength=len(w))[:,None]
    for _ in range(n):
        s=np.zeros_like(w); np.add.at(s,E[:,0],w[E[:,1]]); np.add.at(s,E[:,1],w[E[:,0]]); w=.5*w+.5*s/np.maximum(deg,1)
    return w
def pose(X,w,t):
    # joint turn t of the way: arms rotate, not slide
    from mathutils import Matrix
    Ms=[]
    for i in range(NB):
        if i not in arm or t in(0,1): Ms.append(STAND[i] if t==1 else np.eye(4)); continue
        # chain from the shoulder: interpolate each bone's local turn
        Ms.append(None)
    if t not in(0,1):
        J=np.linalg.inv(B['inv']); par={}
        idx={j:k for k,j in enumerate(B['joints'])}
        for k,j in enumerate(B['joints']): par[k]=idx.get(B['parent'].get(j,-1),-1)
        def get(k):
            if Ms[k] is not None: return Ms[k]
            pm=par[k]; up=get(pm); L=np.linalg.inv(STAND[pm])@STAND[k]; q=Matrix(L[:3,:3].tolist()).to_quaternion(); R=np.array(Matrix.Identity(3).to_quaternion().slerp(q,t).to_matrix()); c=J[k][:3,3]; m=np.eye(4); m[:3,:3]=R; m[:3,3]=c-R@c+t*(L[:3,:3]@c+L[:3,3]-c); Ms[k]=up@m; return Ms[k]
        for k in range(NB): get(k)
    M=np.einsum('vb,bij->vij',w,np.stack(Ms)); return np.einsum('vij,vj->vi',M[:,:3,:3],X)+M[:,:3,3]
if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; up=lambda X:[(a,-c,b) for a,b,c in X]
    def obj(name,X,q): m=bpy.data.meshes.new(name); m.from_pydata(up(X),[],[tuple(map(int,f)) for f in q]); m.update(); o=bpy.data.objects.new(name,m); sc.collection.objects.link(o); return o
    CV,CQ=z['CV'],z['CQ']; cw=smoothW(weights(CV),edges(CQ),6); say('weights')
    low=F[(P[F][:,:,1].max(1)<.88)]; N=6; MOVE=30
    col=obj('body',CV,CQ); col.shape_key_add(name='rest')
    for k in range(1,N+1):
        s=col.shape_key_add(name=str(k)); s.data.foreach_set('co',np.array(up(pose(CV,cw,k/N))).ravel())
        for j in range(N+1): s.value=float(j==k); s.keyframe_insert('value',frame=3+MOVE*j/N)
    legs=obj('legs',P,low)
    for o in(col,legs): c=o.modifiers.new('c','COLLISION'); o.collision.thickness_outer=.003; o.collision.cloth_friction=8
    g=obj('coat',V,Q); gw=smoothW(weights(V),edges(Q),10); g.shape_key_add(name='rest')
    for k in range(1,N+1):
        s=g.shape_key_add(name=str(k)); s.data.foreach_set('co',np.array(up(pose(V,gw,k/N))).ravel())
        for j in range(N+1): s.value=float(j==k); s.keyframe_insert('value',frame=3+MOVE*j/N)
    s=g.shape_key_add(name='cut'); s.data.foreach_set('co',np.array(up(pose(V,gw,float(dict(a.split('=') for a in sys.argv[1:]).get('cut',.8))))).ravel()); s.value=0
    vg=g.vertex_groups.new(name='pin'); d=V[:,1]-(1.530-.55*V[:,2]); pin=np.where((abs(V[:,0])<.14),np.clip(1+d/.05,0,1),0)
    for s_ in 'LR':
        e,h=(np.linalg.inv(B['inv'])[ix(s_+n)][:3,3] for n in('_Forearm','_Hand')); t=(V-e)@(h-e)/((h-e)@(h-e)); on=(V[:,0]*np.sign(h[0])>.36)&(V[:,1]>.9)
        pin=np.maximum(pin,np.where(on,.8*np.clip((t-.86)/.07,0,1),0))
    for i in np.where(pin>0)[0]: vg.add([int(i)],float(pin[i]),'REPLACE')
    m=g.modifiers.new('cloth','CLOTH'); s=m.settings; A=dict(a.split('=') for a in sys.argv[1:]); f=lambda k,v:float(A.get(k,v))
    s.quality=int(f('q',7)); s.mass=f('mass',.25); s.tension_stiffness=s.compression_stiffness=f('ten',30); s.shear_stiffness=f('shear',12); s.bending_stiffness=f('bend',1.5); s.air_damping=1.5; s.tension_damping=s.compression_damping=s.shear_damping=8; s.bending_damping=.8
    s.rest_shape_key=g.data.shape_keys.key_blocks['cut']; s.shrink_min=-f('loose',.02); s.vertex_group_mass='pin'; s.pin_stiffness=3
    c=m.collision_settings; c.collision_quality=3; c.distance_min=.003; c.use_self_collision=bool(f('self',1)); c.self_distance_min=.003
    end=int(f('end',70)); m.point_cache.frame_end=end+2
    for fr in range(1,end+1): sc.frame_set(fr); fr%20==0 and say('frame',fr)
    e=g.evaluated_get(bpy.context.evaluated_depsgraph_get()); X=np.array([v.co for v in e.data.vertices]); X=np.stack([X[:,0],X[:,2],-X[:,1]],1)
    np.savez(A.get('out','sim.npz'),X=X); say('done',X.min(0),X.max(0))
