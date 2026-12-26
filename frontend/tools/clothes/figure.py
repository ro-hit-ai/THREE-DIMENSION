# A body (him.json, her.json: read out of the running app by read-body.cjs), both in the man's rest pose, and how cloth is bound to it
import json,numpy as np
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
ss=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
norm=lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
class Figure:
    def __init__(s,who):
        o=json.load(open(f'{who}.json')); s.who=who; s.her=who=='her'; s.names=o['names']; s.parent=o['parent']; mat=lambda k:np.array(o[k]).reshape(-1,4,4).transpose(0,2,1)
        s.P=np.array(o['p']).reshape(-1,3); s.F=np.array(o['f']).reshape(-1,3); s.NB=len(s.names); j=np.array(o['j']).reshape(-1,4).astype(int); w=np.array(o['w']).reshape(-1,4)
        s.full=np.zeros((len(s.P),s.NB)); [np.add.at(s.full,(np.arange(len(s.P)),j[:,k]),w[:,k]) for k in range(4)]; s.full/=s.full.sum(1,keepdims=True)
        s.REST=np.linalg.inv(mat('inv')); s.J=s.REST[:,:3,3]; ST=mat('st'); s.arm=[i for i,n in enumerate(s.names) if any(k in n for k in('UpperArm','Forearm','Hand','Finger'))]
        M0=np.linalg.inv(ST[s.ix('Spine2')]); s.STAND=np.stack([M0@ST[i] if i in s.arm else np.eye(4) for i in range(s.NB)])
        s.A,s.E,s.H=({q:s.J[s.ix(f'{q}_{n}')] for q in 'LR'} for n in('UpperArm','Forearm','Hand'))
        s.foreW=sum(s.full[:,s.ix(f'{q}_{n}')] for q in 'LR' for n in('Forearm','Hand'))
        s.tree=BVHTree.FromPolygons([Vector(v) for v in s.P],[tuple(map(int,f)) for f in s.F])
        s.nz=-.028 if s.her else -.006; s.nrx,s.nrz=(.066,.068) if s.her else (.083,.084)   # the neck: middle, half width, half depth of a collar round it
        s.zc=-.022 if s.her else 0.                                                          # middle of the body, front to back
    def ix(s,n): return s.names.index('Bip01_'+n)
    def weights(s,X):
        out=np.zeros((len(X),s.NB))
        for i,x in enumerate(X):
            c,_,k,_=s.tree.find_nearest(Vector(x)); a,b,d=s.P[s.F[k]]; uv=np.linalg.lstsq(np.stack([b-a,d-a],1),np.array(c)-a,rcond=None)[0]; w=np.clip([1-uv.sum(),*uv],0,1); out[i]=w/w.sum()@s.full[s.F[k]]
        for q in 'LR': # cuffs go with the forearm: they do not turn with the hand
            k=[i for i,n in enumerate(s.names) if n.startswith('Bip01_'+q) and ('Hand' in n or 'Finger' in n)]; out[:,s.ix(q+'_Forearm')]+=out[:,k].sum(1); out[:,k]=0
        return out
    def pose(s,X,w,t):
        """arms t of the way down to where they hang; joints turn, they do not slide"""
        if t in(0,1): Ms=list(s.STAND) if t else [np.eye(4)]*s.NB
        else:
            Ms=[None if i in s.arm else np.eye(4) for i in range(s.NB)]
            def get(k):
                if Ms[k] is None:
                    pm=s.parent[k]; up=get(pm); L=np.linalg.inv(s.STAND[pm])@s.STAND[k]; q=Matrix(L[:3,:3].tolist()).to_quaternion(); R=np.array(Matrix.Identity(3).to_quaternion().slerp(q,t).to_matrix()); c=s.J[k]; m=np.eye(4); m[:3,:3]=R; m[:3,3]=c-R@c+t*(L[:3,:3]@c+L[:3,3]-c); Ms[k]=up@m
                return Ms[k]
            for k in range(s.NB): get(k)
        M=np.einsum('vb,bij->vij',w,np.stack(Ms)); return np.einsum('vij,vj->vi',M[:,:3,:3],X)+M[:,:3,3]
def edges(Q): return np.unique(np.sort(np.array([[f[i],f[(i+1)%len(f)]] for f in Q for i in range(len(f))]),1),axis=0)
def smoothW(w,E,n):
    deg=np.bincount(E.ravel(),minlength=len(w))[:,None]
    for _ in range(n): q=np.zeros_like(w); np.add.at(q,E[:,0],w[E[:,1]]); np.add.at(q,E[:,1],w[E[:,0]]); w=.5*w+.5*q/np.maximum(deg,1)
    return w
def lap(X,E,n,w):
    deg=np.bincount(E.ravel(),minlength=len(X))[:,None]
    for _ in range(n): q=np.zeros_like(X); np.add.at(q,E[:,0],X[E[:,1]]); np.add.at(q,E[:,1],X[E[:,0]]); X=X+(q/np.maximum(deg,1)-X)*.6*w[:,None]
    return X
def sewn(V):
    """where the sleeve is sewn on: > 0 is sleeve"""
    x,y=abs(V[...,0]),V[...,1]; return np.where(y<.9,-1,x-np.where(y>=1.24,.200-.015*(y-1.24)/.22,.2+.5*(1.24-y)))
