# From the hanging cloth to what the app loads: a light mesh in the rest pose with weights, collars and lapels sewn on, a picture of its folds and one of its fabric
import os,json,struct,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image
import art,build
from figure import *
fan=lambda Q:(np.array([[f[0],f[i],f[i+1]] for f in Q for i in range(1,len(f)-1)]))
def vnormals(X,T):
    n=np.zeros_like(X); fn=np.cross(X[T[:,1]]-X[T[:,0]],X[T[:,2]]-X[T[:,0]]); [np.add.at(n,T[:,k],fn) for k in range(3)]; return norm(n)
def bl(a,r):
    from numpy.fft import rfft2,irfft2,fftfreq,rfftfreq
    fy,fx=fftfreq(a.shape[0])[:,None],rfftfreq(a.shape[1])[None]; return irfft2(rfft2(a)*np.exp(-2*(np.pi*r)**2*(fx**2+fy**2)),a.shape)
def rims(Q): e=np.sort(np.array([[f[i],f[(i+1)%len(f)]] for f in Q for i in range(len(f))]),1); u,n=np.unique(e,axis=0,return_counts=True); return np.unique(u[n==1])
class Sheet:
    """the picture: where a piece of cloth lies on it, in metres"""
    def __init__(s,B,c,px=2048):
        s.B,s.c=B,c; s.W=1.95; s.H=max(1.40,1.86-c['hem']); s.PXM=px/s.W; s.PW=px; s.PH=round(s.H*s.PXM); s.LEN=np.linalg.norm(B.E['L']-B.A['L'])+np.linalg.norm(B.H['L']-B.E['L']); s.band=s.H-.185
    def armuv(s,V,q):
        a,e,h=s.B.A[q],s.B.E[q],s.B.H[q]; l1,l2=np.linalg.norm(e-a),np.linalg.norm(h-e); d1,d2=(e-a)/l1,(h-e)/l2; t1,t2=(V-a)@d1,(V-e)@d2; k=ss(-.03,.03,t2)[:,None]; d=norm(d1*(1-k)+d2*k)
        t=np.where(t2>0,l1+t2,np.minimum(t1,l1)); m=np.where((t2>0)[:,None],e+np.outer(t2,d2),a+np.outer(np.minimum(t1,l1),d1)); o=V-m; up=np.array([.7*np.sign(h[0]),.7,0]); u=norm(up-(d@up)[:,None]*d); v=-np.cross(d,u); return np.arctan2((o*v).sum(1),(o*u).sum(1)),t
    def corners(s,V,T,force=None):
        c=V[T].mean(1); isl=np.where(sewn(c)<=0,0,np.where(c[:,0]>0,1,2)) if force is None else force; uv=np.zeros((len(T),3,2)); raw=np.zeros((len(T),3,2)); z=V[:,2]-s.B.zc; r=np.hypot(V[:,0],1.5*z); wrap=lambda a,m:a+2*np.pi*np.round((m[:,None]-a)/(2*np.pi))
        v=V[:,1]-s.c['hem']+ss(1.36,1.46,V[:,1])*.8*np.maximum(0,.2-r); m=isl==0; a=wrap(np.arctan2(V[:,0],z)[T],np.arctan2(c[:,0],c[:,2]-s.B.zc)); raw[m]=np.stack([a,V[:,1][T]],-1)[m]; uv[m]=np.stack([.725+a/(2*np.pi)*1.40,.01+v[T]],-1)[m]
        for i,q in((1,'L'),(2,'R')):
            ph,t=s.armuv(V,q); pc,_=s.armuv(c,q); m=isl==i; a=wrap(ph[T],pc); raw[m]=np.stack([a,t[T]],-1)[m]; uv[m]=np.stack([1.715+a/(2*np.pi)*.42,(.02 if i==1 else .70)+np.clip(s.LEN*.97-t[T],-.02,.64)],-1)[m]
        return isl,uv,raw
    def raster(s,uv,attrs):
        out=np.zeros((s.PH,s.PW,attrs.shape[-1]),np.float32); hit=np.zeros((s.PH,s.PW),bool); q=uv*s.PXM; q[...,1]=s.PH-q[...,1]; lo,hi=np.floor(q.min(1)).astype(int),np.ceil(q.max(1)).astype(int)
        for k in range(len(q)):
            x0,y0=np.maximum(lo[k],0); x1,y1=min(hi[k,0],s.PW-1),min(hi[k,1],s.PH-1)
            if x1<x0 or y1<y0: continue
            xs,ys=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5); (ax,ay),(bx,by),(cx,cy)=q[k]; D=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
            if abs(D)<1e-9: continue
            l1=((by-cy)*(xs-cx)+(cx-bx)*(ys-cy))/D; l2=((cy-ay)*(xs-cx)+(ax-cx)*(ys-cy))/D; l3=1-l1-l2; e=-.35/max(1,min(hi[k]-lo[k])); m=(l1>=e)&(l2>=e)&(l3>=e)
            if m.any(): a=attrs[k]; out[y0:y1+1,x0:x1+1][m]=l1[m][:,None]*a[0]+l2[m][:,None]*a[1]+l3[m][:,None]*a[2]; hit[y0:y1+1,x0:x1+1]|=m
        return out,hit
class Sewing:
    """collars and lapels: grids of points on the hanging coat, sewn to it"""
    def __init__(s,B,c,X,T,w,ring):
        s.B,s.c,s.w,s.ring,s.NB=B,c,w,ring,B.NB; s.X=X; s.T=T; s.tree=BVHTree.FromPolygons([Vector(v) for v in X],[tuple(map(int,t)) for t in T]); s.V=[];s.F=[];s.U=[];s.K=[];s.n=0; s.ra=np.arctan2(ring[:,0],ring[:,2]-B.nz) if len(ring) else None
    def onto(s,p,h):
        c,n,k,_=s.tree.find_nearest(Vector(p)); return np.array(c)+np.array(n)*h
    def weight(s,p):
        c,_,k,_=s.tree.find_nearest(Vector(p)); t=s.T[k]; a,b,d=s.X[t]; uv=np.linalg.lstsq(np.stack([b-a,d-a],1),np.array(c)-a,rcond=None)[0]; q=np.clip([1-uv.sum(),*uv],0,1); return q/q.sum()@s.w[t]
    def edge(s,a): d=(s.ra-a+np.pi)%(2*np.pi)-np.pi; g=np.exp(-(d/.10)**2)+1e-9; return (s.ring*g[:,None]).sum(0)/g.sum()
    def grid(s,P,U,neck=None,flip=False):
        """P: n x m x 3, U: n x m x 2 on the sheet; neck: how much of the neck bone each point follows"""
        n,m=P.shape[:2]; at=lambda i,j:s.n+i*m+j; f=[]
        for i in range(n-1):
            for j in range(m-1): f+=[(at(i,j),at(i+1,j),at(i+1,j+1)),(at(i,j),at(i+1,j+1),at(i,j+1))]
        f=np.array(f); f=f[:,::-1] if flip else f; w=np.array([s.weight(p) for p in P.reshape(-1,3)])
        if neck is not None:
            k=np.broadcast_to(neck,(n,m)).reshape(-1,1); q=np.zeros(s.NB); q[s.B.ix('Neck')]=.7; q[s.B.ix('Spine2')]=.3; w=w*(1-k)+q*k
        s.V.append(P.reshape(-1,3)); s.U.append(U.reshape(-1,2)); s.F.append(f); s.K.append(w); s.n+=n*m
    def outward(s,P):
        """which way round the grid's triangles go so that they face away from the neck: the middle cell tells"""
        n,m=P.shape[:2]; i=n//2; best=0
        for j in range(m-1):
            a,b,c=P[i,j],P[i+1,j],P[i+1,j+1]; q=np.cross(b-a,c-a); o=np.array([a[0],.03,a[2]-s.B.nz]); best+=q@o
        return best<0
    def band(s,h,gap=.985,n=56):
        B=s.B; prof=[(-1,0),(-.5,0),(0,0),(.3,0),(.65,0),(1,0),(1.04,-.5),(1,-1),(.5,-1),(0,-1)]; P=np.zeros((n+1,len(prof),3)); U=np.zeros((n+1,len(prof),2)); K=np.zeros((n+1,len(prof)))
        for i in range(n+1):
            q=i/n; a=(q*2-1)*np.pi*gap+np.pi; x0,z0=np.sin(a),np.cos(a); rnd=1-.55*np.clip(1-min(q,1-q)*2*np.pi*.08/.016,0,1)**2 if gap<1 else 1; e=s.edge(a)
            for j,(t,inn) in enumerate(prof):
                rx,rz=B.nrx-.004*t+s.c['wide'],B.nrz-.002*t+s.c['wide']; x,z=x0*rx,B.nz+z0*rz; y=1.527-.55*(z-B.nz-.006)-.006+(-.004 if B.her else 0)+h*t*rnd; k=1+inn*.0028/B.nrx; p=np.array([x*k,y,(z-B.nz)*k+B.nz]); f=0 if t>=0 else 1 if t==-1 else .45
                low=e+norm(np.array([e[0],0,e[2]-B.nz]))*.004+[0,-.003,0]; P[i,j]=p*(1-f)+low*f+[0,-.004 if f==.45 else 0,0]; U[i,j]=(.03+q*.52,s.sheet.band+.035+.05*np.clip(t*h/.044,-.2,1.06)); K[i,j]=np.clip(.15+.45*max(t,0),0,1)*(f<1)
        s.grid(P,U,K,s.outward(P[:,2:6]))
    def fold(s,a0,stand,fall,puff,n=64,neck=.35,lift=.006):
        """a collar that stands up from the neckline and folds over; stand, fall, puff: functions of how far round, 0 at the ends in front, 1 at the back"""
        B=s.B; m=15; P=np.zeros((n+1,m,3)); U=np.zeros((n+1,m,2)); K=np.zeros((n+1,m)); closed=a0==0
        for i in range(n+1):
            q=i/n; a=a0+(2*np.pi-2*a0)*q; back=1-abs(2*q-1); e=s.edge(a); o=norm(np.array([e[0],0,e[2]-B.nz])); st,fa,pu=stand(back),fall(back),puff(back)
            base=e-o*.002+[0,-.004,0]; tn=np.array([np.sin(a)*(B.nrx+.004),0,B.nz+np.cos(a)*(B.nrz+.004)]); top=np.array([tn[0]*.5+e[0]*.5,e[1]+st,tn[2]*.5+e[2]*.5]); down=norm(o*.8+[0,-.6,0]); tip=s.onto(e+down*fa,lift)
            crest=top+o*(pu*.5+.004)+[0,.004+pu*.25,0]; mid=(crest+tip)/2+o*pu*.8+[0,pu*.5,0]; over=s.onto(mid,lift); d=mid-over; mid=over+(d if d@np.array(o+[0,.6,0])>0 else 0*d)
            low=tip+norm(o+[0,.4,0])*pu*.6
            C=np.array([base,base*.5+top*.5+o*.001,top,crest,mid,low,tip,s.onto(tip-down*min(.012,fa*.3),lift*.15)]); t=np.linspace(0,len(C)-1,m); k=np.minimum(t.astype(int),len(C)-2); f=(t-k)[:,None]; pr=lambda i_:C[np.clip(i_,0,len(C)-1)]
            P[i]=.5*(2*pr(k)+(pr(k+1)-pr(k-1))*f+(2*pr(k-1)-5*pr(k)+4*pr(k+1)-pr(k+2))*f**2+(3*pr(k)-pr(k-1)-3*pr(k+1)+pr(k+2))*f**3)
            U[i]=np.stack([np.full(m,.03+q*.62),s.sheet.band+.035+.12*np.linspace(0,1,m)],-1); K[i]=neck*np.clip(1-np.linspace(0,1.6,m),0,1)
        s.grid(P,U,K,s.outward(P[:,3:9]))
    def frontedge(s,side,y):
        k=s.front[side]; return np.interp(y,k[:,1],k[:,0]),np.interp(y,k[:,1],k[:,2])
    def lapel(s,side,c,n=40,m=9):
        """turned back front edge: from the button to the notch, wider upwards"""
        b,W=c['button'],c['lapel']; top=1.452; P=np.zeros((n+1,m,3)); U=np.zeros((n+1,m,2)); X,B=s.X,s.B
        for i in range(n+1):
            t=i/n; y=b+.004+(top-b-.004)*t; xe,ze=s.frontedge(side,max(y,b)); x=max(0,side*xe); w=.002+W*np.clip((t-.03)/.77,0,1)**.85*(1-.45*ss(.86,1,t)); dn=np.array([1,-.18*(1-t)+(.30*ss(.7,.95,t)),0])/1.02
            for j in range(m):
                q=max(0,(j-1)/(m-2)); p=np.array([x-.003+w*q*dn[0],y+w*q*dn[1],.3]); hit,nn,_,_=s.tree.ray_cast(Vector((side*max(p[0],.0005),p[1],.45)),Vector((0,0,-1)))
                if j<2: hit,nn=Vector((side*(p[0]+(.0 if j else .0015)),p[1],ze)),Vector((0,0,1))
                if hit is None or hit[2]<B.zc+.03: hit,nn,_,_=s.tree.find_nearest(Vector((side*p[0],p[1],ze)))
                h=-.002 if j==0 else .0045+.0035*np.sin(np.pi*min(q,1)) if j<m-1 else .0012; P[i,j]=np.array(hit)+np.array(nn)*h
            U[i]=np.stack([np.full(m,.70+t*.42),s.sheet.band+(.02 if side>0 else .105)+.075*np.linspace(0,1,m)],-1)
        q=np.cross(P[n//2+1,4]-P[n//2,4],P[n//2+1,5]-P[n//2,4]); s.grid(P,U,None,q[2]<0)
def finish(B,c,name,hi,lo,out,px=2048):
    HV,HQ,X=hi; LV,LQ=lo; sheet=Sheet(B,c,px); PH,PW,PXM=sheet.PH,sheet.PW,sheet.PXM; HT,LT=fan(HQ),fan(LQ); HE=edges(HQ)
    # tidy where cloth bunches up: armholes and cuffs are pressed towards their own shape
    gw=smoothW(B.weights(HV),HE,14); ref=B.pose(HV,gw,1.0); near=np.zeros(len(HV)); f=sewn(HV)
    if c['sleeve']:
        near=np.exp(-(f/.05)**2)*ss(1.16,1.24,HV[:,1]); near=np.where(f>0,np.maximum(near,.9*np.exp(-(f/.07)**2)*ss(1.1,1.2,HV[:,1])),near)
        for q in 'LR': k=build.cuffs(B,c,HV,q); near=np.maximum(near,np.where(k>-.9,ss(-.09,-.035,k),0))
    else: near=ss(-.05,-.01,build.armhole(HV))
    X=X*(1-.85*near[:,None])+ref*.85*near[:,None]; inner=np.ones(len(X)); inner[rims(HQ)]=0; X=lap(X,HE,26,np.clip(1.2*near,0,1)*inner); X=lap(X,HE,2,inner)
    # the light mesh, carried over
    tree=BVHTree.FromPolygons([tuple(v) for v in HV],[tuple(map(int,t)) for t in HT]); cent=np.zeros_like(LV); cn=np.zeros(len(LV)); [(np.add.at(cent,LT[:,k],LV[LT].mean(1)),np.add.at(cn,LT[:,k],1)) for k in range(3)]; cent/=np.maximum(cn,1)[:,None]; LX=np.zeros_like(LV); rl=set(rims(LQ).tolist())
    for i,v in enumerate(LV):
        d=cent[i]-v; p=v+d*min(1,(.0015 if i in rl else 0)/max(np.linalg.norm(d),1e-9)); co,_,k,_=tree.find_nearest(tuple(p)); a,b,e=HV[HT[k]]; q=np.linalg.lstsq(np.stack([b-a,e-a],1),(v if abs(v[0])<1e-4 else np.array(co))-a,rcond=None)[0]; q=np.clip(q,-.2,1.2); LX[i]=X[HT[k]].T@np.array([1-q.sum(),*q])
    LE=edges(LQ); w=smoothW(B.weights(LV),LE,5); body=sewn(LV)<=0; legs=[i for i,n in enumerate(B.names) if any(q in n for q in('Thigh','Calf','Foot','Toe'))]; w[:,B.ix('Pelvis')]+=w[:,legs].sum(1); w[:,legs]=0
    if c['hem']<.75:
        y=LV[:,1]; k=.88*ss(-1.0,-.74,-y); below=.8*ss(-.58,-.40,-y); m=1-ss(1.0,1.12,y)[:,None]; m[~body]=0; wide=.06+.05*ss(-.9,-.3,-y); side=ss(-1,1,LV[:,0]/wide); sk=np.zeros_like(w); sk[:,B.ix('Pelvis')]=1-k # over the legs the skirt goes with them, below the knee with the shin
        for q,on in(('L',side),('R',1-side)): sk[:,B.ix(q+'_Thigh')]=k*on*(1-below); sk[:,B.ix(q+'_Calf')]=k*on*below
        w=w*(1-m)+sk*m
    # sewn on
    r=rims(LQ); r=r[build.neckline(B,c,LV[r])>-.012]; sew=Sewing(B,c,LX,LT,w,LX[r]); sew.sheet=sheet
    if c['front']!='closed':
        rr=rims(LQ); rr=rr[(build.opening(B,c,LV[rr])>-.012)&(LV[rr,2]>B.zc)&(LV[rr,1]>c['hem']+.01)&(build.neckline(B,c,LV[rr])<.002)]; sew.front={}
        for q in(1,-1): t=LX[rr[(LV[rr,0]*q>-1e-6)]]; sew.front[q]=t[np.argsort(t[:,1])]
    k=c['collar']; her=B.her
    if k=='band': sew.band(c['stand'],.985 if c['front']=='closed' else .90)
    if k=='roll': sew.fold(0,lambda b:.050,lambda b:.030,lambda b:.012,neck=.6,lift=.004)
    if k=='fold': tip=c['tip']; sew.fold(.34,lambda b:.020+.008*b,lambda b:c['fall']+tip*np.exp(-(b/.12)**2),lambda b:.003,lift=.004)
    if k=='lapel': sew.fold(.62,lambda b:.010+.010*ss(0,.3,b),lambda b:c['lapel']*.55-.006*b,lambda b:.003,lift=.0085); [sew.lapel(q,c) for q in(1,-1)]
    if k=='hood': sew.fold(.10,lambda b:.020+.030*ss(.05,.7,b),lambda b:.030+.035*ss(.05,.6,b)+.11*ss(.5,1,b),lambda b:.010+.024*ss(.1,.9,b),n=80,neck=.3)
    nL=len(LV); parts=len(sew.V)>0; CV_,CU,CT,CW=(np.concatenate(x) for x in(sew.V,sew.U,sew.F,sew.K)) if parts else (np.zeros((0,3)),np.zeros((0,2)),np.zeros((0,3),int),np.zeros((0,B.NB)))
    w=np.concatenate([w,CW]); LX=np.concatenate([LX,CV_]); o=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,o,1); ww/=ww.sum(1,keepdims=True); Mi=np.linalg.inv(np.einsum('vk,vkij->vij',ww,B.STAND[o])); R=np.einsum('vij,vj->vi',Mi[:,:3,:3],LX)+Mi[:,:3,3]
    LN=np.concatenate([vnormals(LX[:nL],LT),vnormals(LX[nL:],CT-0)]) if parts else vnormals(LX,LT)
    # pictures: what the fine cloth looks like on the light one
    isl,uvL,_=sheet.corners(LV,LT); hisl,uvH,rawH=sheet.corners(HV,HT); HN=vnormals(X,HT); cave=((lap(X,HE,40,np.ones(len(X)))-X)*HN).sum(1)
    if c['sleeve']:
        hc=HV[HT].mean(1); ex=np.where((abs(sewn(hc))<.03)&(hc[:,1]>1.15))[0]; other=np.where(hisl[ex]==0,np.where(hc[ex,0]>0,1,2),0); _,uvE,rawE=sheet.corners(HV,HT[ex],other); aT,aU,aR,aI=np.concatenate([HT[ex],HT]),np.concatenate([uvE,uvH]),np.concatenate([rawE,rawH]),np.concatenate([other,hisl])
    else: aT,aU,aR,aI=HT,uvH,rawH,hisl
    ok=(aU.max(1)-aU.min(1)).max(1)<=.05; aT,aU,aR,aI=aT[ok],aU[ok],aR[ok],aI[ok]; hiA,hitH=sheet.raster(aU,np.concatenate([HN[aT],HV[aT],aR,cave[aT][...,None],np.repeat(aI[:,None,None],3,1).astype(float)],-1))
    e1,e2=LX[LT[:,1]]-LX[LT[:,0]],LX[LT[:,2]]-LX[LT[:,0]]; u1,u2=uvL[:,1]-uvL[:,0],uvL[:,2]-uvL[:,0]; det=u1[:,0]*u2[:,1]-u2[:,0]*u1[:,1]; det=np.where(abs(det)<1e-12,1e-12,det); tan=(e1*u2[:,1:]-e2*u1[:,1:])/det[:,None]; tv=np.zeros((3,nL,3)); [np.add.at(tv,(isl,LT[:,k]),norm(tan)) for k in range(3)]
    loA,hitL=sheet.raster(uvL,np.concatenate([LN[LT],norm(tv)[isl[:,None],LT]],-1)); N=norm(loA[...,:3]); Tt=loA[...,3:]; Tt=norm(Tt-(Tt*N).sum(-1,keepdims=True)*N); Bt=np.cross(N,Tt); Hn=norm(hiA[...,:3]); ok=hitH&hitL
    tn=np.stack([(Hn*Tt).sum(-1),(Hn*Bt).sum(-1),np.maximum((Hn*N).sum(-1),.25)],-1); tn[~ok]=(0,0,1); slope=np.clip(tn[...,:2]/tn[...,2:],-1.6,1.6); g=ok.astype(float); q=bl(g,1.2); slope=np.stack([bl(slope[...,i]*g,1.2)/np.maximum(q,1e-3) for i in(0,1)],-1)*(q>.02)[...,None]
    import fabric; h,mask,groove,glint=fabric.draw(B,c,name,sheet,hiA,hitH)
    gy,gx=np.gradient(bl(h,.55)); slope[...,0]-=gx*PXM; slope[...,1]+=gy*PXM; n=norm(np.concatenate([slope,np.ones((PH,PW,1))],-1)); nm=np.clip((n*.5+.5)*255+.5,0,255).astype('uint8'); cv=bl(np.where(hitH,hiA[...,8],0),2)
    pic=np.stack([mask,np.clip(1-ss(0,.012,cv)*.42,0,1)*(1-groove),glint],-1); Y=np.mgrid[0:PH,0:PW][0]; hit=hitH|hitL|((PH-Y)/PXM>sheet.band)
    for _ in range(8):
        for ax,sh in((0,1),(0,-1),(1,1),(1,-1)): r_=np.roll(hit,sh,ax)&~hit; nm[r_]=np.roll(nm,sh,ax)[r_]; pic[r_]=np.roll(pic,sh,ax)[r_]; hit=hit|r_
    os.makedirs(out,exist_ok=True); f=f'{out}/{name}-{B.who}'; Image.fromarray(nm).save(f+'-normal.webp',quality=82,method=6); Image.fromarray(np.clip(pic*255+.5,0,255).astype('uint8')).save(f+'-cloth.webp',quality=78,method=6)
    # the file
    key={}; vi=[]; vu=[]; idx=[]
    for t_,u_ in zip(np.concatenate([LT,CT+nL]),np.concatenate([uvL,CU[CT]]) if parts else uvL):
        for a,b in zip(t_,u_):
            kk=(int(a),*np.round(b,5))
            if kk not in key: key[kk]=len(vi); vi.append(int(a)); vu.append(b)
            idx.append(key[kk])
    vi=np.array(vi); vu=np.array(vu)/[sheet.W,sheet.H]; Rn=norm(np.einsum('vij,vj->vi',Mi[:,:3,:3],LN)); lo3,hi3=R.min(0),R.max(0); q16=lambda a:np.clip(a*65535+.5,0,65535).astype('<u2'); wq=np.floor(ww*255+.5).astype(int); wq[:,0]+=255-wq.sum(1); names=sorted(set(o.ravel().tolist())); loc={n_:i for i,n_ in enumerate(names)}
    posed=BVHTree.FromPolygons([tuple(v) for v in LX],[tuple(map(int,t)) for t in np.concatenate([LT,CT+nL])]); btn=[]
    for bx,by in c['buttons']:
        if bx=='edge': bx=c['gap'][0]+(c['gap'][1]-c['gap'][0])*ss(.95,1.42,by)+.013
        co,nn,_,_=posed.ray_cast(Vector((bx,by,.5)),Vector((0,0,-1)))
        if co is None or co[2]<B.zc+.03: continue
        at=np.array(co)+np.array(nn)*.0012; i_=np.argmin(np.linalg.norm(LX-at,axis=1)); r_=Mi[i_]@np.array([*at,1]); btn.append(dict(at=[round(float(z),4) for z in r_[:3]],bones=[loc[n_] for n_ in o[i_]],weights=[round(float(z),3) for z in ww[i_]]))
    head=json.dumps(dict(bones=[B.names[i] for i in names],vertices=len(vi),indices=len(idx),min=lo3.tolist(),max=hi3.tolist(),buttons=btn,button=dict(color=c['button_color'],size=c['button_size']),rough=c['rough'],metal=c['metal'],trimRough=c['trimRough'],hide=c['hide'],hem=c['hem'],open=[[round(float(y),3),round(float(np.interp(y,sew.front[1][:,1],abs(sew.front[1][:,0]))),4)] for y in np.arange(.85,1.52,.06)] if c['front']!='closed' else None)).encode(); head+=b' '*(-(len(head)+4)%4)
    blob=struct.pack('<I',len(head))+head+q16((R[vi]-lo3)/(hi3-lo3)).tobytes(); blob+=b'\0'*(-len(blob)%4)+np.clip(np.round(np.c_[Rn[vi],np.zeros(len(vi))]*127),-127,127).astype('i1').tobytes()+q16(vu).tobytes()+np.vectorize(loc.get)(o[vi]).astype('u1').tobytes()+wq[vi].astype('u1').tobytes()+np.array(idx,'<u2').tobytes()
    assert len(vi)<65535; open(f+'.bin','wb').write(blob); return len(vi),len(idx)//3,sum(os.path.getsize(f+e) for e in('.bin','-normal.webp','-cloth.webp'))
