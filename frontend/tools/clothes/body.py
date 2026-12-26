import json,struct,numpy as np
def load(path):
    b=open(path,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; g=json.loads(b[20:20+n]); bn=b[28+n:]
    T={5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32}; W={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
    def acc(i):
        a=g['accessors'][i]; v=g['bufferViews'][a['bufferView']]; w=W[a['type']]; t=T[a['componentType']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); st=v.get('byteStride')
        sz=np.dtype(t).itemsize*w
        if st and st!=sz: r=np.stack([np.frombuffer(bn,t,w,o+k*st) for k in range(a['count'])])
        else: r=np.frombuffer(bn,t,a['count']*w,o).reshape(-1,w)
        return r/np.iinfo(t).max if a.get('normalized') else r
    return g,acc
def body(path,mesh=0):
    g,acc=load(path); p=g['meshes'][mesh]['primitives'][0]; at=p['attributes']; sk=g['skins'][0]
    return dict(p=acc(at['POSITION']).astype(float),n=acc(at['NORMAL']).astype(float),uv=acc(at['TEXCOORD_0']).astype(float),j=acc(at['JOINTS_0']).astype(int),w=acc(at['WEIGHTS_0']).astype(float),f=acc(p['indices']).reshape(-1,3).astype(int),
      names=[g['nodes'][k]['name'] for k in sk['joints']],inv=acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1).astype(float),parent={c:i for i,x in enumerate(g['nodes']) for c in x.get('children',[])},joints=sk['joints'],g=g)
