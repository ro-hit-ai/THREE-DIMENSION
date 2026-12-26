# What the cloth looks like close up: weave, seams, stitching, pockets, ribs, embroidery. Heights in metres; mask: trim colour, groove: darker, glint: metal
import numpy as np,art
from figure import ss,sewn
import build
def draw(B,c,name,sh,hiA,hit):
    from finish import bl
    PH,PW,PXM=sh.PH,sh.PW,sh.PXM; Yp,Xp=np.mgrid[0:PH,0:PW]; mx,my=(Xp+.5)/PXM,(PH-Yp-.5)/PXM; V=hiA[...,3:6]; x,y,z=V[...,0],V[...,1],V[...,2]; ang,al=hiA[...,6],hiA[...,7]; isl=np.where(hit,np.round(hiA[...,9]),-1); F=V.reshape(-1,3); fld=lambda f:f(F).reshape(PH,PW)
    isb,sl=isl==0,isl>0; front=isb&(z>B.zc); back=isb&~front; parts=my>sh.band; hem=c['hem']; end=sh.LEN*((c['sleeve'] or 0)); ax=abs(x); q=art.PX; bt,qt=art.border(),art.buti(); bw,bh=bt.shape[1],bt.shape[0]; col=parts&(mx<.68); pv=(my-sh.band-.035)
    rng=np.random.default_rng(3); noise=lambda r:(lambda a:a/a.std())(bl(rng.normal(size=(PH,PW)),r)); h=np.zeros((PH,PW)); m=np.zeros((PH,PW)); gr=np.zeros((PH,PW)); gl=np.zeros((PH,PW)); g=lambda d,w:np.exp(-(d/w)**2)
    def seam(d,on=True,depth=.0007,dark=.40,w=.0018):
        nonlocal h,gr; k=g(d,w)*on; h=h-k*depth; gr=np.maximum(gr,k*dark)
    def stitch(d,along,on=True,colour=0,step=.006):
        nonlocal h,m; k=g(d,.0009)*on*(np.abs((along/step)%1-.5)<.32); h=h+k*.0005; m=np.maximum(m,k*colour)
    def raised(d,on=True,t=.0014,edge=.0025):
        """a second layer of cloth where d < 0"""
        nonlocal h,gr; h=h+t*ss(edge,-edge,d)*on; gr=np.maximum(gr,.35*g(d-.0012,.0016)*on)
    box=lambda cx,cy,w,hh,r=.006:(lambda a,b:np.hypot(np.maximum(a+r,0),np.maximum(b+r,0))-r+np.minimum(np.maximum(a+r,b+r),0))(abs(ax-cx)-w/2,abs(y-cy)-hh/2)
    sv=fld(sewn); opn=fld(lambda v:build.opening(B,c,v)); he=y-hem; he2=-fld(lambda v:build.hemline(B,c,v)); arc=ang*.17
    # ---- weave ----
    k=c['weave']
    if k=='plain': h+=noise(.8)*.00003
    if k=='twill': h+=.00005*np.sin((mx+my)*2*np.pi/.0034)+noise(.8)*.00002
    if k=='wool': h+=noise(1.0)*.00007+noise(3)*.00004
    if k=='fleece': h+=noise(1.1)*.00006+noise(5)*.00010
    if k=='leather': h+=noise(1.2)*.00006+noise(4)*.00008+np.minimum(0,-abs(noise(9))+.12)*-.0003; gr=np.maximum(gr,.12*np.clip(noise(14),0,2)/2)
    if k=='denim': t=np.sin((mx*1.0+my*1.7)*2*np.pi/.0042); h+=.00006*t; gr=np.maximum(gr,.10*(t>.2)+.10*np.clip(noise(1.2),0,2)/2); wear=np.clip(noise(26)*.5+noise(8)*.2,0,1.5)*.10; m=np.maximum(m,wear*0)
    if k=='knit':
        w,st=.0085,.0075; body=isb|sl|(parts&False); u=np.where(isb,arc,np.where(sl,ang*.06,mx)); v=np.where(sl,-al,np.where(isb,y,my)); 
        def stocking(u,v): cu=(u/w)%1-.5; return np.abs(np.sin(np.pi*(v/st+1.1*abs(cu))))**.7*(1-(2*abs(abs(cu)-.25))**2*1.5)*np.cos(np.pi*cu*2-np.pi)**2
        kn=stocking(u,v)*.0011
        for cx in(.052,): # two cables down the front
            d=arc-np.sign(arc)*cx; on=front&(abs(d)<.021); ph=2*np.pi*y/.085; a=.010*np.sin(ph); r1,r2=abs(d-a),abs(d+a); over=np.cos(ph)>0; rope=lambda r:np.sqrt(np.clip(1-(r/.0088)**2,0,1)); top=np.where(over,rope(r1),rope(r2)); bot=np.where(over,rope(r2),rope(r1)); cable=np.maximum(top*.0042,bot*.0026)+stocking(d*1.2,y)*.0004; kn=np.where(on,cable,kn); gr=np.where(on,np.clip(.45-cable/.0042*.6,0,.45),gr)
        h+=np.where(isb|sl,kn,0); gr=np.maximum(gr,np.where((isb|sl)&~(front&(abs(abs(arc)-.052)<.021)),.28*(1-np.clip(kn/.0011,0,1)),0))
    def rib(on,u,step=.0075,deep=.0013):
        nonlocal h,gr; r=.5+.5*np.cos(2*np.pi*u/step); h=np.where(on,r**.7*deep,h); gr=np.where(on,.35*(1-r)**2,gr)
    # ---- how it is put together ----
    if c['sleeve']: seam(np.where((y>1.2)&(isb|sl),sv,9))
    if name not in('sweater','jacket'): seam(np.where(isb&(y<1.24),(abs(ang)-np.pi/2)*.18,9))
    if name in('sherwani','blazer','overcoat','kurta','waistcoat','denim') : seam(np.where(back,x,9),on=y<1.5)
    edgew=.0022
    closed=c['front']!='open'; top=c['button'] if c['front']=='v' else 9; line=front&closed&(name not in('hoodie','sweater','anarkali','kurta'))&(y<top)
    step=np.where(line,ss(-.0012,.0012,x),0); h+=step*.0013*ss(.02,0,ax); gr=np.maximum(gr,np.where(line,.6*g(x+.0012,.0011),0)); m0=np.zeros_like(m)
    def tilev(d,along): return art.tile(bt,d/.05*bw,along*q)
    def tileh(d,rep): return art.tile(bt,d/.05*bw,rep*bh)
    def flowers(lo,hi,every=1.):
        nonlocal m; a=art.tile(qt,ang*.19*q,-y*q); m=np.where(isb&(y>lo)&(y<hi),a*.8,m)
        a=art.tile(qt,ang*.058*q,al*q); m=np.where(sl&(al>.0725)&(al<end-.056),a*.8,m)
    collar=lambda:np.where(col&(pv>.0005)&(pv<.0495),art.tile(bt,pv/.05*bw,(mx-.03)*q),0)
    if name=='sherwani':
        flowers(hem+.055,1.4325); m=np.where(front&(ax<.066),0,m); m=np.where(isb&(he<.055),np.where((he>.002)&(he<.052),tileh(he-.002,ang/(2*np.pi)*18),0),m); on=front&(abs(ax-.034)<.027)&(he>.002); m=np.where(on,np.where(abs(ax-.034)<=.025,tilev(ax-.009,y),0),m)
    if name in('sherwani','anarkali'): m=np.where(sl&(al>end-.056),np.where((al<end-.003)&(al>end-.053),tileh(end-.003-al,ang/(2*np.pi)*3),0),m); m=np.maximum(m,collar())
    if name=='anarkali':
        flowers(.62,1.02); yoke=isb&(y>1.13+(.03 if B.her else 0)); m=np.where(yoke,0,m); wl=1.12+(.03 if B.her else 0); m=np.where(isb&(abs(y-wl)<.027),np.where(abs(y-wl)<.025,tileh(y-wl+.025,ang/(2*np.pi)*12),0),m)
        on=front&(ax<.026)&(y>1.17)&(y<1.5); m=np.where(front&(ax<.030)&(y>1.17),0,m); m=np.where(on,tilev(x+.025,y),m)
        for a,b in((.0,.05),(.075,.05)): m=np.where(isb&(he>a+.002)&(he<a+.052),tileh(he-a-.002,ang/(2*np.pi)*(24 if a==0 else 16)),m)
        m=np.where(isb&(abs(he-.064)<.0022)|isb&(abs(he-.136)<.0018),1,m)
    if name=='kurta':
        pl=front&(ax<.021)&(y>1.20); raised(np.where(front&(y>1.19),np.maximum(ax-.021,1.20-y),9),t=.0012); k_=front&(ax<.0185)&(y>1.205); m=np.where(k_,art.tile(bt,(x+.0185)/.037*bw,y*q*1.35),m)
        for e_,o_ in((he,isb),(end-al,sl)): stitch(e_-.018,arc if o_ is isb else ang*.05,o_); stitch(e_-.022,arc if o_ is isb else ang*.05,o_)
        m=np.where(sl&(abs(end-al-.034)<.010),art.tile(bt,(end-al-.024)/.020*bw,ang/(2*np.pi)*5*bh),m); m=np.maximum(m,np.where(col&(pv>.004)&(pv<.046),art.tile(bt,(pv-.004)/.042*bw,(mx-.03)*q*1.2),0)); sd=(abs(ang)-np.pi/2)*.18; stitch(abs(sd)-.012,y,isb&(y<.82))
    if name in('blazer','overcoat','waistcoat'):
        y0={'blazer':.94,'overcoat':.86,'waistcoat':.985}[name]; w={'blazer':.115,'overcoat':.135,'waistcoat':.085}[name]; cx={'blazer':.112,'overcoat':.125,'waistcoat':.092}[name]; 
        if name!='waistcoat': raised(np.where(front,box(cx,y0-.02,w,.05),9),t=.0018); seam(np.where(front&(abs(ax-cx)<w/2),y-y0-.007,9))
        else:
            raised(np.where(front,box(cx,y0,w,.016,.002),9),t=.0012)
        raised(np.where(front&(x>0),box(.112 if name!='waistcoat' else .1,1.325 if name!='waistcoat' else 1.29,.088 if name!='waistcoat' else .07,.017,.002),9),t=.0014)
        dart=front&(y<1.27)&(y>y0+.02); seam(np.where(dart,ax-.088-.02*ss(1.0,1.27,y),9),depth=.0004,dark=.22,w=.0015)
        ed=np.where(front,-opn,9); stitch(ed-.005,y,(front)&(y<top+.02)) if name!='waistcoat' else stitch(np.minimum(ed,he2)-.005,y+x,front)
        if c['sleeve']:
            for i in range(4 if name=='blazer' else 0): d=np.hypot((ang-1.9)*.045,al-end+.020+.016*i); h+=.0022*np.sqrt(np.clip(1-(d/.0062)**2,0,1))*sl; gr=np.maximum(gr,np.where(sl,.55*(d<.0062)+.3*g(d-.0066,.0009),0))
            seam(np.where(sl,(ang-1.75)*.055,9),on=al>end-.10,dark=.3)
        if name=='overcoat':
            raised(np.where(back,np.maximum(abs(y-1.09)-.021,ax-.105),9),t=.0016)
            stitch(end-al-.03,ang*.05,sl)
        lap_=parts&(mx>.69); u_=np.where(my-sh.band<.0975,my-sh.band-.02,my-sh.band-.105); stitch(u_-.066,mx,lap_); stitch(pv-.108,mx,col)
    if c['collar'] in('lapel','fold','hood'): gr=np.maximum(gr,np.where(col,.45*ss(.086,.100,pv),0))
    if c['collar']=='lapel': gr=np.maximum(gr,np.where(lap_,.42*ss(.062,.073,u_),0))
    if name=='jacket':
        zp=front&(-opn<.0075); teeth=(np.abs(((y+.0022*(x>0))/.0044)%1-.5)<.27); gl=np.maximum(gl,np.where(front&(-opn<.0045),.35+.65*teeth,0)); gr=np.maximum(gr,np.where(zp,.55*(1-teeth),0)); raised(np.where(front,.012+opn,9)*-1*0+np.where(front,.0095+opn,9)*1.,t=.0010); stitch(-opn-.014,y,front)
        seam(np.where(isb,y-1.36,9),on=ax>0,dark=.35); stitch(np.where(isb,abs(y-1.36)-.005,9),arc,isb); stitch(sv+.007,y,isb&(y>1.2))
        for sx in(1,-1): # slanted zip pockets
            u=(ax-.118)*np.cos(.42)+(y-1.0)*np.sin(.42)*-1; v=(ax-.118)*np.sin(.42)+(y-1.0)*np.cos(.42); on=front&(np.sign(x)==sx)&(abs(v)<.062); t2=np.abs((v/.0044)%1-.5)<.27; gl=np.maximum(gl,np.where(on&(abs(u)<.0032),.3+.7*t2,0)); raised(np.where(front&(np.sign(x)==sx),np.maximum(abs(u)-.0085,abs(v)-.068),9),t=.0010); stitch(np.where(on,abs(u)-.0115,9),v,on)
        seam(np.where(isb,he-.042,9)); stitch(np.where(isb,he-.047,9),arc,isb); stitch(np.where(isb,he-.005,9),arc,isb); seam(np.where(sl,end-al-.045,9)); stitch(np.where(sl,end-al-.050,9),ang*.05,sl)
        for a in range(5): gr=np.maximum(gr,np.where(sl&(abs(al-.286)<.05),.12*np.clip(np.sin((al-.286)*220+2*np.cos(ang)),0,1)*g(al-.286,.03),0)); h+=np.where(sl,-.0006/5*np.clip(np.sin((al-.286)*220+2*np.cos(ang)),0,1)*g(al-.286,.035),0)
        stitch(pv-.045,mx,col); stitch(pv-.006,mx,col)
    if name=='denim':
        T=1; tw=lambda d,a,on:(stitch(d,a,on,T,.0055),stitch(d-.006,a,on,T,.0055))
        yk=1.345-.02*np.where(front,1,-.6)*0; seam(np.where(isb,y-1.345,9)); tw(np.where(isb,y-1.3485,9),arc,isb&(-opn>.02)); tw(sv+.0045,y,isb&(y>1.2)); seam(np.where(isb,he-.045,9)); stitch(np.where(isb,he-.049,9),arc,isb,T); stitch(np.where(isb,he-.006,9),arc,isb,T); tw(-opn-.004,y,front); stitch(-opn-.030,y,front,T)
        raised(np.where(front,np.maximum(np.maximum(abs(ax-.118)-.052,y-1.338),1.285-.018*(1-abs(ax-.118)/.052)-y),9),t=.0016); d=np.maximum(np.maximum(abs(ax-.118)-.052,y-1.338),1.285-.018*(1-abs(ax-.118)/.052)-y); stitch(np.where(front,d+.004,9),x+y,front&(y<1.336),T)
        d=np.maximum(np.maximum(abs(ax-.118)-.050,y-1.27),1.165+.25*abs(ax-.118)-y); stitch(np.where(front,d,9),x+y,front&(y<1.275),T); r_=np.hypot(ax-.118,y-1.283); gl=np.maximum(gl,np.where(front,(r_<.0072)*.8,0)); h+=np.where(front,.0016*np.sqrt(np.clip(1-(r_/.0072)**2,0,1)),0)
        for s_ in(-1,1): u=ax-.075-.045*(y-.9)/.4*1.0; seam(np.where((front|back)&(y<1.34)&(he>.045),u,9),dark=.18); stitch(np.where((front|back)&(y<1.34)&(he>.045),u-.0045,9),y,isb,T*.9)
        seam(np.where(sl,end-al-.045,9)); stitch(np.where(sl,end-al-.049,9),ang*.05,sl,T); stitch(np.where(sl,end-al-.006,9),ang*.05,sl,T); stitch(pv-.107,mx,col,T); stitch(pv-.101,mx,col,T*.0); stitch(np.where(col,np.minimum(mx-.034,.646-mx),9),my,col&(pv>.055),T)
    if name=='nehru':
        raised(np.where(front&(x>0),box(.1,1.31,.085,.018,.002),9),t=.0014); [raised(np.where(front,box(.115,.95,.105,.040),9),t=.0016)]; seam(np.where(front&(abs(ax-.115)<.0525),y-.972,9)); stitch(np.where(front&(ax<.05),ax-.018,9),y,front&(x>0)); stitch(np.where(isb,he-.012,9),arc,isb); stitch(-fld(build.armhole)-.006,y,isb&(y>1.1)); stitch(pv-.045,mx,col); stitch(pv-.005,mx,col); seam(np.where(back,x,9))
    if name=='waistcoat': stitch(-fld(build.armhole)-.006,y,isb&(y>1.1)); raised(np.where(back,np.maximum(abs(y-1.03)-.009,ax-.10),9),t=.0010)
    if name=='hoodie':
        d=np.maximum(np.maximum(ax-(.142-.55*np.clip(y-1.0,0,1)),y-1.10),he*-1+.062); raised(np.where(front,d,9),t=.0022); stitch(np.where(front,d+.006,9),x+y,front); stitch(np.where(front,d+.011,9),x+y,front); stitch(abs(sv)-.006,y,(isb|sl)&(y>1.2)); rib(isb&(he<.058),arc); rib(sl&(al>end-.062),ang*.045); seam(np.where(isb,he-.058,9),dark=.3); seam(np.where(sl,end-al-.062,9),dark=.3); stitch(pv-.022,mx,col); stitch(pv-.030,mx,col)
        for s_ in(1,-1): # cords
            cx=s_*(.030+.004*np.sin(y*40)); d=x-cx; on=front&(y>1.27+.012*(s_>0))&(y<1.49); r_=np.sqrt(np.clip(1-(d/.0038)**2,0,1)); m=np.where(on&(abs(d)<.0038),1,m); h+=np.where(on,r_*.0028,0); gr=np.maximum(gr,np.where(on,.4*g(abs(d)-.0045,.0015),0))
    if name=='sweater': rib(isb&(he<.062),arc,.0095,.0016); rib(sl&(al>end-.065),ang*.045,.0085,.0016); rib(col,mx,.0085,.0018)
    if c['front']=='closed' and name in('sherwani',): pass
    m=np.clip(m,0,1); thread=.5+.5*np.sin((Xp+Yp)*1.9)
    if c['metal']: h+=m*(.00075+.0002*thread); gr=np.maximum(gr,.25*np.clip(bl(m,3)-m,0,1))
    h[~(hit|parts)]=0; return h,m,np.clip(gr,0,.85),np.clip(gl,0,1)
