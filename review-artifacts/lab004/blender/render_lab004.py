import bpy, os
OUT=os.path.abspath(os.path.join(os.path.dirname(__file__),'.'))
scene=bpy.context.scene
scene.render.image_settings.file_format='PNG'
for name, loc in [('overview',(0,-18,10)),('cutaway',(-10,-15,7)),('system',(0,-20,5))]:
    cam=bpy.data.objects.get('Camera'); cam.location=loc
    from mathutils import Vector
    cam.rotation_euler=(Vector((0,0,1.5))-cam.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=os.path.join(OUT,f'lab004_ignition_{name}.png')
    bpy.ops.render.render(write_still=True)
