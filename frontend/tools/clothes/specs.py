# The clothes. Metres, in the man's rest pose. hem: height; ease: air under the cloth; sleeve: how far down the forearm, None: none; flare: how much wider at the hem (x, z);
# front: 'closed', 'v' (crossed over below `button`, open above), 'open' (two edges `gap` apart at hem and chest); slit: open below this height in front; sides: slits at the sides
# neck: how far the neckline is let out; collar: 'band', 'fold', 'lapel', 'hood', 'roll', None. The rest is for the pictures (cloth.py) and the material.
base=dict(ease=.013,arm=0,sleeve=.95,flare=None,start=1.12,front='closed',slit=None,sides=None,neck=0,wave=0,button=None,gap=None,stand=.044,loose=.012,bend=2.5,mass=.25,rough=.7,metal=0,trimRough=.6,button_color=None,button_size=.0066,buttons=[],hide='all',weave='plain',points=0,wide=0,cutaway=0)
G=dict(
  sherwani=dict(her=dict(start=1.03,flare=(.075,.045)),hem=.46,flare=(.075,.07),slit=.90,collar='band',rough=.62,metal=.55,trimRough=.38,button_color='gold',buttons=[(0,1.462-.066*i) for i in range(9)]),
  kurta=dict(her=dict(start=1.03,flare=(.055,.03)),hem=.47,flare=(.055,.045),ease=.017,sides=.80,collar='band',stand=.03,loose=.03,bend=.8,rough=.82,metal=.45,trimRough=.42,button_color='gold',button_size=.005,buttons=[(0,1.462-.052*i) for i in range(5)]),
  anarkali=dict(hem=.27,flare=(.20,.19),wave=.013,start=1.13,ease=.011,collar='band',stand=.026,loose=.012,bend=.5,rough=.7,metal=.55,trimRough=.38,button_color='gold',button_size=.005,buttons=[(0,1.462-.045*i) for i in range(6)]),
  blazer=dict(hem=.80,flare=(.03,.028),ease=.017,arm=.004,front='v',button=1.075,cutaway=.05,collar='lapel',lapel=.078,loose=.004,bend=9,rough=.8,hide='most',weave='twill',button_color='#1d1a18',button_size=.0085,buttons=[(0,1.068),(0,.965)]),
  overcoat=dict(her=dict(start=1.03,flare=(.085,.055)),hem=.40,flare=(.085,.08),ease=.024,arm=.009,front='v',button=1.17,collar='lapel',lapel=.098,slit=.62,loose=.008,bend=8,mass=.4,rough=.9,hide='most',weave='wool',button_color='#1d1a18',button_size=.0125,buttons=[(s*.062,y) for y in(1.15,1.03,.91) for s in(1,-1)]),
  jacket=dict(hem=.86,ease=.018,arm=.006,front='open',gap=(.028,.045),collar='band',wide=.028,stand=.032,loose=.018,bend=6,her=dict(hold=.18,loose=.004,bend=10),rough=.42,hide='most',weave='leather',button_color=None),
  denim=dict(hem=.865,ease=.018,arm=.006,front='open',gap=(.022,.05),collar='fold',fall=.05,tip=.03,loose=.018,bend=6,her=dict(hold=.18,loose=.004,bend=10),rough=.88,trimRough=.8,hide='most',weave='denim',button_color='#b07a45',button_size=.0075,buttons=[('edge',1.36-.082*i) for i in range(6)]),
  waistcoat=dict(hem=.866,ease=.017,sleeve=None,front='v',button=1.24,collar=None,points=.05,loose=0,bend=16,rough=.75,hide='back',weave='twill',button_color='#1d1a18',button_size=.007,buttons=[(0,1.225-.062*i) for i in range(5)]),
  nehru=dict(hem=.83,flare=(.02,.018),ease=.016,sleeve=None,collar='band',stand=.036,slit=.875,loose=.004,bend=9,rough=.8,hide='torso',weave='wool',button_color='gold',button_size=.0075,buttons=[(0,1.45-.095*i) for i in range(6)]),
  hoodie=dict(hem=.85,ease=.024,arm=.012,collar='hood',loose=.035,bend=2,her=dict(hold=.13,loose=.006,bend=8,ease=.026),mass=.35,rough=.93,weave='fleece'),
  sweater=dict(hem=.85,ease=.020,arm=.009,collar='roll',loose=.03,bend=2.5,her=dict(hold=.13,loose=.006,bend=8,ease=.022),mass=.35,rough=.95,weave='knit'),
)
G={k:{**base,**v} for k,v in G.items()}
