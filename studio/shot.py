"""Yensen / Peugeot 208. Camera-calibrated body, wheel rig and tracking shot.
Run with Blender 5.3 from project root. Model designed for the camera arc in this shot.
"""
import bpy as b, math, sys, os
from math import pi,cos,sin
from mathutils import Vector
from pathlib import Path
from bisect import bisect_right
base=Path(__file__).resolve().parent
b.ops.wm.read_factory_settings(use_empty=True)
scene=b.context.scene
scene.name='Yensen • Peugeot 208 GT'
scene.render.engine='CYCLES'
prefs=b.context.preferences.addons['cycles'].preferences
try:
 prefs.compute_device_type='OPTIX'
 for d in prefs.get_devices_for_type('OPTIX'):d.use=d.type=='OPTIX'
 scene.cycles.device='GPU'
except Exception: pass
scene.render.use_persistent_data=True
scene.cycles.samples=14
scene.render.use_motion_blur=True
scene.render.motion_blur_shutter=.32
scene.cycles.use_denoising=True
scene.cycles.denoiser='OPTIX'
scene.cycles.max_bounces=2
scene.cycles.diffuse_bounces=0
scene.cycles.glossy_bounces=2
scene.cycles.use_adaptive_sampling=False
scene.cycles.use_light_tree=False
scene.view_settings.view_transform='Standard'
scene.render.resolution_x=1920
scene.render.resolution_y=1152
scene.render.resolution_percentage=90
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.render.image_settings.compression=14
scene.render.fps=30
scene.frame_end=127
scene.render.filepath=str(base/'frames'/'p')
world=b.data.worlds.new('Midnight')
world.use_nodes=True
next(n for n in world.node_tree.nodes if n.type=='BACKGROUND').inputs[0].default_value=(.012,.017,.029,1)
scene.world=world
def obj(name,data=None,parent=None):
 o=b.data.objects.new(name,data)
 scene.collection.objects.link(o)
 o.parent=parent
 return o
root=obj('208 • trayectoria')
shell=obj('Carrocería • suspensión',None,root)
cam=scene.camera=obj('Travelling',b.data.cameras.new('Óptica'))
F=4200
cam.data.lens=36*F/1920
cam.data.clip_end=180
def project(x,y,d):return Vector(((x-768)*d/F,(512-y)*d/F,-d))
def mesh(name,vs,fs,mat,parent=None,uv=None,smooth=False):
 m=b.data.meshes.new(name)
 m.from_pydata(vs,[],fs)
 m.update()
 if uv:
  layer=m.uv_layers.new()
  for loop in m.loops:layer.data[loop.index].uv=uv[loop.vertex_index]
 if smooth:
  for p in m.polygons:p.use_smooth=True
 m.materials.append(mat)
 return obj(name,m,parent)
def material(name):
 global nodes,links,out
 m=b.data.materials.new(name)
 m.use_nodes=True
 m.cycles.emission_sampling='NONE'
 nodes=m.node_tree.nodes
 links=m.node_tree.links
 nodes.clear()
 out=nodes.new('ShaderNodeOutputMaterial')
 return m
def node(typ,*inputs):
 n=nodes.new('ShaderNode'+typ)
 for i,val in enumerate(inputs):
  if val is None:continue
  if isinstance(val,b.types.NodeSocket):links.new(val,n.inputs[i])
  else:n.inputs[i].default_value=val
 return n
def cast(n):links.new(n.outputs[0],out.inputs[0])
def mathnode(op,*args):
 n=node('Math',*args);n.operation=op;return n.outputs[0]
def mix(op,k,a,c):
 n=node('MixRGB',k,a,c);n.blend_type=op;return n.outputs[0]
def emit(name,col,power=1):
 m=material(name)
 n=node('Emission',(*col,1),power)
 cast(n)
 return m,n.inputs[1]
def surface(name,c,metal,r):
 m=material(name)
 n=node('BsdfPrincipled',(*c,1),metal,r)
 cast(n)
 return m
black,_=emit('Interior arcos',(.001,.001,.0012))
rubber=surface('Michelin • caucho',(.012,.013,.016),.05,.44)
metal=surface('Aluminio • pulido',(.37,.4,.47),.74,.33)
graphite=surface('Grafito',(.034,.035,.04),.67,.24)
caliper=surface('Pinza de freno',(.16,.018,.009),.32,.3)
def box(name,loc,size,mat,parent=None,bevel=0):
 x,y,z=[l/2 for l in size]
 vs=[(i*x,j*y,k*z) for k in [-1,1] for j in [-1,1] for i in [-1,1]]
 o=mesh(name,vs,[(0,2,3,1),(4,5,7,6),(0,4,6,2),(1,3,7,5),(0,1,5,4),(2,6,7,3)],mat,parent)
 o.location=loc
 if bevel:
  mod=o.modifiers.new('Fillet','BEVEL');mod.width=bevel;mod.segments=3
 return o
# Parametric sections from hood edge over beltline, greenhouse and arches.
top=[(53,655),(55,612),(60,586),(86,536),(94,502),(106,472),(133,453),(154,431),(181,411),(210,394),(237,385),(310,374),(367,367),(441,294),(498,244),(540,215),(574,195),(612,180),(682,166),(802,151),(936,143),(1010,143),(1106,149),(1174,157),(1238,173),(1278,191),(1308,212),(1326,231),(1395,348),(1438,375),(1452,415),(1467,458),(1479,519),(1482,580)]
low=[(53,655),(55,792),(67,810),(119,821),(487,829),(845,839),(905,831),(917,778),(928,690),(945,618),(961,577),(986,541),(1003,532),(1025,531),(1046,548),(1062,579),(1073,633),(1079,703),(1073,799),(1354,732),(1370,671),(1394,579),(1410,539),(1432,511),(1450,508),(1462,519),(1473,557),(1482,608)]
shoulder=[(53,0),(164,.07),(490,.16),(755,.31),(856,.42),(910,.51),(1000,.77),(1070,1.05),(1150,1.40),(1280,2.05),(1407,2.79),(1482,3.28)]
def interp(pts,x):
 i=max(1,min(len(pts)-1,bisect_right(pts,(x,1e8))))
 a,c=pts[i-1];d,e=pts[i]
 return c+(e-c)*max(0,min(1,(x-a)/(d-a)))
def depth(x,y):
 bumper=6.67+interp(shoulder,x)+.11*((y-642)/195)**2
 if x>1020:bumper-=.10*((y-642)/195)**2
 hood=6.78+max(0,478-y)*.006+.00045*(x-300)+max(0,355-y)*.002
 front=max(bumper,hood) if x<1070 else bumper
 if y<366:front=max(front,7.58+(365-y)*.0046+max(0,190-y)*.012+.00042*(x-615))
 return front
paint=material('Azul • laca y reflejos de estudio')
tex=node('TexImage')
tex.image=b.data.images.load(str(base/'paint.png'))
tex.image.pack()
brightness=node('Emission',tex.outputs[0],1)
coat=node('BsdfAnisotropic',(.0011,.0016,.0023,1),.15)
cast(node('AddShader',brightness.outputs[0],coat.outputs[0]))
def panel(name,a,c,func,nx,ny):
 vs=[];fs=[];uv=[]
 for i in range(nx+1):
  x=a[0][0]+(a[-1][0]-a[0][0])*i/nx
  y1,y2=interp(a,x),interp(c,x)
  for j in range(ny+1):
   y=y1+(y2-y1)*j/ny
   vs.append(project(x,y,func(x,y)));uv.append((x/1536,1-y/1024))
   k=len(vs)-1
   if i*j:fs.append((k-ny-2,k-ny-1,k,k-1))
 o=mesh(name,vs,fs,paint,shell,uv,True)
 mod=o.modifiers.new('Canto de panel','SOLIDIFY');mod.thickness=.012
 return o
panel('Peugeot • capó, cabina, guardabarros y puertas',top,low,depth,490,108)
panel('Espejo izquierdo',[(328,335),(355,316),(384,303),(405,304),(415,312)],[(328,335),(333,368),(375,370),(415,312)],lambda x,y:7.86,44,12)
panel('Espejo derecho',[(1051,374),(1086,346),(1102,316),(1123,303),(1167,303),(1197,314),(1216,330)],[(1051,398),(1082,391),(1143,387),(1199,375),(1216,345)],lambda x,y:7.59-.001*(x-1090)+.000015*(x-1150)**2,62,18)
# Inset rear wheel housing, closed behind the rim
arch=[(1360,607),(1411,471),(1440,469),(1470,493),(1481,589),(1475,651),(1440,667),(1360,682)]
mesh('Pasarrueda posterior',[project(x,y,10.34) for x,y in arch],[tuple(range(len(arch)))],black,shell)
badgemat,_=emit('Marca • oro',(1,.69,.12),.92)
txt=b.data.curves.new('Placa','FONT')
txt.body='YENSEN'
txt.align_x='CENTER';txt.align_y='CENTER';txt.shear=.16;txt.space_character=1.16
txt.size=.078;txt.extrude=.00025
txt.materials.append(badgemat)
plate=obj('Yensen • placa de exposición',txt,shell)
plate.location=project(385,677,6.601)
plate.rotation_euler=(.025,.21,-.015)
# Lathe around the axle. The rotor, rubber and machined spokes turn as one.
def lathe(name,profile,mat,parent,n=80):
 vs=[];fs=[]
 for r,z in profile:
  for j in range(n):
   t=2*pi*j/n;vs.append((cos(t)*r,sin(t)*r,z))
  k=len(vs)-n
  if k:
   for j in range(n):
    a=k+j;c=k+(j+1)%n
    fs.append((a-n,c-n,c,a))
 return mesh(name,vs,fs,mat,parent,smooth=True)
def disk(r,z,h,mat,parent):
 return lathe('Disco',[(.0001,z), (r,z),(r,z+h),(.0001,z+h)],mat,parent)
def hoop(r,w,z,mat,parent):
 return lathe('Aro',[(r+w*cos(j*pi/6),z+w*sin(j*pi/6)) for j in range(13)],mat,parent)
radius=.321
axis=Vector((.897,0,.442)).normalized()
forward=Vector((-axis.z,0,axis.x))
centers=[(1007,7.45),(1441,9.53)]
wheels=[]
for i,(x,d) in enumerate(centers):
 for side in [1,-1]:
  hub=obj(('Delantera' if not i else 'Trasera')+str(side),None,root)
  hub.location=Vector(((x-768)*d/F,-.404,-d))-axis*(.096 if side==1 else 1.514)
  hub.rotation_euler[1]=-2.03
  spin=obj('Rueda',None,hub);wheels.append(spin)
  lathe('Neumático',[(.22,-.09),(.27,-.108),(.30,-.098),(.317,-.078),(.321,-.056),(.321,.071),(.303,.094),(.248,.105),(.22,.102),(.22,-.09)],rubber,spin)
  for z in [-.068,-.042,.022,.059]:hoop(.321,.0024,z,graphite,spin)
  if side==-1:
   disk(.264,-.088,.18,black,spin);continue
  for r in [.265,.28,.289]:hoop(r,.0017,-.105,rubber,spin)
  disk(.236,-.023,.07,graphite,spin)
  disk(.172,-.056,.016,metal,spin)
  disk(.122,-.066,.02,graphite,spin)
  hoop(.241,.009,-.098,metal,spin)
  hoop(.227,.009,-.095,graphite,spin)
  disk(.057,-.116,.07,graphite,spin)
  hoop(.028,.003,-.117,metal,spin)
  box('Freno',(-.136,0,-.063),(.05,.125,.04),caliper,hub,.012)
  for j in range(5):
   a=2*pi*j/5
   nut=disk(.006,-.125,.012,metal,spin);nut.location=(.044*cos(a),.044*sin(a),0)
   for direction in [-1,1]:
    poly=[(.035,-.017),(.11,-.018),(.221,.044),(.207,.097),(.16,.062),(.111,.025),(.042,.018)]
    pts=[(x*cos(a)-direction*y*sin(a),x*sin(a)+direction*y*cos(a)) for x,y in poly]
    vs=[(x,y,z+.068*math.hypot(x,y)) for z in [-.119,-.067] for x,y in pts]
    faces=[tuple(range(7)),tuple(range(7,14))]+[(k,(k+1)%7,7+(k+1)%7,k+7) for k in range(7)]
    o=mesh('Diamantado',vs,faces,graphite,spin)
    o.data.materials.append(metal);o.data.polygons[0].material_index=1
    mod=o.modifiers.new('Redondeo','BEVEL');mod.width=.003;mod.segments=2
  disk(.344,.112,.053,black,hub)
  liner=box('Guardapolvo',(0,.173,.087),(.741,.483,.13),black,hub,.04)
chassis=box('Bajos',(.13,-.205,-8.91),(1.30,.696,3.06),black,root,.10)
chassis.rotation_euler[1]=-.458
# Practical lighting, street and studio
def area(x,y,z,target,energy,w,h,col):
 lamp=b.data.lights.new('Softbox','AREA')
 lamp.energy=energy;lamp.color=col;lamp.shape='RECTANGLE'
 lamp.size=w;lamp.size_y=h
 o=obj('Softbox',lamp)
 o.location=(x,y,z);o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
 return o
area(5,.45,-5,(1,-.4,-8),165,1.5,1.5,(.97,.94,1))
area(2.5,2,-5,(.7,-.3,-8),230,4,1,(.81,.89,1))
area(3.6,.9,-12,(.8,-.3,-8),34,3,.24,(1,.62,.22))
area(6,1,-18,(3,-.3,-14),68,5,1,(.82,.89,1))
asphalt=material('Asfalto • basalto mojado')
tc=node('TexCoord').outputs['Object']
noise=node('TexNoise',tc);noise.inputs['Scale'].default_value=46;noise.inputs['Detail'].default_value=4.5
bump=node('Bump',.34,.006,noise.outputs[0])
road=node('BsdfAnisotropic',(.064,.056,.05,1),.075)
links.new(bump.outputs[0],road.inputs['Normal'])
concrete=node('BsdfPrincipled',(.007,.008,.012,1),0,.64)
links.new(bump.outputs[0],concrete.inputs['Normal'])
cast(node('AddShader',road.outputs[0],concrete.outputs[0]))
mesh('Pista',[(-90,-.725,30),(90,-.725,30),(90,-.725,-62),(-90,-.725,-62)],[(0,1,2,3)],asphalt)
wall=material('Celaje • gradiente de ámbar')
xyz=node('SeparateXYZ',node('TexCoord').outputs['Generated'])
x,y=xyz.outputs[0],xyz.outputs[1]
f=mathnode('ABSOLUTE',mathnode('SUBTRACT',x,.596))
g=mathnode('ADD',mathnode('MULTIPLY',f,15),mathnode('MULTIPLY',y,12))
power=mathnode('POWER',2.71828,mathnode('MULTIPLY',g,-1))
haze=node('TexNoise',node('TexCoord').outputs['Object'])
haze.inputs['Scale'].default_value=.25
haze.inputs['Detail'].default_value=6
power=mathnode('MULTIPLY',power,mathnode('MULTIPLY',haze.outputs[0],2.5))
cast(node('Emission',mix('ADD',power,(.002,.002,.003,1),(1.25,.48,.07,1))))
mesh('Fondo',[(-45,-.73,-50),(45,-.73,-50),(45,28,-50),(-45,28,-50)],[(0,1,2,3)],wall)
gold,_=emit('Tungsteno',(1,.48,.065),3.2)
dim,_=emit('Tungsteno tenue',(1,.4,.056),.48)
cool,_=emit('Cenital',(.82,.87,1),2.1)
for i in range(23):
 x0=1.91+1.86*i;z0=-9.6-3.7*i
 for direction in [-1]:
  x=x0-6.2
  for y,h,mat in [(-.644,.036,gold),(-.53,.009,dim),(-.305,.012,dim),(.066,.025,gold),(.12,.003,dim)]:
   o=box('Reflejo longitudinal',(x,y,z0),(.024,h,3.8),mat)
   o.rotation_euler[1]=-.466
# Lighting bloom and the running lights
led,flux=emit('LED de marcha',(.72,.87,1),4.4)
for x,y in [(130,506),(157,515),(730,522),(785,513),(840,505)]:
 p=project(x,y,depth(x,y)-.045)
 box('Proyector',p,(.033,.031,.009),led,shell,.004)
# Lens scatter, aligned to the headlamp array
halo=material('Dispersión • faros')
coords=node('SeparateXYZ',node('TexCoord').outputs['Generated'])
u=mathnode('SUBTRACT',coords.outputs[0],.5)
v=mathnode('SUBTRACT',coords.outputs[1],.5)
def bell(ux,vy):
 exponent=mathnode('ADD',mathnode('MULTIPLY',mathnode('MULTIPLY',u,u),-ux),mathnode('MULTIPLY',mathnode('MULTIPLY',v,v),-vy))
 return mathnode('POWER',2.71828,exponent)
stray=mathnode('ADD',mathnode('MULTIPLY',bell(28,890),.14),mathnode('ADD',mathnode('MULTIPLY',bell(142,30),.17),mathnode('MULTIPLY',bell(36,18),.034)))
radiance=node('Emission',(.43,.69,1,1),stray)
cast(node('AddShader',node('BsdfTransparent').outputs[0],radiance.outputs[0]))
for x,y in [(779,515),(141,510)]:
 light=mesh('Destello',[(-.69,-.28,0),(.69,-.28,0),(.69,.28,0),(-.69,.28,0)],[(0,1,2,3)],halo,shell)
 light.location=project(x,y,6.41)
 light.rotation_euler.z=.034
 light.visible_glossy=False
for x1,y1,x2,y2 in [(790,625,746,771),(826,620,780,762),(858,614,814,751),(68,609,83,727),(82,615,97,741),(97,620,113,752)]:
 v=[project(x,y,depth(x,y)-.04) for x,y in [(x1-3,y1),(x1+3,y1),(x2+3,y2),(x2-3,y2)]]
 mesh('Garra luminosa',v,[(0,1,2,3)],led,shell)
scene.use_nodes=True
nt=b.data.node_groups.new('Óptica • Halación','CompositorNodeTree')
scene.compositing_node_group=nt
nt.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
output=nt.nodes.new('NodeGroupOutput')
layers=nt.nodes.new('CompositorNodeRLayers')
glow=nt.nodes.new('CompositorNodeGlare')
if glow.inputs.get('Type'):glow.inputs['Type'].default_value='Fog Glow'
for k,v in [('Threshold',.94),('Strength',.98),('Size',.74)]:
 if glow.inputs.get(k):glow.inputs[k].default_value=v
nt.links.new(layers.outputs['Image'],glow.inputs[0])
nt.links.new(glow.outputs[0],output.inputs[0])
for x in [-1.17,-.012]:
 spot=area(x,-.16,-6.56,(x-.81,-.724,-4.81),4.2,.48,.14,(.55,.72,1))
 spot.parent=root
for o in scene.objects:
 if o.type=='LIGHT':o.data.specular_factor=.08
for frame in range(1,scene.frame_end+1):
 t=(frame-1)/30
 left=max(0,1-t/3.65)
 travel=6.2*left**2
 root.location=-forward*travel
 root.keyframe_insert('location',frame=frame)
 for wheel in wheels:
  wheel.rotation_euler[2]=travel/radius
  wheel.keyframe_insert('rotation_euler',frame=frame)
 shell.location.y=.002*math.sin(t*10)*left-.006*math.exp(-((t-3.3)/.23)**2)
 shell.keyframe_insert('location',frame=frame)
 cam.location=root.location+Vector((-.31*left,.07*left,4.6*left**2))
 cam.keyframe_insert('location',frame=frame)
 flux.default_value=10+55*math.exp(-((t-.49)/.2)**2)+7*math.exp(-((t-2.91)/.32)**2)
 flux.keyframe_insert('default_value',frame=frame)
 brightness.inputs[1].default_value=1-.29*left+.11*math.sin(t*8)*left
 brightness.inputs[1].keyframe_insert('default_value',frame=frame)
scene.frame_set(127)
for a in b.context.screen.areas:
 if a.type=='VIEW_3D':
  a.spaces.active.region_3d.view_perspective='CAMERA'
  a.spaces.active.overlay.show_overlays=False
  a.spaces.active.shading.color_type='TEXTURE'
b.context.preferences.filepaths.save_version=0
b.ops.wm.save_as_mainfile(filepath=str(base/'Yensen-208.blend'))
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if 'preview' in args:
 scene.render.resolution_percentage=60
 for i in (127,1,55):
  scene.frame_set(i);scene.render.filepath=str(base/('test%d.png'%i));b.ops.render.render(write_still=True)
if 'final' in args:
 b.ops.render.render(animation=True)

