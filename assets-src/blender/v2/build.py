"""Run from the repository root with Blender 5.3 in background mode."""
import argparse
import json
import subprocess
import sys
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
CACHE = ROOT / 'node_modules/.cache/astra-v2'
sys.path.insert(0, str(HERE))
from block import FINISH, atlas, modules, tint

parser = argparse.ArgumentParser()
parser.add_argument('--floors', type=int, choices=range(4, 10), default=6)
parser.add_argument('--sections', type=int, choices=range(1, 4), default=2)
parser.add_argument('--draft', action='store_true')
parser.add_argument('--only', nargs='+')
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
CACHE.mkdir(parents=True, exist_ok=True)
(ROOT / 'public/astra-v2').mkdir(exist_ok=True)
scene = bpy.context.scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()
image = atlas(CACHE / 'raw.png')
meshes = modules()


def pack(name):
    subprocess.run(['node', str(HERE / 'pack.mjs'), name], cwd=ROOT, check=True)


def world(v):
    return [round(x, 5) for x in (v.x, v.z, -v.y)]


def export(mesh):
    positions, normals, colors, uv, indices = [], [], [], [], []
    mesh.calc_loop_triangles()
    for loop in mesh.loops:
        positions.extend(world(mesh.vertices[loop.vertex_index].co))
        normals.extend(world(loop.normal))
        u, v = mesh.uv_layers.active.data[loop.index].uv
        uv.extend([round(t * 4096) / 4096 for t in (u, 1 - v)])
    for face in mesh.polygons:
        rgb = tint(mesh.materials[face.material_index].name)
        colors.extend(([round(c * 255) for c in rgb] + [255]) * face.loop_total)
    for tri in mesh.loop_triangles:
        indices.extend(tri.loops)
    return dict(positions=positions, normals=normals, uv=uv, colors=colors, indices=indices)


if not args.only or 'glb' in args.only:
    with open(CACHE / 'geometry.json', 'w', encoding='utf8') as out:
        json.dump({key: export(mesh) for key, mesh in meshes.items()}, out, separators=(',', ':'))
    pack('glb')


def shade(name):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    nodes = mat.node_tree.nodes
    link = mat.node_tree.links.new
    surface = nodes.get('Principled BSDF')
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = image
    mix = nodes.new('ShaderNodeMixRGB')
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1
    mix.inputs[1].default_value = (*tint(name), 1)
    link(tex.outputs['Color'], mix.inputs[2])
    link(mix.outputs[0], surface.inputs['Base Color'])
    tile, _, roughness, metallic = FINISH[name]
    surface.inputs['Metallic'].default_value = metallic
    surface.inputs['Roughness'].default_value = roughness
    if tile < 3:
        bump = nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .22
        bump.inputs['Distance'].default_value = .014
        link(tex.outputs[0], bump.inputs['Height'])
        link(bump.outputs[0], surface.inputs['Normal'])
    if name == 'ghost':
        surface.inputs['Alpha'].default_value = .49
    return mat


materials = {key: shade(key) for key in FINISH}
pending = {}
for kind in ('windows', 'balconies'):
    for i in (1, 2, 3):
        key = f'{kind}_{i}'
        clone = pending[key] = meshes[key].copy()
        for j, mat in enumerate(clone.materials):
            tile = FINISH[mat.name][0]
            clone.materials[j] = materials['approved']
            for face in clone.polygons:
                if face.material_index == j:
                    for k in face.loop_indices:
                        coords = clone.uv_layers.active.data[k].uv
                        coords.x += (1 - tile % 4) / 4
                        coords.y += (1 - tile // 4) / 2


def add(mesh, offset, bevel=True):
    obj = bpy.data.objects.new(mesh.name, mesh)
    obj.location = offset
    scene.collection.objects.link(obj)
    if bevel:
        mod = obj.modifiers.new('Soft edges', 'BEVEL')
        mod.width = .018
        mod.segments = 2
        mod.harden_normals = True
        obj.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL')
    return obj


STAGES = ['structure', 'facade', 'windows', 'balconies', 'services', 'roof']
FULL = [100] * 5 + [0]
ZERO = [0] * 6
WAIT = [100, 100, 75, 50, 40, 0]
BALCONY = [100, 100, 100, 75, 60, 0]
WORK = [100, 70, 50, 20, 20, 0]
PROGRESS = [
    [FULL, FULL], [FULL, FULL], [FULL, BALCONY],
    [WAIT, WORK], [[100, 50, 25, 0, 0, 0], [100, 20, 0, 0, 0, 0]],
    [[70, 0, 0, 0, 0, 0], ZERO]
]


def level(offset, progress, first=False, review=None):
    if first:
        add(meshes['base_1'], offset)
    if progress[0] == 0:
        add(meshes['ghost_1'], offset)
        return
    if progress[0] < 100:
        add(meshes['form_1'], offset)
    for kind, pct in zip(STAGES, progress):
        for i in range(1, 5):
            key = f'{kind}_{i}'
            if pct and i <= max(1, int(pct / 25 + .5)):
                add(pending[key] if review == kind else meshes[key], offset)
            elif kind == 'structure':
                obj = add(meshes[key], offset)
                for slot in obj.material_slots:
                    slot.link = 'OBJECT'
                    slot.material = materials['ghost']


def studio(hero, size):
    center = Vector((0, -.5, args.floors * 1.6 - .1 if hero else 1.5))
    view = Vector((32, -54, 28)).normalized()
    cam = bpy.data.cameras.new('Studio')
    cam.type, cam.ortho_scale = 'ORTHO', size
    cam.clip_end = 200
    camera = scene.camera = bpy.data.objects.new('Camera', cam)
    camera.location = center + view * size * 2
    camera.rotation_euler = (-view).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(camera)
    if hero:
        bpy.ops.mesh.primitive_plane_add(size=size * 5, location=(0, 0, -.662))
        bpy.context.object.is_shadow_catcher = True
    for name, pos, energy, radius in [
        ('Key', (-.52, -.65, .95), 18, .45),
        ('Fill', (.76, -.21, .52), 5, .65),
        ('Rim', (.18, .63, .73), 14, .43)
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
    scene.world.color = (.5, .54, .62)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 3 if args.draft else (16 if hero else 10)
    scene.cycles.adaptive_min_samples = 4
    scene.cycles.adaptive_threshold = .08
    scene.cycles.max_bounces = 3
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.resolution_percentage = 100
    scene.render.use_border = not hero
    if not hero:
        scene.render.border_min_x = .22
        scene.render.border_max_x = .78
        scene.render.border_min_y = .29
        scene.render.border_max_y = .71
    scene.render.resolution_x = scene.render.resolution_y = 640 if args.draft else (1536 if hero else 768)
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'


def render(key, stage):
    for obj in list(scene.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    if key == 'hero':
        for s in range(args.sections):
            x = 12 * (s - (args.sections - 1) / 2)
            for floor in range(args.floors):
                index = int(5 * floor / (args.floors - 1) + .5)
                review = None
                if (args.floors, args.sections) == (6, 2):
                    review = {(0, 3): 'windows', (1, 2): 'balconies'}.get((s, floor))
                level((x, 0, floor * 3.2), PROGRESS[index][s % 2], floor == 0, review)
        studio(True, max(31, 31 + (args.sections - 2) * 10.4,
                         31 + (args.floors - 6) * 3.2 + (args.sections - 2) * 2.5))
    else:
        review = {'floor': 'windows', 'floor-balcony': 'balconies'}.get(key)
        level((0, 0, 0), stage, review=review)
        studio(False, 31)
    scene.render.filepath = str(CACHE / (key + '.png'))
    bpy.ops.render.render(write_still=True)
    if not args.draft:
        pack(key)


for name, data in [('hero', None), ('floor', WAIT), ('floor-balcony', BALCONY),
                   ('floor-full', FULL), ('floor-work', WORK), ('floor-zero', ZERO)]:
    if not args.only or name in args.only:
        render(name, data)
