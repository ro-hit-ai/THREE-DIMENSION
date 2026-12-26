# Lets the cloth hang: the arms come down, gravity does the rest
import bpy,numpy as np
from figure import edges,smoothW,sewn
import build
def hang(B,c,V,Q,CV,CQ,q=5,end=55):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; up=lambda X:[(a,-c_,b) for a,b,c_ in X]
    def obj(name,X,F): m=bpy.data.meshes.new(name); m.from_pydata(up(X),[],[tuple(map(int,f)) for f in F]); m.update(); o=bpy.data.objects.new(name,m); sc.collection.objects.link(o); return o
    N,MOVE=6,30
    def move(o,X,w):
        o.shape_key_add(name='rest')
        for k in range(1,N+1):
            s=o.shape_key_add(name=str(k)); s.data.foreach_set('co',np.array(up(B.pose(X,w,k/N))).ravel())
            for j in range(N+1): s.value=float(j==k); s.keyframe_insert('value',frame=3+MOVE*j/N)
    col=obj('body',CV,CQ); move(col,CV,smoothW(B.weights(CV),edges(CQ),6)); legs=obj('legs',B.P,B.F[B.P[B.F][:,:,1].max(1)<.88])
    for o in(col,legs): o.modifiers.new('c','COLLISION'); o.collision.thickness_outer=.003; o.collision.cloth_friction=8
    g=obj('coat',V,Q); gw=smoothW(B.weights(V),edges(Q),10); move(g,V,gw); s=g.shape_key_add(name='cut'); s.data.foreach_set('co',np.array(up(B.pose(V,gw,.8))).ravel()); s.value=0
    pin=np.clip(1+build.neckline(B,c,V)*1.14/.05,0,1)
    if c['sleeve']:
        for a in 'LR': f=build.cuffs(B,c,V,a); pin=np.maximum(pin,np.where(f>-.9,.8*np.clip(1+f/.02,0,1),0))
    else: pin=np.maximum(pin,.7*np.clip(1+build.armhole(V)/.03,0,1))
    if c['front']!='closed': pin=np.maximum(pin,(.92 if c['front']=='v' else .7)*np.clip(1+build.opening(B,c,V)/.03,0,1)*(build.opening(B,c,V)>-.5))
    if c['hem']>.75: pin=np.maximum(pin,.8*np.clip(1+build.hemline(B,c,V)/.05,0,1))
    if B.her: pin=np.maximum(pin,c.get('hold',.3 if c['hem']>.75 else .3*np.clip((V[:,1]-1.0)/.1,0,1))*np.clip(-sewn(V)/.05,0,1)) # her body's part is held a little to its cut, or it slips down and catches under the bust
    vg=g.vertex_groups.new(name='pin'); [vg.add([int(i)],float(pin[i]),'REPLACE') for i in np.where(pin>0)[0]]
    m=g.modifiers.new('cloth','CLOTH'); s=m.settings; s.quality=q; s.mass=c['mass']; s.tension_stiffness=s.compression_stiffness=30; s.shear_stiffness=12; s.bending_stiffness=c['bend']; s.air_damping=1.5; s.tension_damping=s.compression_damping=s.shear_damping=8; s.bending_damping=.8
    s.rest_shape_key=g.data.shape_keys.key_blocks['cut']; s.shrink_min=-c['loose']; s.vertex_group_mass='pin'; s.pin_stiffness=3
    k=m.collision_settings; k.collision_quality=3; k.distance_min=.003; k.use_self_collision=False; m.point_cache.frame_end=end+2
    for fr in range(1,end+1): sc.frame_set(fr)
    e=g.evaluated_get(bpy.context.evaluated_depsgraph_get()); X=np.array([v.co for v in e.data.vertices]); return np.stack([X[:,0],X[:,2],-X[:,1]],1)
