"""BuildProof dioramas. blender -b --factory-startup --python-exit-code 1 -P assets-src/blender/render.py"""
import math
import random
import subprocess
import sys

from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
DRAFT = '--draft' in ARGS
TOKEN = dict(
    orange='ff642d', ink='202931', zinc='475362', edges='637382', white='f6f3eb',
    concrete='c1bfba', aggregate='82837f', warm='dbb37a', dark='925327',
    timber='eda658', cedar='bf763c', glass='537787', reflection='9abcc4',
    board='a0acb4', frost='dae3e4', silver='a9b5b8', coal='171d24', copper='c27037'
)
scene = bpy.context.scene
materials = {}
rng = random.Random(29)


def linear(color):
    def convert(i):
        v = int(TOKEN[color][i:i + 2], 16) / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return (*(convert(i) for i in (0, 2, 4)), 1.)


def finish(name):
    if name in materials:
        return materials[name]
    mat = bpy.data.materials.new(name)

    nodes = mat.node_tree.nodes
    link = mat.node_tree.links.new
    surface = nodes.get('Principled BSDF')
    base = surface.inputs['Base Color']
    base.default_value = linear(name)
    metal = name in ('ink', 'zinc', 'edges', 'silver', 'copper')
    lumber = name in ('timber', 'cedar', 'dark', 'warm')
    mineral = name in ('concrete', 'aggregate')
    glass = name in ('glass', 'reflection')
    surface.inputs['Metallic'].default_value = .31 if metal else .46 if glass else 0
    surface.inputs['Roughness'].default_value = .14 if glass else .42 if metal else .58
    if glass:
        # Continuous sky reflection over adjacent windows, in world space.
        geometry = nodes.new('ShaderNodeNewGeometry')
        dot = nodes.new('ShaderNodeVectorMath')
        dot.operation = 'DOT_PRODUCT'
        dot.inputs[1].default_value = (.085, .085, .14)
        link(geometry.outputs['Position'], dot.inputs[0])
        ramp = nodes.new('ShaderNodeValToRGB')
        low, high = ramp.color_ramp.elements
        low.color, high.color = linear('ink'), linear('glass')
        for level, token in ((.22, 'glass'), (.33, 'reflection'), (.34, 'glass'), (.51, 'ink'),
                             (.68, 'glass'), (.81, 'reflection'), (.82, 'glass')):
            ramp.color_ramp.elements.new(level).color = linear(token)
        link(dot.outputs['Value'], ramp.inputs[0])
        link(ramp.outputs[0], base)
    if mineral or lumber or metal:
        tex = nodes.new('ShaderNodeTexCoord')
        stretch = nodes.new('ShaderNodeVectorMath')
        stretch.operation = 'MULTIPLY'
        stretch.inputs[1].default_value = (4, 5, .24) if lumber else (1, 1, 1)
        link(tex.outputs['Object'], stretch.inputs[0])
        noise = nodes.new('ShaderNodeTexVoronoi' if mineral else 'ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 18 if mineral else 5 if lumber else 45
        link(stretch.outputs[0], noise.inputs['Vector'])
        ramp = nodes.new('ShaderNodeValToRGB')
        low, high = ramp.color_ramp.elements
        low.position = .18
        high.position = .75
        factor = .48 if lumber else .69 if mineral else .87
        low.color = tuple(x * factor for x in linear(name)[:3]) + (1.,)
        high.color = linear(name)
        link(noise.outputs[0], ramp.inputs[0])
        link(ramp.outputs[0], base)
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .23 if mineral else .09
        bump.inputs['Distance'].default_value = .012 if mineral else .003
        link(noise.outputs[0], bump.inputs['Height'])
        link(bump.outputs[0], surface.inputs['Normal'])
    materials[name] = mat
    return mat


def part(bm, name, center, bevel=0, segments=2):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.location = center
    mesh.materials.append(finish(name))
    if bevel:
        mod = obj.modifiers.new('Round edges', 'BEVEL')
        mod.width = bevel
        mod.segments = segments
        mod.harden_normals = True
        obj.modifiers.new('Face normals', 'WEIGHTED_NORMAL')
    return obj


def box(color, center, size, bevel=.009, angle=0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts[:])
    obj = part(bm, color, center, min(bevel, min(size) * .45), 4 if bevel > .025 else 2)
    obj.rotation_euler.x = angle
    return obj


def rod(color, a, b, r, r_top=None, bevel=.005):
    axis = Vector(b) - Vector(a)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=40,
                          radius1=r, radius2=r if r_top is None else r_top, depth=axis.length)
    obj = part(bm, color, Vector(a) + axis / 2, bevel)
    obj.rotation_euler = axis.to_track_quat('Z', 'Y').to_euler()
    return obj


def beam(color, a, b, w, d):
    axis = Vector(b) - Vector(a)
    obj = box(color, Vector(a) + axis / 2, (w, d, axis.length), .012)
    obj.rotation_euler = axis.to_track_quat('Z', 'Y').to_euler()
    return obj


def clay_outline(color, points, x, thickness):
    # A polygon on the YZ plane, e.g. a gable window.
    bm = bmesh.new()
    face = bm.faces.new([bm.verts.new((0, y, z)) for y, z in points])
    result = bmesh.ops.extrude_face_region(bm, geom=[face])
    bmesh.ops.translate(bm, vec=(thickness, 0, 0),
                        verts=[v for v in result['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return part(bm, color, (x, 0, 0), .008)


def roof_panels(x0, x1, width, eave, rise, count, heavy=False):
    slope = math.atan2(rise, width)
    length = math.hypot(width, rise)
    t = .16 if heavy else .09
    for side in (-1, 1):
        angle = -side * slope
        box('zinc', ((x0 + x1) / 2, side * width / 2, eave + rise / 2),
            (x1 - x0, length, t), .025, angle)
        for i in range(count + 1):
            box('ink', (x0 + .028 + i * (x1 - x0 - .056) / count, side * width / 2,
                        eave + rise / 2 + t * .85), (.058 if heavy else .032, length, t * .82), .01, angle)
        box('ink', ((x0 + x1) / 2, side * width, eave - .06), (x1 - x0, .13, .2), .02)
        for x in (x0, x1):
            box('ink', (x, side * width / 2, eave + rise / 2 - .036), (.1, length + .1, t + .13), .02, angle)
    box('ink', ((x0 + x1) / 2, 0, eave + rise + t * .65), (x1 - x0 + .09, .19, t + .02), .025)


def pylon(x, y, z):
    box('ink', (x, y, z + .03), (.38, .38, .06), .028)
    for lower, upper, color in ((0, .18, 'orange'), (.18, .27, 'white'), (.27, .45, 'orange')):
        rod(color, (x, y, z + .06 + lower), (x, y, z + .06 + upper),
            .155 - .25 * lower, .155 - .25 * upper)


def house():
    # Precast section, terrace boards and shallow steps.
    box('aggregate', (0, -.35, -.43), (12.2, 8.5, .27), .066)
    box('concrete', (0, -.35, -.2), (12.3, 8.6, .24), .055)
    box('ink', (0, 0, -.06), (10.13, 5.96, .07))
    box('concrete', (0, 0, .009), (10.04, 5.95, .09))
    for k in range(10):
        box('warm', (3.4, -3.1 - k * .142, -.005), (4.72, .134, .12))
    for k in range(7):
        box('warm', (5.12 + k * .142, 0, -.005), (.134, 5.99, .12))
    # Timber frame, with open bays on the left.
    for side in (-1, 1):
        y = side * 2.81
        for z in (.14, 2.99):
            box('cedar', (-3.13, y, z), (3.86, .2, .17))
        for i in range(6):
            x = -4.92 + i * .74
            box('timber', (x, y, 1.565), (.14, .21, 2.72))
            if i < 5:
                box('warm', (x + .37, y, 1.32), (.61, .18, .105))
        for x in (-4.92, -4.18, -3.44, -2.7, -1.96, -1.22):
            beam('timber', (x, side * 3.04, 2.98), (x, 0, 5.15), .145, .23)
        for y in (.78, 1.49, 2.21):
            box('timber', (-4.92, side * y, 1.56), (.17, .14, 3.04))
        box('warm', (-3.08, side * 1.55, 4.12), (3.88, .14, .065), angle=-side * .62)
    for x in (-4.92, -3.44, -1.96):
        box('cedar', (x, 0, 2.96), (.16, 5.48, .19))
        box('timber', (x, 0, 4.07), (.14, .14, 1.97))
    box('timber', (-4.92, 0, 1.54), (.16, .15, 2.94))
    box('warm', (-3.13, 0, 5.07), (3.95, .18, .25))
    # Vertical cedar rainscreen with flush panes.
    box('ink', (1.89, 0, 1.54), (6.14, 5.69, 2.99))
    for i in range(46):
        x = -1.22 + i * .136
        if not (-.75 < x < .55 or 1.26 < x < 3.95):
            box(rng.choice(('cedar', 'warm', 'timber')), (x, -2.894, 1.53), (.124, .106, 2.92))
    for x, w, panes in ((-.09, 1.235, 1), (2.59, 2.655, 3)):
        for i in range(panes):
            xx = x - w / 2 + w * (i + .5) / panes
            box('glass' if i != 1 else 'reflection', (xx, -2.851, 1.44), (w / panes - .075, .027, 2.6))
        for i in range(panes + 1):
            box('ink', (x - w / 2 + w * i / panes, -2.878, 1.44), (.076, .13, 2.77))
        for z in (.1, 2.78):
            box('ink', (x, -2.879, z), (w, .14, .1))
        if panes == 1:
            rod('silver', (.35, -2.978, 1), (.35, -2.978, 1.73), .023)
    # Panoramic gable glazing and a deep reveal.
    clay_outline('ink', [(-2.87, 2.92), (2.87, 2.92), (0, 5.08)], -1.23, 6.18)
    for j in range(6):
        a, b = -.9 * 3 + j * .9, -.9 * 2 + j * .9
        clay_outline('reflection' if j in (1, 4) else 'glass',
                     [(a, .12), (b, .12), (b, 4.87 - abs(b) * .72), (a, 4.87 - abs(a) * .72)], 4.97, .035)
    for j in range(7):
        y = (j - 3) * .9
        h = 4.95 - abs(y) * .72
        box('ink', (5.045, y, h / 2), (.14, .083, h))
    for z in (.12, 2.83):
        box('ink', (5.053, 0, z), (.16, 5.55, .096))
    for side in (-1, 1):
        box('cedar', (5.03, side * 2.81, 1.54), (.23, .19, 3.0))
        beam('cedar', (5.04, 0, 4.98), (5.04, side * 2.84, 2.95), .24, .18)
    roof_panels(-1.26, 5.29, 3.1, 3.02, 2.21, 14)
    # Flue, flashing and downpipe.
    box('ink', (3.8, .53, 5.33), (.5, .5, 1.49), .025)
    box('edges', (3.8, .53, 6.1), (.62, .62, .1), .018)
    rod('ink', (4.82, -3.036, .06), (4.82, -3.036, 3.0), .068)
    for z in (.48, 2.51):
        rod('edges', (4.82, -3.036, z), (4.82, -3.036, z + .052), .079)
    # Ladder, strapped timber, cones.
    for x in (-1.9, -1.33):
        beam('orange', (x, -4.13, -.066), (x, -2.87, 3.54), .066, .118)
        box('ink', (x, -4.11, -.002), (.1, .14, .126))
    for i in range(12):
        t = .07 + i * .08
        y, z = -4.13 + 1.26 * t, -.066 + 3.61 * t
        box('silver', (-1.615, y, z), (.56, .075, .05))
    for x in (-4.93, -3.05):
        box('cedar', (x, -3.85, -.014), (.14, .73, .13))
        box('orange', (x, -3.85, .257), (.088, .764, .405))
    for i in range(4):
        for j in range(4):
            box('warm' if (i + j) % 3 else 'timber',
                (-4 + rng.uniform(-.05, .05), -4.115 + j * .177, .105 + i * .098), (3, .17, .09))
    pylon(.7, -4.13, -.08)
    pylon(-5.65, -3.06, -.08)


def studio(hero):
    bpy.context.view_layer.update()
    view = Vector((9, -15, 8.3)).normalized()
    rot = (-view).to_track_quat('-Z', 'Y')
    bounds = [rot.inverted() @ (o.matrix_world @ Vector(v)) for o in scene.objects for v in o.bound_box]
    lo, hi = [Vector([fn(v[i] for v in bounds) for i in range(3)]) for fn in (min, max)]
    center = rot @ ((hi + lo) / 2)
    w, h = (hi - lo)[:2]
    ratio = 1.5 if hero else 1
    size = max(w, h * ratio) * (1.072 if hero else 1.12)
    cam = bpy.data.cameras.new('Studio ortho')
    cam.type, cam.ortho_scale = 'ORTHO', size
    scene.camera = camera = bpy.data.objects.new('Camera', cam)
    scene.collection.objects.link(camera)
    camera.location = center + view * size * 2
    camera.rotation_euler = rot.to_euler()
    floor = box('white', (0, 0, (-.565 if hero else .0) - .012), (4 * size, 4 * size, .02), 0)
    floor.is_shadow_catcher = True
    for name, pos, energy, radius in [
        ('Key', (-.52, -.65, .95), 15, .41),
        ('Fill', (.76, -.21, .52), 5, .65),
        ('Rim', (.18, .63, .73), 13, .43)
    ]:
        light = bpy.data.lights.new(name, 'AREA')
        light.energy = energy * size ** 2
        light.shape = 'DISK'
        light.size = radius * size
        lamp = bpy.data.objects.new(name, light)
        scene.collection.objects.link(lamp)
        lamp.location = center + Vector(pos) * size
        lamp.rotation_euler = (-Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    scene.world = bpy.data.worlds.new('Studio')
    scene.world.color = (.42, .46, .52)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 4 if DRAFT else 12
    scene.cycles.max_bounces = 3
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.resolution_percentage = 100
    scene.render.resolution_x = (750 if DRAFT else 1440) if hero else 360
    scene.render.resolution_y = round(scene.render.resolution_x / ratio)
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'


def render(key, build):
    for obj in list(scene.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    build()
    studio(key == 'house')
    folder = ROOT / 'node_modules/.cache/astra'
    folder.mkdir(parents=True, exist_ok=True)
    scene.render.filepath = str(folder / (key + '.png'))
    bpy.ops.render.render(write_still=True)
    if not DRAFT:
        subprocess.run(['node', 'assets-src/blender/webp.mjs', key], cwd=ROOT, check=True)



def foundation():
    box('aggregate', (0, 0, .13), (2.9, 2.45, .26), .082)
    box('orange', (0, 0, .32), (2.82, 2.37, .13), .04)
    for y in (-.94, .94):
        box('concrete', (0, y, .63), (2.66, .35, .59), .04)
        for x in (-1.09, -.88, .88, 1.09):
            rod('ink', (x, y, .89), (x, y, 1.49), .044)
        for x in (-.985, .985):
            box('orange', (x, y, 1.23), (.34, .135, .12), .04)
    for x in (-1.16, 0, 1.16):
        box('concrete', (x, 0, .63), (.35, 1.56, .59), .04)


def frame():
    box('aggregate', (0, 0, .09), (2.64, 2.28, .18), .055)
    for y in (-.92, .92):
        for z in (.26, 1.52):
            box('cedar', (0, y, z), (2.4, .21, .19), .028)
        for x in (-1.08, 0, 1.08):
            box('timber', (x, y, .9), (.19, .21, 1.11), .023)
            beam('timber', (x, y * 1.14, 1.52), (x, 0, 2.39), .193, .195)
    box('orange', (0, 0, 2.33), (2.53, .2, .22), .04)
    for x in (-1.08, 1.08):
        box('cedar', (x, 0, 1.52), (.2, 1.65, .195), .023)


def roof():
    box('white', (0, 0, .33), (2.14, 1.84, .66), .055)
    clay_outline('white', [(-.93, .61), (.93, .61), (0, 1.45)], -1.05, 2.1)
    roof_panels(-1.28, 1.28, 1.21, .62, 1.02, 6, True)
    box('orange', (.52, .23, 1.6), (.46, .42, 1.05), .055)
    box('ink', (.52, .23, 2.13), (.59, .54, .155), .043)


def windows():
    for x in (-1.02, 1.02, 0):
        box('white', (x, 0, 1.24), (.205, .33, 2.25), .055)
    for z in (.22, 2.32):
        box('white', (0, 0, z), (2.25, .33, .221), .045)
    for x in (-.512, .512):
        box('zinc', (x, 0, 1.26), (.89, .22, 1.95), .035)
        box('reflection', (x, -.082, 1.26), (.72, .12, 1.76), .035)
    box('orange', (.204, -.215, 1.22), (.13, .14, .44), .048)
    box('ink', (0, -.076, .083), (2.59, .78, .166), .06)


def electric():
    box('ink', (0, 0, 1.1), (2, .82, 2.2), .16)
    box('white', (0, -.32, 1.1), (1.84, .45, 2.02), .14)
    bolt = clay_outline('orange', [(.04, 1.94), (.56, 1.94), (.12, 1.26), (.59, 1.26),
                                   (-.44, .23), (-.12, .95), (-.59, .95)], -.099, .2)
    bolt.rotation_euler.z = -math.pi / 2
    bolt.location.y = -.63
    for x in (-.44, .44):
        rod('silver', (x, 0, 2.11), (x, 0, 2.45), .175, bevel=.036)


def plumbing():
    rod('silver', (-1.4, 0, .45), (1.4, 0, .45), .319, bevel=.045)
    for x in (-1.15, 1.15):
        rod('ink', (x - .15, 0, .45), (x + .15, 0, .45), .45, bevel=.042)
    rod('zinc', (1.4, 0, .45), (1.41, 0, .45), .226)
    box('zinc', (0, 0, .57), (.84, .85, .91), .19)
    rod('silver', (0, 0, .85), (0, 0, 1.49), .21)
    for i in range(3):
        a = i * math.pi / 3
        x, y = math.cos(a), math.sin(a)
        rod('orange', (-x, -y, 1.49), (x, y, 1.49), .075)
    curve = bpy.data.curves.new('Wheel', 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = .144
    spline = curve.splines.new('POLY')
    spline.points.add(63)
    spline.use_cyclic_u = True
    for i, point in enumerate(spline.points):
        a = 2 * math.pi * i / 64
        point.co = math.cos(a), math.sin(a), 1.49, 1
    curve.materials.append(finish('orange'))
    scene.collection.objects.link(bpy.data.objects.new('Wheel', curve))
    rod('ink', (0, 0, 1.415), (0, 0, 1.604), .19, bevel=.045)


def painting():
    rod('orange', (-1.08, 0, 2.2), (.95, 0, 2.2), .407, bevel=.09)
    rod('white', (.95, 0, 2.2), (1.04, 0, 2.2), .29, bevel=.04)
    path = [(.99, 0, 2.2), (1.32, 0, 2.2), (1.32, 0, 1.49), (0, 0, 1.23), (0, 0, .7)]
    for a, b in zip(path, path[1:]):
        rod('silver', a, b, .077)
    rod('ink', (0, 0, 0), (0, 0, .95), .23, .169, .069)
    rod('orange', (0, 0, .91), (0, 0, 1.062), .242, bevel=.045)


if __name__ == '__main__':
    catalog = dict(house=house, foundation=foundation, frame=frame, roof=roof,
                   windows=windows, electric=electric, plumbing=plumbing, finish=painting)
    requested = [arg for arg in ARGS if arg != '--draft']
    for name in requested or catalog:
        render(name, catalog[name])
