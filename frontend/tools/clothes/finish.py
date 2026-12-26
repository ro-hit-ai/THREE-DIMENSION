# From the simulated coat to what the app loads: a light mesh in the rest pose with weights, a normal map and a mask picture
import sys,time,pickle,struct,json; sys.path.insert(0,'.')
import bpy,numpy as np
from PIL import Image,ImageFilter
from mathutils.bvhtree import BVHTree
import sim,art
from sim import B,P,F,pose,edges,smoothW,ix,STAND
A=dict(a.split('=') for a in sys.argv[1:]); T0=time.time(); say=lambda *a: print(f'[{time.time()-T0:.0f}s]',*a,flush=True)
J=np.linalg.inv(B['inv'])[:,:3,3]; hi=pickle.load(open(A.get('hi','hi.pkl'),'rb')); lo=pickle.load(open('lo.pkl','rb')); X=np.load(A.get('sim','hi.npz'))['X']
ss=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
norm=lambda v: v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
fan=lambda Q: (np.array([[f[0],f[i],f[i+1]] for f in Q for i in range(1,len(f)-1)]),np.array([k for k,f in enumerate(Q) for i in range(1,len(f)-1)]))
def lap(X,E,n,w):
    deg=np.bincount(E.ravel(),minlength=len(X))[:,None]
    for _ in range(n): s=np.zeros_like(X); np.add.at(s,E[:,0],X[E[:,1]]); np.add.at(s,E[:,1],X[E[:,0]]); X=X+(s/np.maximum(deg,1)-X)*.6*w[:,None]
    return X
# ---- where the sleeve is sewn on: > 0 is sleeve ----
def sewn(V): x,y=abs(V[:,0]),V[:,1]; thr=np.where(y>=1.24,.200-.015*(y-1.24)/.22,.2+.5*(1.24-y)); return np.where(y<.9,-1,x-thr)
HV,HQ=hi['V'],hi['Q']; HE=edges(HQ); gw=smoothW(sim.weights(HV),HE,14); ref=pose(HV,gw,1.0)
near=np.exp(-(sewn(HV)/.05)**2)*ss(1.16,1.24,HV[:,1]); near=np.where(sewn(HV)>0,np.maximum(near,.9*np.exp(-(sewn(HV)/.07)**2)*ss(1.1,1.2,HV[:,1])),near)
X=X*(1-.85*near[:,None])+ref*.85*near[:,None]; X=lap(X,HE,26,np.clip(1.2*near,0,1)); X=lap(X,HE,2,np.ones(len(X)))
say('armholes tidied')
# ---- picture coordinates in metres ----
W_,H_=1.95,1.30; PW=int(A.get('px',2048)); PXM=PW/W_; PH=round(H_*PXM)
AX={s:(J[ix(s+'_UpperArm')],J[ix(s+'_Forearm')],J[ix(s+'_Hand')]) for s in 'LR'}
def armuv(V,s):
    a,e,h=AX[s]; l1,l2=np.linalg.norm(e-a),np.linalg.norm(h-e); d1,d2=(e-a)/l1,(h-e)/l2; t1,t2=(V-a)@d1,(V-e)@d2; k=ss(-.03,.03,t2)[:,None]; d=norm(d1*(1-k)+d2*k)
    t=np.where(t2>0,l1+t2,np.minimum(t1,l1)); c=np.where((t2>0)[:,None],e+np.outer(t2,d2),a+np.outer(np.minimum(t1,l1),d1)); o=V-c; up=np.array([.7*np.sign(h[0]),.7,0]); u=norm(up-(d@up)[:,None]*d); v=-np.cross(d,u); return np.arctan2((o*v).sum(1),(o*u).sum(1)),t
LEN=np.linalg.norm(AX['L'][1]-AX['L'][0])+np.linalg.norm(AX['L'][2]-AX['L'][1])
def corners(V,T,force=None): # per face corner: island, uv in metres, raw (angle, along)
    c=V[T].mean(1); arm=sewn(c)>0; left=c[:,0]>0; isl=np.where(~arm,0,np.where(left,1,2)) if force is None else force; uv=np.zeros((len(T),3,2)); raw=np.zeros((len(T),3,2))
    th=np.arctan2(V[:,0],V[:,2]); r=np.hypot(V[:,0],1.5*V[:,2]); v=V[:,1]-.46+ss(1.36,1.46,V[:,1])*.8*np.maximum(0,.2-r); tc=np.arctan2(c[:,0],c[:,2])
    a=th[T]; a=a+2*np.pi*np.round((tc[:,None]-a)/(2*np.pi)); raw0=np.stack([a,V[:,1][T]],-1); m=isl==0; raw[m]=raw0[m]; uv[m]=np.stack([.725+a/(2*np.pi)*1.40,.01+v[T]],-1)[m]
    for i,s in((1,'L'),(2,'R')):
        ph,t=armuv(V,s); pc,_=armuv(c,s); m=isl==i; a=ph[T]; a=a+2*np.pi*np.round((pc[:,None]-a)/(2*np.pi)); raw[m]=np.stack([a,t[T]],-1)[m]; uv[m]=np.stack([1.715+a/(2*np.pi)*.42,(.02 if i==1 else .67)+np.clip(LEN*.97-t[T],-.02,.62)],-1)[m]
    return isl,uv,raw
def raster(uv,attrs):
    out=np.zeros((PH,PW,attrs.shape[-1]),np.float32); hit=np.zeros((PH,PW),bool); q=uv*PXM; q[...,1]=PH-q[...,1]
    lo_=np.floor(q.min(1)).astype(int); hi_=np.ceil(q.max(1)).astype(int)
    for k in range(len(q)):
        x0,y0=np.maximum(lo_[k],0); x1,y1=min(hi_[k,0],PW-1),min(hi_[k,1],PH-1)
        if x1<x0 or y1<y0: continue
        xs,ys=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5); (ax,ay),(bx,by),(cx,cy)=q[k]; D=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
        if abs(D)<1e-9: continue
        l1=((by-cy)*(xs-cx)+(cx-bx)*(ys-cy))/D; l2=((cy-ay)*(xs-cx)+(ax-cx)*(ys-cy))/D; l3=1-l1-l2; e=-.35/max(1,hi_[k].max()*0+min(hi_[k]-lo_[k])); m=(l1>=e)&(l2>=e)&(l3>=e)
        if m.any(): a=attrs[k]; out[y0:y1+1,x0:x1+1][m]=(l1[m][:,None]*a[0]+l2[m][:,None]*a[1]+l3[m][:,None]*a[2]); hit[y0:y1+1,x0:x1+1]|=m
    return out,hit
def vnormals(X,T): n=np.zeros_like(X); fn=np.cross(X[T[:,1]]-X[T[:,0]],X[T[:,2]]-X[T[:,0]]); [np.add.at(n,T[:,k],fn) for k in range(3)]; return norm(n)
# ---- collar: a standing band from the neckline, open in front ----
def collar(ring,n=56):
    Vb=[];Tb=[];ub=[];rw=[]; bot=lambda a:(1.545 if 0 else 1.530)
    prof=[(-1,0),(-.5,0),(0,0),(.3,0),(.65,0),(1,0),(1.04,-.5),(1,-1),(.5,-1),(0,-1)] # up the outside, over the edge, down the inside
    for i in range(n+1):
        q=i/n; a=(q*2-1)*np.pi*.985+np.pi; s_=np.sin(a),np.cos(a) # starts and ends in front
        rnd=1-.55*np.clip(1-min(q,1-q)*2*np.pi*.08/.016,0,1)**2 # rounded front corners
        ra=np.arctan2(ring[:,0],ring[:,2]+.006); d_=(ra-a+np.pi)%(2*np.pi)-np.pi; g_=np.exp(-(d_/.12)**2); edge=(ring*g_[:,None]).sum(0)/g_.sum()
        for h,inn in prof:
            zc=-.006; rx,rz=.083-.004*h,.086-.002*h if s_[1]>0 else .078+.0*h; x,z=s_[0]*rx,zc+s_[1]*rz; y0=1.527-.55*z; y=y0-.006+(.044)*h*rnd; k=1+inn*.0028/.08
            f_=max(0,-h); f_=f_ if f_ in(0,1) else .45; at=np.array((x*k,y,z*k+(1-k)*zc)); out_=norm(np.array([edge[0],0,edge[2]])); low=edge+out_*.004+[0,-.003,0]
            Vb.append(tuple(at*(1-f_)+low*f_+np.array([0,-.004 if f_==.45 else 0,0]))); ub.append((.03+q*.52,1.205+.05*np.clip(h,-.2,1))); rw.append((q*.52,np.clip(h,0,1)*.05))
    m=len(prof)
    for i in range(n):
        for j in range(m-1): a,b=i*m+j,(i+1)*m+j; Tb+=[(a,b,b+1),(a,b+1,a+1)]
    Vb,Tb=np.array(Vb),np.array(Tb); K=6; fn=np.cross(Vb[Tb[K,1]]-Vb[Tb[K,0]],Vb[Tb[K,2]]-Vb[Tb[K,0]]); c=Vb[Tb[K]].mean(0)
    if fn@np.array([c[0],0,c[2]])<0: Tb=Tb[:,::-1]
    return Vb,Tb,np.array(ub),np.array(rw)
# ---- light mesh ----
LV,LQ=lo['V'],lo['Q']; LT,lf=fan(LQ); HT,_=fan(HQ); tree=BVHTree.FromPolygons([tuple(v) for v in HV],[tuple(map(int,t)) for t in HT])
cent=np.zeros_like(LV); cn=np.zeros(len(LV)); [(np.add.at(cent,LT[:,k],LV[LT].mean(1)),np.add.at(cn,LT[:,k],1)) for k in range(3)]; cent/=cn[:,None]
LX=np.zeros_like(LV)
for i,v in enumerate(LV):
    d=cent[i]-v; p=v+d*min(1,.0015/max(np.linalg.norm(d),1e-9)); c,_,k,_=tree.find_nearest(tuple(p)); a,b,e=HV[HT[k]]; uvw=np.linalg.lstsq(np.stack([b-a,e-a],1),v-a if abs(v[0])<1e-4 else np.array(c)-a,rcond=None)[0]; uvw=np.clip(uvw,-.2,1.2); LX[i]=X[HT[k]].T@np.array([1-uvw.sum(),*uvw])
LE=edges(LQ); w=smoothW(sim.weights(LV),LE,5)
NB=w.shape[1]; t=np.clip((1.02-LV[:,1])/(1.02-.46),0,1); k=.55*ss(.1,1,t); side=ss(-.06,.06,LV[:,0]); sk=np.zeros_like(w); sk[:,ix('Pelvis')]=1-k; sk[:,ix('L_Thigh')]=k*side; sk[:,ix('R_Thigh')]=k*(1-side)
body=sewn(LV)<=0; m=(ss(1.12,1.0,LV[:,1])*1.0)[:,None]; m=1-ss(1.0,1.12,LV[:,1])[:,None]; m[~body]=0
legs=[i for i,n in enumerate(B['names']) if any(q in n for q in('Thigh','Calf','Foot','Toe'))]; w[:,ix('Pelvis')]+=w[:,legs].sum(1); w[:,legs]=0; w=w*(1-m)+sk*m
ec=np.sort(np.concatenate([LQ and np.array([[f[i],f[(i+1)%len(f)]] for f in LQ for i in range(len(f))])]),1); eu,en=np.unique(ec,axis=0,return_counts=True); rim=np.unique(eu[en==1]); rim=rim[(LV[rim,1]>1.42)&(abs(LV[rim,0])<.16)]; print('neckline',len(rim),LX[rim].min(0),LX[rim].max(0)); CVb,CT,CU,CR=collar(LX[rim]); cw=np.zeros((len(CVb),NB)); h=CR[:,1]/.05; cw[:,ix('Neck')]=.15+.45*h; cw[:,ix('Spine2')]=1-cw[:,ix('Neck')]
nL=len(LV); w=np.concatenate([w,cw]); LX=np.concatenate([LX,CVb])
o=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,o,1); ww/=ww.sum(1,keepdims=True); M=np.einsum('vk,vkij->vij',ww,STAND[o]); Mi=np.linalg.inv(M); R=np.einsum('vij,vj->vi',Mi[:,:3,:3],LX)+Mi[:,:3,3]
LN=np.concatenate([vnormals(LX[:nL],LT),vnormals(LX[nL:],CT)]); say('light mesh',len(LX),len(LT)+len(CT))
# ---- pictures ----
isl,uvL,_=corners(LV,LT); hisl,uvH,rawH=corners(HV,HT); HN=vnormals(X,HT)
SX=lap(X,HE,40,np.ones(len(X))); cave=((SX-X)*HN).sum(1)
# near the armhole every piece goes on a little past the seam, as cloth does: the light mesh's own edge is not exactly on it
hc=HV[HT].mean(1); hs=sewn(hc); ex=np.where((abs(hs)<.03)&(hc[:,1]>1.15))[0]; other=np.where(hisl[ex]==0,np.where(hc[ex,0]>0,1,2),0); _,uvE,rawE=corners(HV,HT[ex],other)
aT=np.concatenate([HT[ex],HT]); aU=np.concatenate([uvE,uvH]); aR=np.concatenate([rawE,rawH]); aI=np.concatenate([other,hisl]); big=(aU.max(1)-aU.min(1)).max(1)>.05; aT,aU,aR,aI=aT[~big],aU[~big],aR[~big],aI[~big]
hiA,hitH=raster(aU,np.concatenate([HN[aT],HV[aT],aR,cave[aT][...,None],np.repeat(aI[:,None,None],3,1).astype(float)],-1)); say('fine raster')
Tn=np.zeros((len(LT),3,6)); e1,e2=LX[LT[:,1]]-LX[LT[:,0]],LX[LT[:,2]]-LX[LT[:,0]]; u1,u2=uvL[:,1]-uvL[:,0],uvL[:,2]-uvL[:,0]; det=u1[:,0]*u2[:,1]-u2[:,0]*u1[:,1]; det=np.where(abs(det)<1e-12,1e-12,det); tan=(e1*u2[:,1:]-e2*u1[:,1:])/det[:,None]
print('uv handedness',np.mean(det>0)); acc={}
tv=np.zeros((3,nL,3)); [np.add.at(tv,(isl,LT[:,k]),norm(tan)) for k in range(3)]
loA,hitL=raster(uvL,np.concatenate([LN[LT],norm(tv)[isl[:,None],LT]],-1)); say('light raster')
N=norm(loA[...,:3]); Tt=loA[...,3:]; Tt=norm(Tt-(Tt*N).sum(-1,keepdims=True)*N); Bt=np.cross(N,Tt); Hn=norm(hiA[...,:3]); ok=hitH&hitL
tn=np.stack([(Hn*Tt).sum(-1),(Hn*Bt).sum(-1),np.maximum((Hn*N).sum(-1),.25)],-1); tn[~ok]=(0,0,1); slope=np.clip(tn[...,:2]/tn[...,2:],-1.6,1.6)
def bl(a,r): # gaussian on floats
    from numpy.fft import rfft2,irfft2,fftfreq,rfftfreq
    fy,fx=fftfreq(a.shape[0])[:,None],rfftfreq(a.shape[1])[None]; return irfft2(rfft2(a)*np.exp(-2*(np.pi*r)**2*(fx**2+fy**2)),a.shape)
c=ok.astype(float); g=np.maximum(bl(c,1.2),1e-3); slope=np.stack([bl(slope[...,i]*c,1.2)/g for i in(0,1)],-1)*(bl(c,1.2)>.02)[...,None]
# embroidery, by where the thread is on the coat
V=hiA[...,3:6]; ang,al=hiA[...,6],hiA[...,7]; island=np.where(hitH,np.round(hiA[...,9]),-1); bt,qt=art.border(),art.buti(); bw,bh=bt.shape[1],bt.shape[0]; q=art.PX
x,y=V[...,0],V[...,1]; m=np.zeros((PH,PW)); front=V[...,2]>0; isb=island==0
hem=.055; onhem=isb&(y<.462+hem); vhem=art.tile(bt,(y-.464)/.05*bw,ang/(2*np.pi)*18*bh)
edge=.034; onf=isb&front&(abs(abs(x)-edge)<.027)&(y>.462); vf=art.tile(bt,(abs(x)-edge+.025)/.05*bw,y*q)
inb=(abs(abs(x)-edge)<=.025); m=np.where(onhem&((y-.464)<=.05)&(y>.464),vhem,m); m=np.where(onf,np.where(inb,vf,0),m)
bt1=art.tile(qt,ang*.19*q,-y*q); m=np.where(isb&~onhem&~(isb&front&(abs(x)<.066))&(y<1.4325),bt1*.8,m)
sl=island>0; end=LEN*.95; cuff=sl&(al>end-.056); vc=art.tile(bt,(end-.003-al)/.05*bw,ang/(2*np.pi)*3*bh); m=np.where(cuff,np.where((al<end-.003)&(al>end-.053),vc,0),m); m=np.where(sl&~cuff&(al>.0725),art.tile(qt,ang*.058*q,al*q)*.8,m)
Y,Xp=np.mgrid[0:PH,0:PW]; mx,my=(Xp+.5)/PXM,(PH-Y-.5)/PXM; col=(mx>.02)&(mx<.56)&(my>1.17)&(my<1.27); m=np.where(col&(my>1.2055)&(my<1.2545),art.tile(bt,(my-1.205)/.05*bw,(mx-.03)*q),m)
noise=np.random.default_rng(3).normal(size=(PH,PW)); thread=.5+.5*np.sin((Xp+Y)*1.9); weave=bl(noise,.8)*1.7
h=m*(.00075+.0002*thread)+weave*.00003
seam=np.zeros_like(m); sv=sewn(V.reshape(-1,3)).reshape(PH,PW); 
for d in(np.where(y>1.2,sv,9),np.where(isb&(y<1.24),(abs(ang)-np.pi/2)*.18,9),np.where(isb&~front,x,9)): seam=np.maximum(seam,np.exp(-(d/.0018)**2)*(.6 if d is not None and seam.max()==0 else 1)*hitH)
step=np.where(isb&front,ss(-.0012,.0012,x),0); h=h-seam*.0007+step*.0013*np.where(isb&front,ss(.02,0,abs(x)),0)
line=np.where(isb&front&(y>.9),np.exp(-((x+.0012)/.0011)**2),0)
h=bl(h,.55); gy,gx=np.gradient(h); slope[...,0]-=gx*PXM; slope[...,1]+=gy*PXM
n=norm(np.concatenate([slope,np.ones((PH,PW,1))],-1)); nm=np.clip((n*.5+.5)*255+.5,0,255).astype('uint8')
cv=bl(np.where(hitH,hiA[...,8],0),2); shade=np.clip(1-ss(0,.012,cv)*.42,0,1)*(1-.45*seam)*(1-.6*line)*(1-.25*np.clip(bl(m,3)-m,0,1))
mask=np.stack([m,shade,np.zeros_like(m)],-1); hit=(hitH|hitL|col)
for _ in range(8): # bleed over the island edges
    for ax,sh in((0,1),(0,-1),(1,1),(1,-1)):
        r_=np.roll(hit,sh,ax)&~hit; nm[r_]=np.roll(nm,sh,ax)[r_]; mask[r_]=np.roll(mask,sh,ax)[r_]; hit=hit|r_
mk=np.clip(mask*255+.5,0,255).astype('uint8'); out=A.get('out','out'); import os; os.makedirs(out,exist_ok=True)
Image.fromarray(nm).save(f'{out}/sherwani-normal.webp',quality=84,method=6); Image.fromarray(mk).save(f'{out}/sherwani-cloth.webp',quality=82,method=6)
# ---- file ----
key={}; vi=[]; vu=[]; idx=[]
for t_,uvc in zip(np.concatenate([LT,CT+nL]),np.concatenate([uvL,CU[CT]])):
    for v_,u_ in zip(t_,uvc):
        kk=(int(v_),*np.round(u_,5)); 
        if kk not in key: key[kk]=len(vi); vi.append(int(v_)); vu.append(u_)
        idx.append(key[kk])
vi=np.array(vi); vu=np.array(vu)/[W_,H_]; Rn=norm(np.einsum('vij,vj->vi',Mi[:,:3,:3],LN)); lo3,hi3=R.min(0),R.max(0); q16=lambda a:np.clip(a*65535+.5,0,65535).astype('<u2')
wq=np.floor(ww*255+.5).astype(int); wq[:,0]+=255-wq.sum(1); names=sorted(set(o.ravel().tolist())); loc={n_:i for i,n_ in enumerate(names)}
btn=[] # each button: where in the rest pose, and the bones of the cloth under it
for yb in np.arange(1.462,.93,-.066):
    c,_,k_,_=tree.find_nearest((0,yb,.2)); at=X[HT[k_]].mean(0)+[0,0,.0015]; i_=np.argmin(np.linalg.norm(LX[:nL]-at,axis=1)); r_=Mi[i_]@np.array([*at,1]); btn.append(dict(at=[round(float(z_),4) for z_ in r_[:3]],bones=[loc[n_] for n_ in o[i_]],weights=[round(float(z_),3) for z_ in ww[i_]]))
head=json.dumps(dict(bones=[B['names'][n_] for n_ in names],vertices=len(vi),indices=len(idx),min=lo3.tolist(),max=hi3.tolist(),buttons=btn)).encode(); head+=b' '*(-(len(head)+4)%4)
blob=struct.pack('<I',len(head))+head+q16((R[vi]-lo3)/(hi3-lo3)).tobytes()
blob+=b'\0'*(-len(blob)%4)+np.clip(np.round(np.c_[Rn[vi],np.zeros(len(vi))]*127),-127,127).astype('i1').tobytes()+q16(vu).tobytes()+np.vectorize(loc.get)(o[vi]).astype('u1').tobytes()+wq[vi].astype('u1').tobytes()+np.array(idx,'<u2').tobytes()
open(f'{out}/sherwani.bin','wb').write(blob); say('written',{f:os.path.getsize(f'{out}/{f}') for f in os.listdir(out)},'verts',len(vi),'tris',len(idx)//3)
