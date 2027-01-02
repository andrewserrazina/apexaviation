import bpy, math, os
from mathutils import Vector

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '.'))
os.makedirs(OUT, exist_ok=True)

def mat(name, color, metallic=0.0, rough=0.4, emission=None):
    m=bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Metallic'].default_value=metallic
    bs.inputs['Roughness'].default_value=rough
    if emission:
        bs.inputs['Emission Color'].default_value=(*emission,1); bs.inputs['Emission Strength'].default_value=2.5
    return m

def cube(name, loc, scale, material, bevel=0.12):
    bpy.ops.mesh.primitive_cube_add(location=loc); o=bpy.context.object; o.name=name; o.scale=scale; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        mod=o.modifiers.new('Soft edges','BEVEL'); mod.width=bevel; mod.segments=3
    o.data.materials.append(material); return o

def cyl(name, loc, radius, depth, material, rot=(0,0,0), verts=48):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot); o=bpy.context.object; o.name=name; o.data.materials.append(material); return o

def torus(name, loc, major, minor, material, rot=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=64, minor_segments=16, location=loc, rotation=rot); o=bpy.context.object; o.name=name; o.data.materials.append(material); return o

def curve(name, pts, material, bevel=0.035):
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=bevel; cu.bevel_resolution=3
    sp=cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts)-1)
    for b,p in zip(sp.bezier_points,pts): b.co=p; b.handle_left_type=b.handle_right_type='AUTO'
    ob=bpy.data.objects.new(name,cu); bpy.context.collection.objects.link(ob); ob.data.materials.append(material); return ob

bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
steel=mat('Housing',(0.12,0.16,0.2),0.75,0.25); dark=mat('Dark',(0.025,0.04,0.06),0.2,0.3); copper=mat('Copper',(0.65,0.22,0.06),0.6,0.28); gold=mat('Mechanical',(0.95,0.5,0.06),0.5,0.3); blue=mat('Left path',(0.03,0.32,0.9),0.1,0.25,(0.03,0.15,0.8)); red=mat('Right path',(0.9,0.08,0.05),0.1,0.25,(0.8,0.02,0.01)); white=mat('Spark',(1,0.85,0.25),0,0.2,(1,0.55,0.05)); green=mat('Panel',(0.05,0.55,0.25),0.1,0.35)
# base and title-like geometry
cube('Base',(0,0,-1.1),(7,4.5,0.35),dark,0.2)
# two representative magnetos
for x, label, color in [(-3.5,'Magneto_L',blue),(3.5,'Magneto_R',red)]:
    cube(label,(x,0,1.0),(1.45,1.3,1.55),steel,0.28)
    cyl(label+'_shaft',(x,0,1.0),0.38,3.0,gold,rot=(math.pi/2,0,0))
    torus(label+'_rotor',(x,0,1.0),0.82,0.12,gold,rot=(math.pi/2,0,0))
    cyl(label+'_coil',(x,0,1.0),0.48,0.7,copper,rot=(math.pi/2,0,0))
    cube(label+'_points',(x,0,2.35),(0.35,0.25,0.08),white,0.04)
# four generic cylinders and dual plugs
for i,x in enumerate([-2.7,-0.9,0.9,2.7],1):
    cyl(f'Cylinder_{i}',(x,0,3.7),0.72,1.0,steel)
    for y,col in [(-0.62,blue),(0.62,red)]:
        cyl(f'Plug_{i}_{y}',(x,y,4.25),0.16,0.5,white)
        curve(f'Harness_{i}_{y}',[(x,y,4.5),(x,y*0.7,3.1),(x*0.75,y*0.3,1.6)],col,0.055)
# switch/p-lead schematic at front
cube('Ignition_Switch',(0,-3.1,1.0),(2.2,0.32,0.85),dark,0.12)
for x in [-1.1,0,1.1]: cyl('Switch_'+str(x),(x,-3.48,1.05),0.22,0.12,white,rot=(math.pi/2,0,0))
curve('P_lead_L',[(-2.0,-1.4,1.2),(-2.8,-2.0,1.1),(-2.8,-2.8,1.0)],blue,0.06)
curve('P_lead_R',[(2.0,-1.4,1.2),(2.8,-2.0,1.1),(2.8,-2.8,1.0)],red,0.06)
# event markers
for x in [-2.7,-0.9,0.9,2.7]:
    cyl('Spark_L',(x,-0.62,4.55),0.09,0.25,white,rot=(math.pi/2,0,0)); cyl('Spark_R',(x,0.62,4.55),0.09,0.25,white,rot=(math.pi/2,0,0))
# camera/light
bpy.ops.object.camera_add(location=(0,-18,10), rotation=(math.radians(67),0,0)); cam=bpy.context.object; bpy.context.scene.camera=cam
# point camera at origin
def track(o, target=(0,0,1.5)):
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
track(cam); cam.data.lens=48
bpy.ops.object.light_add(type='AREA', location=(0,-5,13)); bpy.context.object.data.energy=1800; bpy.context.object.data.shape='DISK'; bpy.context.object.data.size=10
bpy.ops.object.light_add(type='AREA', location=(-9,-3,5)); bpy.context.object.data.energy=900; bpy.context.object.data.color=(0.15,0.3,1); bpy.context.object.data.size=6; track(bpy.context.object)
bpy.ops.object.light_add(type='AREA', location=(9,2,5)); bpy.context.object.data.energy=900; bpy.context.object.data.color=(1,0.15,0.05); bpy.context.object.data.size=6; track(bpy.context.object)
scene=bpy.context.scene; scene.render.engine='BLENDER_EEVEE'; scene.render.resolution_x=1200; scene.render.resolution_y=800; scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'; scene.render.filepath=os.path.join(OUT,'lab004_ignition_overview.png')
scene.world.color=(0.008,0.012,0.02)
scene.render.film_transparent=False
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'lab004_ignition_candidate.blend'))
bpy.ops.render.render(write_still=True)
# export selected complete scene as GLB
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'lab004_ignition_candidate.glb'), export_format='GLB', export_apply=True)
