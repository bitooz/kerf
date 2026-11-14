# Kerf · tool models: build tools in Blender, then render them for review and/or write the GLB.
#   blender -b --factory-startup --python-exit-code 1 --python build.py -- --files tools_saws,tools_edge [--tools saw,ryoba] [--render out/dir] [--glb out/tools.glb]
import bpy, sys, os, math, importlib, json, time
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lib

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opt = {argv[i][2:]: argv[i + 1] for i in range(0, len(argv) - 1, 2)}

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for f in opt['files'].split(','):
    importlib.import_module(f)
names = [n for n in opt.get('tools', '').split(',') if n] or list(lib.TOOLS)
missing = [n for n in names if n not in lib.TOOLS]
if missing: raise SystemExit('no such tool: ' + ', '.join(missing))

t0 = time.time()
built = lib.build(names)
info = {}
for n, (ob, tris) in built.items():
    lo, hi = lib.bounds(ob)
    info[n] = {'tris': tris, 'lo': [round(v, 2) for v in lo], 'hi': [round(v, 2) for v in hi], 'mats': [m.name for m in ob.data.materials],
               'bit': bool(ob.children)}
    print('TOOL %-10s %5d tris  x %6.1f..%-6.1f y %6.1f..%-6.1f z %6.1f..%-6.1f  %s%s' % (n, tris, lo.x, hi.x, lo.y, hi.y, lo.z, hi.z, ' '.join(info[n]['mats']), '  +bit' if ob.children else ''))
print('BUILT %d tools, %d tris, %.1fs' % (len(built), sum(v['tris'] for v in info.values()), time.time() - t0))


def cycles(samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'; prefs.get_devices()
    for d in prefs.devices: d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'; sc.cycles.samples = samples
    return sc


# ---------------------------------------------------------------------------------------------- review renders (Cycles, GPU)
def render(outdir):
    os.makedirs(outdir, exist_ok=True)
    sc = cycles(int(opt.get('samples', 48)))
    sc.cycles.use_denoising = True
    try: sc.cycles.denoiser = 'OPTIX'
    except Exception: pass
    RW, RH = 720, 540
    sc.render.resolution_x, sc.render.resolution_y = RW, RH
    sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 90
    sc.view_settings.view_transform = 'Filmic'; sc.view_settings.exposure = float(opt.get('exposure', -0.7))
    try: sc.view_settings.look = 'Medium High Contrast'
    except Exception: pass
    # the tools are Y-up: stand them on a stage turned a quarter turn, so that Blender's Z is their Y
    stage = bpy.data.objects.new('stage', None); sc.collection.objects.link(stage); stage.rotation_euler = (math.radians(90), 0, 0)
    for n, (ob, _) in built.items(): ob.parent = stage
    # light: a studio HDRI from Blender's own files, and a sun for a shadow with an edge
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    nt = w.node_tree; bg = nt.nodes['Background']
    env = nt.nodes.new('ShaderNodeTexEnvironment')
    hdr = os.path.join(bpy.utils.resource_path('LOCAL'), 'datafiles', 'studiolights', 'world', opt.get('hdri', 'interior') + '.exr')
    env.image = bpy.data.images.load(hdr); nt.links.new(env.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.8
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 2.2; sun.angle = math.radians(8)
    so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(48), math.radians(-12), math.radians(-35))
    gm = bpy.data.materials.new('ground'); gm.use_nodes = True
    gb = gm.node_tree.nodes['Principled BSDF']; gb.inputs['Base Color'].default_value = (0.20, 0.19, 0.18, 1); gb.inputs['Roughness'].default_value = 0.7
    bpy.ops.mesh.primitive_plane_add(size=4000); ground = bpy.context.active_object; ground.data.materials.append(gm)
    cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
    cam.lens = 85; cam.clip_start = 1; cam.clip_end = 20000
    th = math.tan(math.atan(36 / 2 / cam.lens)); tv = th * RH / RW          # half fields, as tangents
    g2b = lambda v: Vector((v[0], -v[2], v[1]))                             # game → Blender on the stage
    for n, (ob, _) in built.items():
        for m, (o2, _) in built.items():
            for o in [o2] + list(o2.children): o.hide_render = m != n
        bpy.context.view_layer.update()
        pts = [o.matrix_world @ v.co for o in [ob] + list(ob.children) for v in o.data.vertices]
        lo, hi = lib.bounds(ob)                                             # in Blender's world now
        c = (lo + hi) / 2; rad = max(2.0, (hi - lo).length / 2)
        ground.location = (c.x, c.y, lo.z - 0.01)
        saw = abs(hi.x - lo.x) < (hi.y - lo.y) * 0.25 and (hi.y - lo.y) > 12   # thin in X: a saw seen edge-on from the front
        views = [((1, 0.3, 0.55) if saw else (0.55, 0.6, 1), None), ((-0.8, 0.4, -0.6), None), ((0.2, 1, 0.35) if not saw else (1, 0.05, 0.02), None),
                 ((0.6, 0.55, 1) if not saw else (1, 0.25, 0.4), 0.3)]
        for i, (d, close) in enumerate(views):
            dv = g2b(d).normalized()
            right = dv.cross(Vector((0, 0, 1))).normalized() * -1; up = right.cross(dv) * -1
            if close:                                                       # close on the working end: what lies within a third of the tool's size of the origin
                near = [p for p in pts if p.length < max(3.0, rad * 2 * close)] or pts
                tgt = sum(near, Vector()) / len(near); use = near
            else:
                tgt = c; use = pts[::max(1, len(pts) // 4000)]
            dist = 1.0
            for p in use:                                                   # the nearest the camera can stand and still see every point
                r = p - tgt; along = r.dot(dv)
                dist = max(dist, along + abs(r.dot(right)) / th * 1.06, along + abs(r.dot(up)) / tv * 1.06)
            co.location = tgt + dv * dist
            co.rotation_euler = (-dv).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = os.path.join(outdir, '%s_%d.jpg' % (n, i))
            bpy.ops.render.render(write_still=True)
    for n, (ob, _) in built.items():
        ob.parent = None
        for o in [ob] + list(ob.children): o.hide_render = False
    for o in (stage, so, ground, co): bpy.data.objects.remove(o)
    with open(os.path.join(outdir, 'info.json'), 'w') as f: json.dump(info, f)


if opt.get('render'):
    t0 = time.time(); render(opt['render']); print('RENDERED %.1fs' % (time.time() - t0))


# ---------------------------------------------------------------------------------------------- shade in the hollows, kept in the vertices
def bake_ao():
    """Where a ferrule meets a handle, under a screw head, inside a throat: a little darker, as dirt and shadow make it. Cycles works it out
    for each vertex and the GLB carries it as the vertices' colour, which a viewer multiplies into the material."""
    sc = cycles(int(opt.get('aosamples', 96)))
    sc.cycles.use_denoising = False
    if not sc.world: sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = float(opt.get('aodist', 5.0))
    sc.render.bake.target = 'VERTEX_COLORS'; sc.cycles.bake_type = 'AO'
    every = [o for n, (ob, _) in built.items() for o in [ob] + list(ob.children)]
    for n, (ob, _) in built.items():
        fam = [ob] + list(ob.children)
        for o in every: o.hide_render = o not in fam
        recipe = dict(rust=0.2, grime=0.3, seed=sum(map(ord, n)) % 97); recipe.update(json.loads(ob.get('wear', '{}')))
        for o in fam:
            me = o.data
            ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = ca; me.color_attributes.render_color_index = me.color_attributes.find('Col')
            bpy.context.view_layer.update()
            for x in bpy.context.scene.objects:
                if x: x.select_set(False)
            o.select_set(True); bpy.context.view_layer.objects.active = o
            bpy.ops.object.bake(type='AO')
            k = float(opt.get('aostrength', 0.85))
            for d in ca.data:
                v = min(1.0, max(0.0, d.color[0])); v = 1 - k * (1 - v ** 1.2); d.color = (v, v, v, 1)
            wear(o, recipe)
    for o in every: o.hide_render = False


def wear(o, recipe):
    """Years of use, as colour in the points, multiplied into the shade already there: rust and tarnish creeping over steel from its corners,
    brass gone brown, wood darkened where hands and dirt have been. How much is the tool's own t.wear = dict(rust=, grime=), 0 to 1;
    where it falls is noise in space, the same every build, heavier in the hollows. Fine only where the mesh is: see Tool.dense()."""
    from mathutils import noise
    me = o.data; col = me.color_attributes['Col'].data
    names = [m.name for m in me.materials]; mat = [''] * len(me.vertices)
    for p in me.polygons:
        for vi in p.vertices: mat[vi] = mat[vi] or names[p.material_index]
    rust, grime, seed = recipe.get('rust', 0.2), recipe.get('grime', 0.3), recipe.get('seed', 0)
    off = Vector((seed * 3.1, seed * 1.7, -seed * 5.3))
    nz = lambda p, f: 0.5 + 0.5 * noise.noise(p / f + off)
    ss = lambda a, b, x: 0.0 if x <= a else 1.0 if x >= b else ((x - a) / (b - a)) ** 2 * (3 - 2 * (x - a) / (b - a))
    mix = lambda c, t: (1 + (c[0] - 1) * t, 1 + (c[1] - 1) * t, 1 + (c[2] - 1) * t)
    kind = {}
    for i, v in enumerate(me.vertices):
        n = mat[i]; ao = col[i].color[0]; p = v.co
        f = nz(p, 5.5) * 0.55 + nz(p, 1.2) * 0.45 + (1 - ao) * 0.9
        k = kind.get(n)
        if k is None:                                           # what the material is, from its entry in lib.MATS: tools add materials of their own
            d = lib.MATS.get(n, {}); cc = d.get('c', 0x808080); lum = ((cc >> 16 & 255) + (cc >> 8 & 255) + (cc & 255)) / 765; tx = d.get('col') or ''
            k = kind[n] = ('none' if d.get('alpha') else 'brass' if tx == 'brass_c' else 'plate' if n == 'chrome' else
                           'dark' if d.get('m', 0) >= 0.5 and (tx in ('dark_c', 'japan_c') or lum < 0.4) else 'steel' if d.get('m', 0) >= 0.5 else
                           'soft' if tx in ('beech_c', 'oak_c', 'rose_c', 'bamboo_c', 'end_c', 'cork_c', 'sand_c', 'rattan_c', 'cord_c', 'bristle_c') else 'paint')
        if k == 'none': c = (1, 1, 1)
        elif k == 'steel':
            c = mix((0.58, 0.38, 0.24), ss(0.52, 0.86, f) * rust * 0.95); t = ss(0.4, 0.8, nz(p, 9.0)) * rust * 0.3; c = (c[0] * (1 - t), c[1] * (1 - t), c[2] * (1 - t * 0.8))
        elif k == 'dark': c = mix((0.95, 0.66, 0.46), ss(0.56, 0.9, f) * rust * 0.7)
        elif k == 'plate': c = mix((0.8, 0.72, 0.6), ss(0.62, 0.92, f) * rust * 0.6)
        elif k == 'brass': c = mix((0.62, 0.5, 0.36), ss(0.45, 0.85, f) * max(rust, grime) * 0.85)
        elif k == 'soft': c = mix((0.6, 0.5, 0.42), ss(0.5, 0.9, f) * grime * 0.9)
        else: c = mix((0.74, 0.7, 0.66), ss(0.5, 0.9, f) * grime * 0.6)
        col[i].color = (ao * c[0], ao * c[1], ao * c[2], 1)


# ---------------------------------------------------------------------------------------------- the GLB (metres, Y up as modelled)
if opt.get('glb'):
    if opt.get('ao', '1') != '0':
        t0 = time.time(); bake_ao(); print('AO %.1fs' % (time.time() - t0))
    S = Matrix.Scale(0.01, 4)
    for n, (ob, _) in built.items():
        for o in [ob] + list(ob.children): o.data.transform(S)
    for o in bpy.data.objects: o.select_set(o.type == 'MESH')
    kw = dict(filepath=opt['glb'], export_format='GLB', use_selection=True, export_yup=False, export_apply=False, export_normals=True, export_texcoords=True,
              export_materials='EXPORT', export_image_format='AUTO', export_cameras=False, export_lights=False, export_animations=False, export_skins=False,
              export_morph=False, export_extras=True, export_tangents=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
              export_active_vertex_color_when_no_material=True)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
    bpy.ops.export_scene.gltf(**{k: v for k, v in kw.items() if k in props})
    with open(os.path.splitext(opt['glb'])[0] + '.json', 'w') as f: json.dump(info, f, indent=1)
    print('GLB %s %d KB' % (opt['glb'], os.path.getsize(opt['glb']) // 1024))
