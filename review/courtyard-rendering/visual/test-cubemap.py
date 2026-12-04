import ctypes as c
from pathlib import Path
import os
import re
import math
import json
import argparse
import hashlib
import itertools
import struct
import zlib

parser=argparse.ArgumentParser(description="Compare two actual avatar-depth lookup shaders on an offscreen Windows ANGLE GPU.")
parser.add_argument('public',type=Path,help='public game source tree')
parser.add_argument('candidate',type=Path,help='candidate game source tree')
parser.add_argument('output',type=Path,help='directory for JSON result and PNG readbacks')
parser.add_argument('--angle',type=Path,default=Path(os.environ.get('ProgramFiles',r'C:\Program Files')) / 'Mozilla Firefox',help='directory containing matching 64-bit libEGL.dll and libGLESv2.dll')
args=parser.parse_args()
args.output.mkdir(parents=True,exist_ok=True)

dll_dir = os.add_dll_directory(str(args.angle.resolve()))
egl = c.WinDLL(str(args.angle / 'libEGL.dll'))
gl = c.WinDLL(str(args.angle / 'libGLESv2.dll'))
P, I, U, F = c.c_void_p, c.c_int, c.c_uint, c.c_float
def bind(lib, name, ret, *args):
    fn = getattr(lib, name)
    fn.restype, fn.argtypes = ret, args
    return fn

def ints(*values):
    return (I * len(values))(*values)

display = bind(egl, 'eglGetDisplay', P, P)(None)
major, minor = I(), I()
def require(cond, desc):
    if not cond:
        raise RuntimeError(desc + ' EGL error ' + hex(egl.eglGetError()))
require(bind(egl, 'eglInitialize', I, P, P, P)(display,c.byref(major),c.byref(minor)), 'initialize')
cfg, n = P(), I()
require(bind(egl,'eglChooseConfig',I,P,P,P,I,P)(display,ints(0x3033,1,0x3040,4,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3025,24,0x3038),c.byref(cfg),1,c.byref(n)) and n.value,'config')
surf = bind(egl,'eglCreatePbufferSurface',P,P,P,P)(display,cfg,ints(0x3057,512,0x3056,512,0x3038))
ctx = bind(egl,'eglCreateContext',P,P,P,P,P)(display,cfg,None,ints(0x3098,2,0x3038))
require(bind(egl,'eglMakeCurrent',I,P,P,P,P)(display,surf,surf,ctx),'current')
get = bind(gl,'glGetString',c.c_char_p,U)
report={'renderer':get(0x1F01).decode(),'version':get(0x1F02).decode(),'egl':f'{major.value}.{minor.value}'}

libthree=(args.public/'vendor'/'three-r128.min.js').read_text(encoding='utf-8')
packing=libthree.split('const float PackUpscale',1)[1].split('float unpackRGBAToDepth',1)[0]
packing='const float PackUpscale'+packing.replace(r'\n','\n').replace(r'\t','\t')

for name,ret,signature in [
 ('glCreateShader',U,[U]),('glShaderSource',None,[U,I,P,P]),('glCompileShader',None,[U]),('glGetShaderiv',None,[U,U,P]),('glGetShaderInfoLog',None,[U,I,P,P]),
 ('glCreateProgram',U,[]),('glAttachShader',None,[U,U]),('glBindAttribLocation',None,[U,U,c.c_char_p]),('glLinkProgram',None,[U]),('glGetProgramiv',None,[U,U,P]),('glGetProgramInfoLog',None,[U,I,P,P]),('glUseProgram',None,[U]),
 ('glGenFramebuffers',None,[I,P]),('glBindFramebuffer',None,[U,U]),('glFramebufferTexture2D',None,[U,U,U,U,I]),('glCheckFramebufferStatus',U,[U]),('glGenTextures',None,[I,P]),('glBindTexture',None,[U,U]),('glTexParameteri',None,[U,U,I]),('glTexImage2D',None,[U,I,I,I,I,I,U,U,P]),
 ('glGetUniformLocation',I,[U,c.c_char_p]),('glUniform1i',None,[I,I]),('glUniform1f',None,[I,F]),('glUniform3f',None,[I,F,F,F]),('glGenBuffers',None,[I,P]),('glBindBuffer',None,[U,U]),('glBufferData',None,[U,c.c_ssize_t,P,U]),('glEnableVertexAttribArray',None,[U]),('glVertexAttribPointer',None,[U,I,U,c.c_ubyte,I,P]),
 ('glClearColor',None,[F,F,F,F]),('glClear',None,[U]),('glViewport',None,[I,I,I,I]),('glDrawArrays',None,[U,I,I]),('glReadPixels',None,[I,I,I,I,U,U,P]),('glGetError',U,[]) ]:
    bind(gl,name,ret,*signature)
for name,signature in [('glUniformMatrix3fv',[I,I,c.c_ubyte,P]),('glEnable',[U]),('glDisable',[U]),('glGenRenderbuffers',[I,P]),('glBindRenderbuffer',[U,U]),('glRenderbufferStorage',[U,U,I,I]),('glFramebufferRenderbuffer',[U,U,U,U]),('glDepthFunc',[U])]:
    bind(gl,name,None,*signature)
def program(vsrc,fsrc):
    p=gl.glCreateProgram()
    for typ,src in [(0x8B31,vsrc),(0x8B30,fsrc)]:
        sh=gl.glCreateShader(typ); ss=c.c_char_p(src.encode()); gl.glShaderSource(sh,1,c.byref(ss),None); gl.glCompileShader(sh)
        ok=I(); gl.glGetShaderiv(sh,0x8B81,c.byref(ok))
        if not ok.value:
            log=c.create_string_buffer(4000);gl.glGetShaderInfoLog(sh,4000,None,log);raise RuntimeError(log.value)
        gl.glAttachShader(p,sh)
    gl.glBindAttribLocation(p,0,b'pos'); gl.glLinkProgram(p);ok=I();gl.glGetProgramiv(p,0x8B82,c.byref(ok))
    if not ok.value:
        log=c.create_string_buffer(4000);gl.glGetProgramInfoLog(p,4000,None,log);raise RuntimeError(log.value)
    return p
def loc(p,s):
    return gl.glGetUniformLocation(p,s.encode())
def buffer(points):
    values=(F*len(points))(*points);gl.glBufferData(0x8892,c.sizeof(values),values,0x88e4);gl.glVertexAttribPointer(0,3,0x1406,0,0,None)
def triquad(p0,p1,p2,p3):
    return [v for p in [p0,p1,p2,p2,p1,p3] for v in p]
far=24000
cube=U(); gl.glGenTextures(1,c.byref(cube)); gl.glBindTexture(0x8513,cube)
for param,val in [(0x2801,0x2600),(0x2800,0x2600),(0x2802,0x812f),(0x2803,0x812f)]:
    gl.glTexParameteri(0x8513,param,val)
for face in range(6):
    gl.glTexImage2D(0x8515+face,0,0x1908,512,512,0,0x1908,0x1401,None)
fb=U();gl.glGenFramebuffers(1,c.byref(fb));vbo=U();gl.glGenBuffers(1,c.byref(vbo));gl.glBindBuffer(0x8892,vbo);gl.glEnableVertexAttribArray(0)
target=U();gl.glGenTextures(1,c.byref(target));gl.glBindTexture(0x0de1,target);gl.glTexImage2D(0x0de1,0,0x1908,65,65,0,0x1908,0x1401,None);gl.glTexParameteri(0x0de1,0x2801,0x2600);gl.glTexParameteri(0x0de1,0x2800,0x2600)
depthbuffer=U();gl.glGenRenderbuffers(1,c.byref(depthbuffer));gl.glBindRenderbuffer(0x8d41,depthbuffer);gl.glRenderbufferStorage(0x8d41,0x81a6,512,512)
orient='''uniform mat3 basis;
vec3 rotateScene(vec3 v){return basis*v;}'''
writer=program(orient+'''attribute vec3 pos; varying highp vec3 world;uniform vec3 eye;uniform int face;
void main(){world=rotateScene(pos);vec3 v=world-eye;vec3 p;
if(face==0)p=vec3(-v.z,-v.y,v.x);else if(face==1)p=vec3(v.z,-v.y,-v.x);else if(face==2)p=vec3(v.x,v.z,v.y);
else if(face==3)p=vec3(v.x,-v.z,-v.y);else if(face==4)p=vec3(v.x,-v.y,v.z);else p=vec3(-v.x,-v.y,-v.z);
gl_Position=vec4(p.x,p.y,p.z*1.000004166675-.1000002083,p.z);}''',
    '#extension GL_EXT_frag_depth : require\nprecision highp float; varying highp vec3 world;uniform vec3 eye;'+packing+'void main(){float d=clamp(length(world-eye)/24000.,0.,1.);gl_FragDepthEXT=d;gl_FragColor=packDepthToRGBA(d);}')

def cross(a,b):
    return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def basis(a,b):
    return (*b,*cross(a,b),*a)
def set_pose(p,axes):
    gl.glUniform3f(loc(p,'eye'),*(v*16 for v in axes[3:6]))
    gl.glUniform3f(loc(p,'avatarDepthEye'),*(v*16 for v in axes[3:6]))
    gl.glUniformMatrix3fv(loc(p,'basis'),1,0,(F*9)(*axes))
def capture(slope,control,axes,at_seam):
    gl.glBindFramebuffer(0x8d40,fb);gl.glFramebufferRenderbuffer(0x8d40,0x8d00,0x8d41,depthbuffer);gl.glEnable(0x0b71);gl.glDepthFunc(0x0203)
    gl.glViewport(0,0,512,512);gl.glUseProgram(writer);set_pose(writer,axes)
    floor=triquad((-3000,-20*slope,-20),(3000,-20*slope,-20),(-3000,3000*slope,3000),(3000,3000*slope,3000))
    center=64 if at_seam else 0
    def wall(left,right):
        return triquad((center+left,-50,64),(center+right,-50,64),(center+left,55,64),(center+right,55,64))
    blocker=wall(-24,24) if control=='wall' else wall(-24,-5)+wall(5,24) if control=='gap' else []
    buffer(floor+blocker)
    for face in range(6):
        gl.glFramebufferTexture2D(0x8d40,0x8ce0,0x8515+face,cube,0)
        assert gl.glCheckFramebufferStatus(0x8d40)==0x8cd5
        gl.glClearColor(1,1,1,1);gl.glClear(0x4000|0x0100);gl.glUniform1i(loc(writer,'face'),face)
        gl.glDrawArrays(4,0,(len(floor)+len(blocker))//3)
def lookup_file(file):
    t=Path(file).read_text(encoding='utf-8');return re.search('const lookupShader=`(.*?)`;',t,re.S)[1]
def sampler(lookup):
    return program('''attribute vec3 pos;
void main(){gl_Position=vec4(pos,1.);}''',
        '#extension GL_OES_standard_derivatives : enable\nprecision highp float;\n'+lookup+'\n'+orient+
        '''\nuniform vec3 pivot;uniform float stepX,stepZ,slope;void main(){
          float x=pivot.x+(gl_FragCoord.x-32.5)*stepX;float z=pivot.z+(gl_FragCoord.y-32.5)*stepZ;
          vec3 world=rotateScene(vec3(x,pivot.y+slope*z,z));gl_FragColor=avatarOccluded(world)?vec4(1,0,0,1):vec4(0,1,0,1);}''')
points=triquad((-1,-1,0),(1,-1,0),(-1,1,0),(1,1,0))
def sample(p,z,dx,dz,slope,x,axes):
    gl.glBindFramebuffer(0x8d40,fb);gl.glFramebufferRenderbuffer(0x8d40,0x8d00,0x8d41,0);gl.glDisable(0x0b71)
    gl.glFramebufferTexture2D(0x8d40,0x8ce0,0x0de1,target,0);assert gl.glCheckFramebufferStatus(0x8d40)==0x8cd5
    gl.glViewport(0,0,65,65);gl.glUseProgram(p);buffer(points)
    for key,value in [('avatarDepthFar',far),('avatarDepthSize',512),('stepX',dx),('stepZ',dz),('slope',slope)]:gl.glUniform1f(loc(p,key),value)
    set_pose(p,axes);gl.glUniform1i(loc(p,'avatarDepthEnabled'),1);gl.glUniform1i(loc(p,'avatarDepthMap'),0);gl.glUniform3f(loc(p,'pivot'),x,0,z)
    gl.glDrawArrays(4,0,6);out=(c.c_ubyte*(65*65*4))();gl.glReadPixels(0,0,65,65,0x1908,0x1401,out)
    assert all(out[i+3]==255 and out[i]+out[i+1]==255 for i in range(0,len(out),4)), list(out[:4])
    return bytes(out[::4])

def write_mask(name,mask):
    def chunk(kind,data):
        return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data))
    # Gray is visible, black is hidden. Store each raster sample once.
    pixels=b''.join(b'\0'+bytes(255-v for v in mask[y*65:y*65+65]) for y in reversed(range(65)))
    data=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',65,65,8,0,0,0,0))+chunk(b'IDAT',zlib.compress(pixels))+chunk(b'IEND',b'')
    (args.output/(name+'.png')).write_bytes(data)
def direction(axis,sign):
    return tuple(sign if i==axis else 0 for i in range(3))
def label(axis,sign):
    return ('+' if sign>0 else '-')+'XYZ'[axis]
def cases():
    for a,sa in itertools.product(range(3),[-1,1]):
        yield 'faces',label(a,sa),basis(direction(a,sa),direction((a+1)%3,1))
    for (a,b),(sa,sb) in itertools.product(itertools.combinations(range(3),2),itertools.product([-1,1],repeat=2)):
        yield 'seams',label(a,sa)+'/'+label(b,sb),basis(direction(a,sa),direction(b,sb))

examples={}
def test_tree(tree,variant):
    file=tree/'plate'/'avatar-depth.js'
    lookup=lookup_file(file)
    p=sampler(lookup)
    result={'lookupSHA256':hashlib.sha256(lookup.encode()).hexdigest(),'sourceSHA256':hashlib.sha256(file.read_bytes()).hexdigest(),'faces':{},'seams':{}}
    best={'faces':-1,'seams':-1}
    for group,name,axes in cases():
        seam=group=='seams'
        counts={'openErrors':0,'wallHidden':0,'foreVisible':0,'gapVisible':0,'adjacentVisible':0}
        for slope in (0.,.125,-.125):
            capture(slope,'open',axes,seam)
            for z in (128,256,512):
                mask=sample(p,z,.125,.003,slope,z if seam else 0,axes)
                counts['openErrors']+=mask.count(255)
                if name=='+Z' or seam:
                    key={'direction':name,'slope':slope,'z':z}
                    if variant=='public' and mask.count(255)>best[group]:
                        best[group]=mask.count(255)
                        examples[group]=key
                    if examples.get(group)==key:
                        write_mask(variant+('-seam' if seam else '-face'),mask)
        target_x=128 if seam else 0
        capture(0,'wall',axes,seam)
        counts['wallHidden']=sample(p,128,.125,.003,0,target_x,axes).count(255)
        counts['foreVisible']=sample(p,32,.125,.003,0,32 if seam else 0,axes).count(0)
        counts['adjacentVisible']=sample(p,128,.125,.003,0,target_x+80,axes).count(0)
        capture(0,'gap',axes,seam)
        counts['gapVisible']=sample(p,128,.125,.003,0,target_x,axes).count(0)
        if name=='+X/+Z':
            # A wider cross-section includes both physical walls and the opening.
            write_mask(variant+'-wall-gap',sample(p,128,1.,.003,0,target_x,axes))
        result[group][name]=counts
    result['glError']=gl.glGetError()
    assert result['glError']==0
    return result
report.update({'cubemapSide':512,'sampleWindow':[65,65],'slopes':[0,.125,-.125],'depths':[128,256,512],
    'dX':.125,'dZ':.003,'seamPerWindow':{'firstFace':2112,'exactTie':1,'secondFace':2112},
    'public':test_tree(args.public,'public'),'candidate':test_tree(args.candidate,'candidate')})
report['picturedOpenCases']=examples
(args.output/'gpu-results.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
print(report['renderer'])
for version in ('public','candidate'):
    for group,table in [(k,report[version][k]) for k in ('faces','seams')]:
        print(version,group,{k:sum(d[k] for d in table.values()) for k in next(iter(table.values()))})
for group in ('faces','seams'):
    for name,case in report['candidate'][group].items():
        assert case['openErrors']==0, f'Unobstructed surface at {name}: {case}'
        for control in ('wallHidden','foreVisible','gapVisible','adjacentVisible'):
            assert case[control]==65*65, f'{name} {control}: {case[control]}'
