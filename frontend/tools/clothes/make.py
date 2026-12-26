# make.py <garment> <him|her> <out folder> [fine cell] [light cell]: one piece from nothing to its three files (1 to 4 minutes)
import sys,time,pickle,os; import bpy; from figure import *; import build,hang,specs,finish
n,w,out=sys.argv[1:4]; S=float((sys.argv+['']*2)[4] or .0085); L=float((sys.argv+['']*3)[5] or .021); t=time.time(); B=Figure(w); c=specs.G[n]; c={**c,**(c.get('her',{}) if B.her else {})}; os.makedirs('w',exist_ok=True); keep=f'w/{n}-{w}-{S}.pkl'
if os.environ.get('AGAIN')!='1' and os.path.exists(keep): V,Q,X=pickle.load(open(keep,'rb'))
else: V,Q,CV,CQ=build.garment(B,c,S,True); X=hang.hang(B,c,V,Q,CV,CQ,q=6 if S<.01 else 5,end=60 if S<.01 else 45); pickle.dump((V,Q,X),open(keep,'wb'))
a=time.time()-t; r=finish.finish(B,c,n,(V,Q,X),build.garment(B,c,L),out); print(n,w,'points',len(V),'hang',round(a),'all',round(time.time()-t),'light',r,flush=True)
