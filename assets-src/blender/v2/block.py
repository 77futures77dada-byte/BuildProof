"""Blender geometry, in metres. Shared by the GLB and the Cycles render."""
from collections import defaultdict
from math import cos, sin, tau

import bpy
import numpy as np
from mathutils import Vector

# Texture atlas cells, sRGB tint, roughness, metallic.
FINISH = {
    'slab': (0, 'd4cfc5', .76, 0), 'concrete': (0, 'b1b1aa', .81, 0),
    'plaster': (0, 'fff7e8', .75, 0), 'shadow': (0, '696966', .81, 0),
    'brick': (1, 'cd7448', .75, 0), 'darkbrick': (1, 'aa5839', .75, 0),
    'pine': (2, 'efb564', .53, 0), 'cedar': (2, 'c78347', .6, 0),
    'graphite': (3, '343f48', .39, .25), 'zinc': (3, '697a82', .41, .32),
    'aluminium': (3, 'b5c5c8', .29, .41), 'orange': (3, 'ff5c13', .38, .08),
    'glass': (4, '83b3c2', .12, .48), 'sky': (4, 'afd3dd', .14, .44),
    'approved': (5, 'ffb435', .29, .12), 'ghost': (3, '91afc3', .7, 0),
}


def atlas(path):
    """Eight 128-pixel cells. A single greyscale map keeps tints editable."""
    rng = np.random.default_rng(625)
    y, x = np.indices((128, 128))
    noise = rng.normal(0, .026, x.shape)
    cement = .935 + noise + rng.normal(0, .019, (32, 32))[y // 4, x // 4]
    joint = (x + (y // 8 % 2) * 12) % 24
    brick = rng.uniform(.86, .99, (16, 6))[y // 8, (x + (y // 8 % 2) * 12) // 24] + noise
    brick[(joint == 0) | (y % 8 == 0)] *= .6
    grain = np.sin(.8 * x + np.sin(y * .1) + 1.6 * np.sin(.04 * y + x / 11))
    wood = .85 + grain * .06 + noise + rng.normal(0, .057, (8, 128))[y // 16, x]
    metal = .95 + noise * .28 + rng.normal(0, .011, 128)[x]
    sky = .69 + .23 * y / 128 + .09 * ((y + .52 * x) > 85) - .21 * ((y + .52 * x) > 115)
    hatch = np.where((x - y) % 23 < 10, .45, 1.)
    sheet = np.block([[cement, brick, wood, metal], [sky, hatch, metal, cement]])
    rgba = np.ones((*sheet.shape, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(sheet, 0, 1)[:, :, None] ** 2.2
    image = bpy.data.images.new('Material tiles', width=512, height=256, alpha=False, float_buffer=True)
    image.pixels.foreach_set(rgba.ravel())
    image.filepath_raw = str(path)
    image.file_format = 'PNG'
    image.save()
    return bpy.data.images.load(str(path))


def tint(name):
    value = FINISH[name][1]
    return [((int(value[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (0, 2, 4)]


class Module:
    def __init__(self):
        self.vertices, self.faces, self.styles = [], [], []

    def surface(self, points, faces, name):
        start = len(self.vertices)
        self.vertices.extend(points)
        for face in faces:
            self.faces.append(tuple(i + start for i in face))
            self.styles.append(name)

    def box(self, name, center, size):
        x, y, z = center
        a, b, c = (length * .5 for length in size)
        points = [(x + i, y + j, z + k) for k in (-c, c)
                  for i, j in [(-a, -b), (a, -b), (a, b), (-a, b)]]
        self.surface(points, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4),
                              (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], name)

    def rod(self, name, a, b, r, sides=8):
        rot = (Vector(b) - Vector(a)).to_track_quat('Z', 'Y')
        points = [Vector(v) + rot @ Vector((r * cos(tau * i / sides), r * sin(tau * i / sides), 0))
                  for v in (a, b) for i in range(sides)]
        faces = [tuple(reversed(range(sides))), tuple(range(sides, sides * 2))]
        for i in range(sides):
            j = (i + 1) % sides
            faces.append((i, j, j + sides, i + sides))
        self.surface(points, faces, name)

    def mesh(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        for style in dict.fromkeys(self.styles):
            mesh.materials.append(bpy.data.materials.new(style) if not bpy.data.materials.get(style)
                                  else bpy.data.materials[style])
        uv = mesh.uv_layers.new(name='Atlas')
        for face, style in zip(mesh.polygons, self.styles):
            face.material_index = mesh.materials.find(style)
            tile = FINISH[style][0]
            axis = max(range(3), key=lambda k: abs(face.normal[k]))
            for k, basis in enumerate([(1, 2), (0, 2), (0, 1)][axis]):
                edges = [mesh.vertices[v].co[basis] for v in face.vertices]
                length = max(edges) - min(edges)
                tile_size = 1.6 if style in ('brick', 'darkbrick') else 2.8
                for loop, value in zip(face.loop_indices, edges):
                    q = (value - min(edges)) / max(length, tile_size if tile != 4 else .001)
                    uv.data[loop].uv[k] = ((tile % 4, tile // 4)[k] + .02 + .96 * q) / (4, 2)[k]
        return mesh


def modules():
    parts = defaultdict(Module)
    for i, x in enumerate((-4.5, -1.5, 1.5, 4.5), 1):
        m = parts[f'structure_{i}']
        # Cast slabs, cut around the central two-flight staircase.
        if i in (2, 3):
            s = -1 if i == 2 else 1
            m.box('slab', (x, -2.22, .12), (2.999, 6.56, .24))
            m.box('slab', (s * 2.13, 3.28, .12), (1.739, 4.44, .24))
        else:
            m.box('slab', (x, 0, .12), (2.999, 11., .24))
        for y in (-5.06, 0, 5.06):
            m.box('concrete', (x - 1.17, y, 1.711), (.36, .44, 2.942))
            if i == 4:
                m.box('concrete', (5.67, y, 1.711), (.36, .44, 2.942))
        for y in (-5.08, 5.08):
            m.box('slab', (x, y, 3.02), (2.999, .38, .36))
        if i in (1, 4):
            m.box('slab', (x / abs(x) * 5.68, 0, 3.02), (.36, 9.76, .36))
        if i == 2:
            for s in (-1, 1):
                m.box('concrete', (1.32 * s, 2.96, 1.72), (.16, 3.96, 2.96))
                for j in range(10):
                    m.box('slab', (s * .62, 2.47 - s * (j - 4.5) * .28,
                                    .28 + (j + (10 if s > 0 else 0)) * .16), (1.2, .28, .24))
            m.box('slab', (0, 4.4, 1.72), (2.48, 1.08, .24))
        if i == 3:
            m.box('concrete', (0, -.52, 1.72), (2.58, 2.36, 2.96))
            m.box('slab', (0, -.52, 3.201), (2.61, 2.39, .037))
            m.box('graphite', (0, -1.73, 1.43), (1.53, .1, 2.38))
            for s in (-1, 1):
                m.box('zinc', (.335 * s, -1.79, 1.4), (.654, .055, 2.28))

        for s in (-1, 1):
            # Two projecting bays, with continuous brick piers and recessed glazing.
            f = parts[f'facade_{i}']
            balcony = i in (1, 4) and s == -1
            w = 2.1 if balcony else 1.67
            low = .26 if balcony else .62
            for sign in (-1, 1):
                width = (3 - w) / 2
                f.box('brick' if not balcony else 'plaster',
                      (x + sign * (w + width) / 2, s * 5.43, 1.72), (width - .006, .33, 2.96))
            for z, h in (((.24 + low) / 2, low - .24), (3.00, .40)):
                f.box('cedar' if balcony else 'darkbrick', (x, s * 5.43, z), (w, .33, h))
            f.box('plaster', (x, s * 5.59, .12), (2.996, .19, .237))
            win = parts[f'windows_{i}']
            for side in (-1, 1):
                win.box('graphite', (x + side * (w / 2 - .043), s * 5.44, 1.4 + low / 2),
                        (.086, .17, 2.8 - low))
            for z in (low + .043, 2.757):
                win.box('graphite', (x, s * 5.44, z), (w - .17, .17, .086))
            win.box('graphite', (x + .19, s * 5.44, 1.4 + low / 2), (.075, .17, 2.8 - low - .17))
            win.box('sky' if i == 2 else 'glass', (x, s * 5.386, 1.4 + low / 2),
                    (w - .16, .055, 2.8 - low - .16))
            win.box('zinc', (x, s * 5.6, low + .018), (w + .045, .18, .058))

        if i in (1, 4):
            sign = 1 if i == 4 else -1
            for y in (-3.82, -1.27, 1.27, 3.82):
                for offset in (-.975, .975):
                    f.box('brick', (sign * 5.915, y + offset, 1.72), (.16, .59, 2.96))
                for z, h in ((.54, .60), (3.0, .4)):
                    f.box('darkbrick', (sign * 5.915, y, z), (.16, 1.36, h))
                win.box('graphite', (sign * 5.75, y, 1.82), (.19, 1.36, 1.96))
                win.box('glass' if y < 1.25 else 'sky', (sign * 5.855, y, 1.82), (.045, 1.19, 1.81))
                win.box('graphite', (sign * 5.90, y - .20, 1.82), (.07, .065, 1.91))

        # Staged installation of two front balconies, first slabs then railings.
        if i in (1, 4):
            index = 1 if i == 1 else 3
            deck = parts[f'balconies_{index}']
            deck.box('plaster', (x, -6.31, .135), (3.21, 1.57, .258))
            deck.box('cedar', (x, -6.31, .288), (3.05, 1.49, .056))
            rail = parts[f'balconies_{index + 1}']
            for z in (.38, 1.404):
                rail.box('graphite', (x, -7, z), (3.02, .07, .066))
            for j in range(17):
                rail.box('graphite', (x - 1.47 + j * 2.94 / 16, -7, .85), (.034, .054, 1.1))
            for side in (-1, 1):
                rail.box('graphite', (x + 1.47 * side, -6.29, 1.404), (.07, 1.38, .066))
                for j in range(1, 8):
                    rail.box('graphite', (x + 1.47 * side, -7 + j * .18, .85), (.034, .054, 1.1))
            for j in range(8):
                rail.box('pine' if j % 3 else 'cedar', (x + (1.48 if i == 1 else -1.48),
                         -5.69 - j * .145, 1.73), (.081, .092, 2.917))

        service = parts[f'services_{i}']
        for k, style in enumerate(('zinc', 'orange', 'aluminium')):
            y = -2.8 - k * .22
            service.rod(style, (x - 1.5, y, 2.65), (x + 1.5, y, 2.65), .072)
            if i == 1:
                service.rod(style, (-5.42, y, .24), (-5.42, y, 3.2), .072)
        service.box('aluminium', (x, 1.28, 2.52), (2.99, .56, .36))
        service.box('zinc', (x, 1.28, 2.52), (.068, .608, .41))
        service.box('zinc', (x, -3.015, 2.54), (.06, .73, .055))
        if i == 1:
            for k, style in enumerate(('zinc', 'orange')):
                y = -1.42 + k * .29
                service.rod(style, (5.21, y, .24), (5.21, y, 3.2), .096)
                service.rod('graphite', (5.21, y, 1.6), (5.21, y, 1.73), .111)

        roof = parts[f'roof_{i}']
        roof.box('slab', (x, 0, 3.33), (2.999, 11.1, .26))
        roof.box('zinc', (x, 0, 3.49), (2.998, 11.08, .06))
        for k in range(5):
            roof.box('graphite', (x - 1.2 + k * .6, 0, 3.54), (.037, 11, .049))
        for s in (-1, 1):
            roof.box('graphite', (x, s * 5.48, 3.53), (2.999, .21, .45))
        if i in (1, 4):
            roof.box('graphite', ((5.9 if i == 4 else -5.9), 0, 3.53), (.2, 10.74, .45))
        if i == 2:
            roof.box('concrete', (0, -.52, 3.98), (2.62, 2.48, .92))
            roof.box('graphite', (0, -.52, 4.48), (2.84, 2.66, .08))

    base = parts['base_1']
    base.box('shadow', (0, -.61, -.49), (11.98, 13.95, .34))
    base.box('slab', (0, -.61, -.16), (11.99, 14.28, .32))
    base.box('graphite', (0, -5.67, 1.49), (2.75, .24, 2.98))
    base.box('glass', (0, -5.81, 1.42), (2.49, .067, 2.64))
    for x in (-.96, 0, .96):
        base.box('graphite', (x, -5.87, 1.42), (.091, .098, 2.67))
    base.box('graphite', (0, -6.36, 2.91), (3.08, 1.59, .18))
    base.box('pine', (0, -6.37, 2.8), (2.99, 1.54, .055))
    for x in (-.15, .15):
        base.rod('aluminium', (x, -5.93, .69), (x, -5.93, 1.76), .032)
    form = parts['form_1']
    for j in range(7):
        x = -5.93 + 1.26 * j
        form.box('orange', (x, -5.59, .86), (.088, .088, 1.39))
        for h in (.84, 1.46):
            form.box('orange', (x + .63, -5.59, h), (1.26, .09, .12))
        form.box('pine', (x + .63, -5.59, .31), (1.26, .12, .31))
    form.box('orange', (2.89, -5.59, .86), (.088, .088, 1.39))
    for x in (-5.67, -2.67, .33):
        for y in (-5.08, 5.08):
            for dx in (-.11, .11):
                for dy in (-.14, .14):
                    form.rod('graphite', (x + dx, y + dy, 3.1), (x + dx, y + dy, 4), .023)
            for z in (3.4, 3.73):
                form.box('orange', (x, y, z), (.31, .39, .058))
    for x in (1.72, 2.63):
        for y in (-2.85, 2.85):
            form.rod('orange', (x, y, .26), (x, y, 2.89), .082)
            form.box('graphite', (x, y, .29), (.32, .32, .08))
            form.box('zinc', (x, y, 2.12), (.21, .21, .13))
        form.box('pine', (x, 0, 3), (.15, 7.3, .22))
    for j in range(13):
        form.box('pine' if j % 3 else 'cedar', (2.19, -3.12 + j * .52, 3.13), (1.46, .5, .105))
    for z in (.33, 1.04):
        form.box('pine', (-3.75, -2, z), (3.06, 1.02, .16))
    for i in range(6):
        form.box('cedar', (-3.75, -2, .44 + i * .1), (3.10, .99, .09))
    ghost = parts['ghost_1']
    for z in (.125, 3.11):
        for s in (-1, 1):
            ghost.box('ghost', (s * 5.93, 0, z), (.08, 11, .08))
            ghost.box('ghost', (0, s * 5.47, z), (11.99, .08, .08))
    for x in (-5.93, -3, 0, 3, 5.93):
        for s in (-1, 1):
            ghost.box('ghost', (x, s * 5.47, 1.62), (.082, .082, 2.98))
    return {key: value.mesh(key) for key, value in parts.items()}
