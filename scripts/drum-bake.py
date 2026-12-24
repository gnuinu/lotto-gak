"""추첨기의 모양과 빛을 블렌더로 만든다. 앱을 빌드할 때는 쓰지 않는다. 모양이나 조명을 바꿀 때만 손으로 돌린다.

  blender -b --factory-startup --python-exit-code 1 -P scripts/drum-bake.py

만드는 것 (모두 커밋한다):
  src/lib/drum/shape.ts        돌려 깎은 부품의 단면, 조명 값
  src/assets/drum-light.webp   부품 표면에 닿는 빛과 그늘 (색 없음)
  src/assets/drum-studio.webp  반짝이는 표면에 비치는 스튜디오. 아래로 갈수록 흐린 다섯 단계
  src/assets/drum-floor.webp   바닥 그늘. 빨강은 추첨기만, 초록은 받침까지

좌표는 physics.ts 와 같다(통 안쪽 반지름 1, y 위, z 앞). 블렌더에는 (x, -z, y)로 넣는다.
뒤에 `-- quick` 을 붙이면 거칠게 빨리(20초) 만든다. 제대로 만들 때는 1분쯤 걸린다. node 22 이상이 필요하다.
"""
import bpy, json, math, os, subprocess, sys, tempfile, time
import numpy as np
from mathutils import Vector, Matrix

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
QUICK = 'quick' in sys.argv
TMP = tempfile.mkdtemp()
T0 = time.time()

FLOOR = -1.74
TRAY_TOP = -1.63
TRAY_R = 0.185
TRAY_Z = 1.34
STEP = 0.43
WELL_R = 0.195
WELL_Y = TRAY_TOP + TRAY_R * 0.66
WELL_OPEN = math.sqrt(WELL_R ** 2 - (WELL_Y - TRAY_TOP) ** 2)
PAINT, CHROME, DARK, STEEL, INNER = 0, 1, 2, 3, 5  # 4 는 받침 윗면
PAINT_RGB = (0.115, 0.075, 0.62)
ATLAS = 1024
FLOOR_RECT = (-2.4, -1.9, 2.4, 2.1)  # x0, z0, x1, z1

# ── 단면 ──────────────────────────────────────────────────

def profile(points, arc=5):
    """꼭짓점 [r, y, 둥글리기] 을 이은 단면. 바깥쪽은 진행 방향의 (-dy, dr) 이다."""
    out = []
    n = len(points)
    for i, p in enumerate(points):
        x, y, f = (*p, 0)[:3]
        if f <= 0 or i in (0, n - 1):
            out.append((x, y)); continue
        a, b, c = np.array(points[i - 1][:2]), np.array([x, y]), np.array(points[i + 1][:2])
        u, v = a - b, c - b
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        u, v = u / lu, v / lv
        half = math.acos(np.clip(u @ v, -1, 1)) / 2
        d = min(f / math.tan(half), lu * .49, lv * .49)
        r = d * math.tan(half)
        mid = (u + v) / np.linalg.norm(u + v)
        o = b + mid * (r / math.sin(half))
        s, e = b + u * d - o, b + v * d - o
        a0, a1 = math.atan2(s[1], s[0]), math.atan2(e[1], e[0])
        da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        # 평평한 곳의 빛이 휘지 않도록 모서리 바로 바깥에 한 줄씩 더 둔다
        out.append(tuple(b + u * min(d * 1.25, lu * .5)))
        out += [(o[0] + r * math.cos(a0 + da * k / arc), o[1] + r * math.sin(a0 + da * k / arc)) for k in range(arc + 1)]
        out.append(tuple(b + v * min(d * 1.25, lv * .5)))
    line = [out[0]]
    for q in out[1:]:
        if math.dist(q, line[-1]) > 1e-4:
            line.append(q)
    rows = []
    for i, (x, y) in enumerate(line):
        t = np.zeros(2)
        for j, k in ((i - 1, i), (i, i + 1)):
            if j >= 0 and k < len(line):
                e = np.array(line[k]) - np.array(line[j])
                t += e / np.linalg.norm(e)
        t /= np.linalg.norm(t)
        rows.append([max(.0008, x), y, -t[1], t[0]])  # 축 위의 점이 겹치면 빛이 반쪽만 구워진다
    return rows

def body_r(y):
    return .648 + .215 * max(0, (-1.0 - y) / .62) ** 2.2

UP = (0, 1, 0)
parts = []

def lathe(name, mat, rows, seg=96, at=(0, 0, 0), axis=UP, wide=1.0):
    parts.append(dict(name=name, mat=mat, rows=rows, seg=seg, at=at, axis=axis, wide=wide))

# 뚜껑
knob = [(.056 * math.sin(a), 1.166 + .056 * math.cos(a)) for a in np.linspace(0, math.pi * .80, 12)]
lathe('knob', CHROME, profile([*knob, (.026, 1.108), (.034, 1.094), (.06, 1.088)]), 40, wide=.25)
dome = [(r, 1.097 - .5 * r * r - 1.6 * r ** 4) for r in np.linspace(0, .33, 12)]
lathe('lid', PAINT, profile([*dome, (.346, 1.016, .01), (.346, .99)]), 72)
lathe('lid-ring', CHROME, profile([(.335, 1.012), (.386, 1.012, .016), (.386, .966, .014), (.33, .96)]), 72)
# 유리를 받치는 금속 테와 그 안쪽 바닥
lathe('bowl', STEEL, profile([(r, -math.sqrt(1.012 ** 2 - r * r)) for r in np.linspace(0, .56, 9)]), 72, wide=.5)
lathe('collar', CHROME, profile([(.545, -.90), (.545, -.842, .016), (.645, -.842, .028), (.645, -.90, .010), (.630, -.906, .003), (.630, -.916, .003), (.692, -.916, .02), (.692, -.972, .018), (.62, -.976)]))
# 몸통
flare = [(body_r(y), y) for y in np.linspace(-.99, -1.60, 20)]
lathe('body', PAINT, profile([(.60, -.974), (.640, -.974, .008), *flare, (.866, -1.626, .012), (.83, -1.63)]))
lathe('foot', CHROME, profile([(.83, -1.630), (.890, -1.630, .014), (.890, -1.706, .022), (.85, -1.712)]))
lathe('rubber', DARK, profile([(.862, -1.70), (.862, FLOOR)]), 72, wide=.5)
# 공이 나오는 구멍
TILT = math.radians(19)
CHUTE_AT = (0, -1.31, body_r(-1.31))
CHUTE_AXIS = (0, math.sin(TILT), math.cos(TILT))
CHUTE_IN = .207
lathe('tunnel', INNER, profile([(0, -.38), (.1, -.38), (CHUTE_IN, -.38, .05), (CHUTE_IN, -.25), (CHUTE_IN, -.12), (CHUTE_IN, .01)]), 56, CHUTE_AT, CHUTE_AXIS, .5)
lathe('sleeve', CHROME, profile([(CHUTE_IN, .0), (CHUTE_IN, .076, .016), (.256, .076, .022), (.256, .02), (.256, -.09)], 6), 72, CHUTE_AT, CHUTE_AXIS)
# 받침의 오목한 자리
TRAY_FROM = len(parts)
for i in range(6):
    x = (i - 2.5) * STEP
    top = math.asin(WELL_OPEN / WELL_R)
    cap = [(WELL_R * math.sin(a), WELL_Y - WELL_R * math.cos(a)) for a in np.linspace(0, top, 10)]
    lathe(f'well{i}', PAINT, profile(cap), 48, (x, 0, TRAY_Z), UP, .25)
for i in range(6):
    x = (i - 2.5) * STEP
    ring = [(WELL_OPEN + .0015 - .0105 * math.cos(a), TRAY_TOP - .002 + .0085 * math.sin(a)) for a in np.linspace(-.3, math.pi + .3, 9)]
    lathe(f'rim{i}', CHROME, profile(ring), 48, (x, 0, TRAY_Z), UP, .25)

# 양 끝이 둥근 받침: [안으로 들어온 만큼, 높이, 바깥 법선, 위 법선]
PILL_HALF, PILL_RAD, PILL_SEG = 2.5 * STEP, .275, 28
side = profile([(PILL_RAD - .034, TRAY_TOP), (PILL_RAD, TRAY_TOP, .026), (PILL_RAD, TRAY_TOP - .082, .014), (PILL_RAD - .03, TRAY_TOP - .083)])
pill = dict(half=PILL_HALF, seg=PILL_SEG, z=TRAY_Z, rows=side)

# ── 빛 그림 안의 자리 ────────────────────────────────────

def arc_len(rows):
    return sum(math.dist(a[:2], b[:2]) for a, b in zip(rows, rows[1:]))

cursor_y, shelf_x, shelf_h = 2, 0, 0
def place(width, height):
    """왼쪽부터 채우고, 넘치면 다음 줄로 (픽셀)"""
    global cursor_y, shelf_x, shelf_h
    w, h = round(ATLAS * width), max(6, math.ceil(height))
    if shelf_x + w > ATLAS:
        cursor_y += shelf_h + 5; shelf_x = 0; shelf_h = 0
    box = (shelf_x, cursor_y, w, h)
    shelf_x += w; shelf_h = max(shelf_h, h)
    return box

def uv_box(b):  # 가장자리 반 픽셀 안쪽. 작은 조각은 이웃과 섞이지 않게 두 픽셀
    pad = .5 if b[2] == ATLAS else 2.5
    return [(b[0] + pad) / ATLAS, (b[1] + .5) / ATLAS, (b[0] + b[2] - pad) / ATLAS, (b[1] + b[3] - .5) / ATLAS]

DENS = 188
for p in sorted(parts, key=lambda p: -p['wide']):
    p['uv'] = uv_box(place(p['wide'], arc_len(p['rows']) * DENS))
top_h = 2 * PILL_RAD * ATLAS / (2 * (PILL_HALF + PILL_RAD))
pill['uvTop'] = uv_box(place(1, top_h))
pill['uvSide'] = uv_box(place(1, arc_len(side) * DENS))
assert cursor_y + shelf_h < ATLAS, cursor_y + shelf_h
print('ATLAS', cursor_y + shelf_h, '/', ATLAS)

# ── 블렌더 안에 같은 모양 짓기 ───────────────────────────

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = d.type == 'METAL'
    S.cycles.device = 'GPU'
except TypeError:
    pass
S.view_settings.view_transform = 'Standard'
b3 = lambda p: (p[0], -p[2], p[1])

def nodes(mat):
    mat.use_nodes = True
    t = mat.node_tree; t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputMaterial')
    return t, out

def matte(name, rgb, cut=None):
    """빛을 굽는 재질. cut 이면 구멍 자리를 뚫는다"""
    m = bpy.data.materials.new(name); t, out = nodes(m)
    d = t.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (*rgb, 1)
    link = d.outputs[0]
    if cut:
        geo = t.nodes.new('ShaderNodeNewGeometry')
        mask = cut(t, geo.outputs['Position'])
        mix = t.nodes.new('ShaderNodeMixShader'); clear = t.nodes.new('ShaderNodeBsdfTransparent')
        t.links.new(mask, mix.inputs[0]); t.links.new(link, mix.inputs[1]); t.links.new(clear.outputs[0], mix.inputs[2])
        link = mix.outputs[0]
    t.links.new(link, out.inputs[0])
    return m

def vmath(t, op, a, b=None, value=False):
    n = t.nodes.new('ShaderNodeVectorMath'); n.operation = op
    for i, v in enumerate((a, b)):
        if v is None: continue
        if hasattr(v, 'links'): t.links.new(v, n.inputs[i])
        else: n.inputs[i].default_value = v
    return n.outputs['Value' if value else 'Vector']

def less(t, a, k):
    n = t.nodes.new('ShaderNodeMath'); n.operation = 'LESS_THAN'; t.links.new(a, n.inputs[0]); n.inputs[1].default_value = k
    return n.outputs[0]

def chute_cut(t, pos):
    off = vmath(t, 'SUBTRACT', pos, b3(CHUTE_AT))
    front = t.nodes.new('ShaderNodeMath'); front.operation = 'GREATER_THAN'; front.inputs[1].default_value = -.3
    t.links.new(vmath(t, 'DOT_PRODUCT', off, b3(CHUTE_AXIS), True), front.inputs[0])
    near = less(t, vmath(t, 'LENGTH', vmath(t, 'CROSS_PRODUCT', off, b3(CHUTE_AXIS)), value=True), .235)
    both = t.nodes.new('ShaderNodeMath'); both.operation = 'MULTIPLY'
    t.links.new(near, both.inputs[0]); t.links.new(front.outputs[0], both.inputs[1])
    return both.outputs[0]

def well_cut(t, pos):
    total = None
    for i in range(6):
        d = vmath(t, 'LENGTH', vmath(t, 'SUBTRACT', pos, b3(((i - 2.5) * STEP, TRAY_TOP, TRAY_Z))), value=True)
        h = less(t, d, WELL_OPEN)
        if total is None: total = h; continue
        add = t.nodes.new('ShaderNodeMath'); add.operation = 'MAXIMUM'
        t.links.new(total, add.inputs[0]); t.links.new(h, add.inputs[1]); total = add.outputs[0]
    return total

RGB = {PAINT: PAINT_RGB, CHROME: (.55, .55, .56), DARK: (.03, .03, .035), STEEL: (.4, .4, .42), INNER: (.16, .14, .34)}

def mesh(name, verts, uvs, faces, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata([b3(v) for v in verts], [], faces)
    layer = me.uv_layers.new(name='uv')
    for l in me.loops: layer.data[l.index].uv = (uvs[l.vertex_index][0], 1 - uvs[l.vertex_index][1])
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o

def frame(axis):
    """단면을 돌리는 축. scene.ts 의 frame() 과 같아야 한다: 각도 0 이 앞(z)이나 위(y)를 본다"""
    a = np.array(axis, float)
    r = np.array([1., 0, 0])
    return r, a, np.cross(r, a)

machine, tray = [], []
for k, p in enumerate(parts):
    r, a, f = frame(p['axis']); seg = p['seg']; at = np.array(p['at'], float); u0, v0, u1, v1 = p['uv']
    verts, uvs, faces = [], [], []
    lens = [0]
    for q, w in zip(p['rows'], p['rows'][1:]): lens.append(lens[-1] + math.dist(q[:2], w[:2]))
    p['v'] = [v0 + (v1 - v0) * l / lens[-1] for l in lens]
    for (rad, h, *_), v in zip(p['rows'], p['v']):
        for s in range(seg + 1):
            t = (s / seg * 2 - 1) * math.pi
            verts.append(tuple(at + a * h + (r * math.sin(t) + f * math.cos(t)) * rad)); uvs.append((u0 + (u1 - u0) * s / seg, v))
    for i in range(len(p['rows']) - 1):
        for s in range(seg):
            j = i * (seg + 1) + s
            faces.append((j, j + seg + 1, j + seg + 2, j + 1))
    m = matte(p['name'], RGB[p['mat']], chute_cut if p['name'] == 'body' else None)
    (machine if k < TRAY_FROM else tray).append(mesh(p['name'], verts, uvs, faces, m))

outline = []
for sgn in (1, -1):
    for i in range(PILL_SEG + 1):
        t = i / PILL_SEG * math.pi
        outline.append((PILL_HALF * sgn, math.sin(t) * sgn, math.cos(t) * sgn))
walk = [0]
for (ax, anx, anz), (bx, bnx, bnz) in zip(outline, outline[1:] + outline[:1]):
    walk.append(walk[-1] + math.dist((ax + anx * PILL_RAD, anz * PILL_RAD), (bx + bnx * PILL_RAD, bnz * PILL_RAD)))
pill['u'] = [w / walk[-1] for w in walk]
u0, v0, u1, v1 = pill['uvSide']; lens = [0]
for q, w in zip(side, side[1:]): lens.append(lens[-1] + math.dist(q[:2], w[:2]))
pill['v'] = [v0 + (v1 - v0) * l / lens[-1] for l in lens]
verts, uvs, faces = [], [], []; n = len(outline) + 1
for (rad, y, *_), v in zip(side, pill['v']):
    for (ox, nx, nz), u in zip(outline + outline[:1], pill['u']):
        verts.append((ox + nx * rad, y, TRAY_Z + nz * rad)); uvs.append((u0 + (u1 - u0) * u, v))
for i in range(len(side) - 1):
    for s in range(n - 1):
        j = i * n + s; faces.append((j, j + n, j + n + 1, j + 1))
tray.append(mesh('tray-side', verts, uvs, faces, matte('tray-side', PAINT_RGB)))
u0, v0, u1, v1 = pill['uvTop']; rad = side[0][0]
W2, H2 = 2 * (PILL_HALF + PILL_RAD), 2 * PILL_RAD
verts = [(ox + nx * rad, TRAY_TOP, TRAY_Z + nz * rad) for ox, nx, nz in outline]
top_uv = lambda x, z: (u0 + (u1 - u0) * (x / W2 + .5), v0 + (v1 - v0) * ((z - TRAY_Z) / H2 + .5))
tray.append(mesh('tray-top', verts, [top_uv(v[0], v[2]) for v in verts], [tuple(range(len(verts)))], matte('tray-top', PAINT_RGB, well_cut)))
foot = [(ox + nx * (PILL_RAD - .04), y, TRAY_Z + nz * (PILL_RAD - .04)) for y in (TRAY_TOP - .07, FLOOR) for ox, nx, nz in outline]
c = len(outline)
tray_foot = mesh('tray-foot', foot, [(0, 0)] * len(foot), [(i, i + c, (i + 1) % c + c, (i + 1) % c) for i in range(c)], matte('tray-foot', RGB[DARK]))

# ── 스튜디오 ─────────────────────────────────────────────

def emitter(name, at, w, h, power, rgb, aim=(0, 0, 0), roll=0):
    me = bpy.data.meshes.new(name)
    N = 24
    me.from_pydata([((i / N - .5) * w, (j / N - .5) * h, 0) for j in range(N + 1) for i in range(N + 1)], [], [(j * (N + 1) + i, j * (N + 1) + i + 1, (j + 1) * (N + 1) + i + 1, (j + 1) * (N + 1) + i) for j in range(N) for i in range(N)])
    uv = me.uv_layers.new(name='uv')
    for l in me.loops:
        q = me.vertices[l.vertex_index].co; uv.data[l.index].uv = (q.x / w + .5, q.y / h + .5)
    o = bpy.data.objects.new(name, me); S.collection.objects.link(o)
    o.location = b3(at)
    o.rotation_euler = (Vector(b3(aim)) - o.location).to_track_quat('-Z', 'Y').to_euler()
    o.rotation_euler.rotate_axis('Z', roll)
    m = bpy.data.materials.new(name); t, out = nodes(m)
    # 천을 씌운 조명 상자: 가운데가 밝고 가장자리로 갈수록 살짝 어둡다. 뒷면은 검다
    tc = t.nodes.new('ShaderNodeTexCoord'); off = vmath(t, 'SUBTRACT', tc.outputs['UV'], (.5, .5, 0))
    d2 = vmath(t, 'DOT_PRODUCT', off, off, True)
    fall = t.nodes.new('ShaderNodeMapRange'); t.links.new(d2, fall.inputs['Value'])
    for k, v in {'From Min': 0, 'From Max': .5, 'To Min': 1.18, 'To Max': .55}.items(): fall.inputs[k].default_value = v
    mul = t.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = power; t.links.new(fall.outputs[0], mul.inputs[0])
    e = t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*rgb, 1); t.links.new(mul.outputs[0], e.inputs[1])
    black = t.nodes.new('ShaderNodeBsdfDiffuse'); black.inputs[0].default_value = (.01, .01, .01, 1)
    geo = t.nodes.new('ShaderNodeNewGeometry'); mix = t.nodes.new('ShaderNodeMixShader')
    t.links.new(geo.outputs['Backfacing'], mix.inputs[0]); t.links.new(black.outputs[0], mix.inputs[1]); t.links.new(e.outputs[0], mix.inputs[2])
    t.links.new(mix.outputs[0], out.inputs[0])
    me.materials.append(m)
    return o

KEY_AT = np.array([-.52, .70, .50]) * 7.5
key = emitter('key', KEY_AT, 5.4, 4.2, 10, (1, .972, .93), roll=.25)
# 켜고 끌 것: 오른쪽 긴 조명, 뒤에서 윤곽을 살리는 조명, 앞 아래쪽을 채우는 큰 흰 판
fills = [
    emitter('strip', (6.7, 1.5, .1), 1.3, 7.5, 7.5, (.90, .94, 1)),
    emitter('rim', (-5.0, 2.4, -5.2), 2.2, 5.5, 5.0, (.88, .91, 1)),
    emitter('rim2', (4.6, 3.6, -5.6), 1.6, 4.0, 4.0, (.94, .93, 1)),
    emitter('front', (1.8, .6, 10.5), 7, 3.2, .75, (1, 1, 1)),
]
world = bpy.data.worlds.new('w'); S.world = world; world.use_nodes = True
t = world.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputWorld'); bg = t.nodes.new('ShaderNodeBackground')
tc = t.nodes.new('ShaderNodeTexCoord'); sep = t.nodes.new('ShaderNodeSeparateXYZ'); ramp = t.nodes.new('ShaderNodeValToRGB')
half = t.nodes.new('ShaderNodeMapRange'); half.inputs['From Min'].default_value = -1
t.links.new(tc.outputs['Generated'], sep.inputs[0]); t.links.new(sep.outputs['Z'], half.inputs['Value']); t.links.new(half.outputs[0], ramp.inputs[0])
el = ramp.color_ramp.elements
el[0].position, el[0].color = .40, (.10, .10, .125, 1)
el[1].position, el[1].color = 1., (.62, .64, .70, 1)
mid = el.new(.62); mid.color = (.20, .205, .24, 1)
t.links.new(ramp.outputs[0], bg.inputs[0]); t.links.new(bg.outputs[0], out.inputs[0])

x0, z0, x1, z1 = FLOOR_RECT
round_ = [(30 * math.sin(a), FLOOR - .002, 30 * math.cos(a)) for a in np.linspace(0, 2 * math.pi, 97)[:-1]]
floor_far = mesh('floor-far', round_, [(0, 0)] * 96, [tuple(range(96))], matte('floor-far', (.42, .42, .44)))
floor = mesh('floor', [(x0, FLOOR, z0), (x1, FLOOR, z0), (x1, FLOOR, z1), (x0, FLOOR, z1)], [(0, 0), (1, 0), (1, 1), (0, 1)], [(0, 3, 2, 1)], matte('floor', (.42, .42, .44)))

def show(objs, on):
    for o in objs: o.hide_render = not on

def pixels(im):
    a = np.empty(len(im.pixels), np.float32); im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4)[::-1].astype(np.float64)

# ── 스튜디오를 둥글게 찍기 ───────────────────────────────

cam = bpy.data.cameras.new('pano'); cam.type = 'PANO'; cam.panorama_type = 'EQUIRECTANGULAR'
co = bpy.data.objects.new('pano', cam); S.collection.objects.link(co)
co.matrix_world = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # 뒤(-z)를 보고 선다
S.camera = co
EW, EH = 512, 256

def pano(name):
    S.render.resolution_x, S.render.resolution_y = EW, EH
    S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_depth = '32'
    S.cycles.samples = 64 if QUICK else 256; S.cycles.use_denoising = True
    S.render.filepath = os.path.join(TMP, name + '.exr'); bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(S.render.filepath); im.colorspace_settings.name = 'Non-Color'
    return pixels(im)[:, :, :3]

everything = machine + tray + [tray_foot]
show(everything, False); show(fills, False); world_link = bg.inputs[1]; world_link.default_value = 0
env_key = pano('key')
show(fills, True); show([key], False); world_link.default_value = 1
env_rest = pano('rest')
show([key], True)

def directions(w, h):
    """그림의 점이 가리키는 방향. scene.ts 의 studio() 와 같아야 한다: 가운데가 뒤(-z)"""
    lon = ((np.arange(w) + .5) / w - .5) * 2 * np.pi
    lat = (.5 - (np.arange(h) + .5) / h) * np.pi
    lon, lat = np.meshgrid(lon, lat)
    return np.stack([np.sin(lon) * np.cos(lat), np.sin(lat), -np.cos(lon) * np.cos(lat)], -1), np.cos(lat) * (2 * np.pi / w) * (np.pi / h)

D, dA = directions(EW, EH)
def basis(d):
    x, y, z = d[..., 0], d[..., 1], d[..., 2]
    return np.stack([np.full_like(x, .282095), .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)], -1)
BAND = np.array([np.pi] + [2.094395] * 3 + [.785398] * 5) / np.pi * np.array([.282095, *[.488603] * 3, 1.092548, 1.092548, .315392, 1.092548, .546274])
def harmonics(env):
    """둥근 물체에 닿는 빛을 숫자 아홉 개로 줄인다 (구면 조화 함수)"""
    return np.einsum('hwc,hwk,hw->kc', env, basis(D), dA) * BAND[:, None]
sh_key, sh_rest = harmonics(env_key), harmonics(env_rest)
key_dir = np.einsum('hwc,hwd,hw->d', env_key, D * (D[..., 1:2] > .1), dA); key_dir /= np.linalg.norm(key_dir)
def lit(sh, n):
    x, y, z = n
    return np.array([1, y, z, x, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y]) @ sh
EXPO = 1.16 / (lit(sh_key, key_dir) + lit(sh_rest, key_dir)).mean()
print('KEY', key_dir.round(3), 'EXPO', round(EXPO, 4), 'rest up/front/down', *[round(float(lit(sh_rest, d).mean() * EXPO), 3) for d in ((0, 1, 0), (0, 0, 1), (0, -1, 0))])
env = (env_key + env_rest) * EXPO

def shrink(a, w, h):
    return a.reshape(h, a.shape[0] // h, w, a.shape[1] // w, 3).mean((1, 3))
def blurred(w, h, rough):
    """거친 표면이 보는 흐린 스튜디오 (GGX)"""
    sw, sh_ = min(256, max(w, 128)), min(128, max(h, 64))
    src = shrink(env, sw, sh_).reshape(-1, 3); sd, sa = directions(sw, sh_); sd, sa = sd.reshape(-1, 3), sa.reshape(-1)
    td = directions(w, h)[0].reshape(-1, 3); a2 = rough ** 4; res = np.empty((len(td), 3))
    for i in range(0, len(td), 512):
        c = np.clip(td[i:i + 512] @ sd.T, 0, 1); nh2 = (1 + c) / 2
        k = a2 / (nh2 * (a2 - 1) + 1) ** 2 * c * sa
        res[i:i + 512] = k @ src / k.sum(1, keepdims=True)
    return res.reshape(h, w, 3)
LEVELS = [(512, 256, 0), (256, 128, .14), (128, 64, .28), (64, 32, .5), (32, 16, .8)]
sheet = np.zeros((496, 512, 3)); y = 0
LO, HI = .02, 12.
for w, h, rough in LEVELS:
    im = env if rough == 0 else blurred(w, h, rough)
    sheet[y:y + h, :w] = np.clip(np.log(np.maximum(im, LO) / LO) / math.log(HI / LO), 0, 1); y += h
print('STUDIO', round(time.time() - T0), 's  max', env.max().round(2))

# ── 굽기 ─────────────────────────────────────────────────

S.render.bake.use_pass_color = False; S.render.bake.use_pass_direct = True; S.render.bake.use_pass_indirect = True
S.render.bake.margin = 3; S.render.bake.margin_type = 'EXTEND'
S.cycles.use_denoising = False

def bake(objs, w, h, samples):
    im = bpy.data.images.new('bake', w, h, float_buffer=True, alpha=True); im.colorspace_settings.name = 'Non-Color'
    for o in objs:
        t = o.active_material.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = im; n.name = 'BAKE'; t.nodes.active = n
    S.cycles.samples = samples
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.bake(type='DIFFUSE', use_clear=True)
    for o in objs:
        t = o.active_material.node_tree; t.nodes.remove(t.nodes['BAKE'])
    return pixels(im)

def soft(a, times=1):
    for _ in range(times):
        for ax in (0, 1):
            p = np.concatenate([a.take([0], ax), a, a.take([-1], ax)], ax)
            n = a.shape[ax]
            a = (p.take(range(0, n), ax) + 2 * p.take(range(1, n + 1), ax) + p.take(range(2, n + 2), ax)) / 4
    return a

show(machine + tray + [tray_foot], True)
light = bake(machine + tray, ATLAS, ATLAS, 64 if QUICK else 900)
seen = light[:, :, 3:4] > 0
num, den = soft(light[:, :, :3] * seen), soft(np.repeat(seen * 1., 3, 2))
light = np.where(seen, num / np.maximum(den, 1e-6), light[:, :, :3]) * EXPO
print('LIGHT', round(time.time() - T0), 's  max', light.max().round(2), 'mean', light[seen[:, :, 0]].mean(0).round(3))

# 바닥 그늘: 유리통 속에 가라앉은 공도 함께 놓고 잰다
pile = []
bm = matte('pile', (.5, .45, .4))
got = subprocess.run(['node', '--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', "const m = await import('./src/lib/drum/physics.ts'); console.log(JSON.stringify(m.createSettledBalls(20261220).map((b) => b.p)))"], cwd=ROOT, capture_output=True, text=True, check=True)
bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=.162); base = bpy.context.object; base.data.materials.append(bm)
for p in json.loads(got.stdout):
    o = base.copy(); S.collection.objects.link(o); o.location = b3(p); pile.append(o)
base.hide_render = True
FW, FH = 336, 280
fs = 64 if QUICK else 700
def ground():
    a = bake([floor], FW, FH, fs)[:, :, :3].mean(2)[:, :, None]
    return soft(a, 2)[:, :, 0]
with_tray = ground()
show(tray + [tray_foot], False); alone = ground()
show(machine + pile, False); empty = ground()
floor_px = np.zeros((FH, FW, 3))
for c, a in ((0, alone), (1, with_tray)):
    floor_px[:, :, c] = np.clip(1 - a / empty, 0, 1)  # 뒤(-z)가 위로 온다
print('FLOOR', round(time.time() - T0), 's  max', floor_px.max((0, 1)).round(3), 'edge', floor_px[0].max((0,)).round(3), floor_px[:, 0].max(0).round(3), floor_px[-1].max(0).round(3))

# ── 저장 ─────────────────────────────────────────────────

LIGHT_MAX = 3.
def save(name, a, quality):
    h, w, _ = a.shape
    im = bpy.data.images.new(name, w, h, alpha=False); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.concatenate([np.clip(a, 0, 1)[::-1], np.ones((h, w, 1))], 2).astype(np.float32).ravel())
    png = os.path.join(TMP, name + '.png'); im.filepath_raw = png; im.file_format = 'PNG'; im.save()
    dst = os.path.join(ROOT, 'src/assets', name + '.webp')
    im.filepath_raw = dst; im.file_format = 'WEBP'; im.save(quality=quality)
    print('SAVE', dst, os.path.getsize(dst) // 1024, 'KB')
save('drum-light', (light / LIGHT_MAX).clip(0, 1) ** (1 / 2.2), 92)
save('drum-studio', sheet, 92)
save('drum-floor', floor_px, 88)

r4 = lambda v: [r4(x) for x in v] if isinstance(v, (list, tuple, np.ndarray)) else round(float(v), 4)
shape = {
    'parts': [dict(name=p['name'], mat=p['mat'], tray=k >= TRAY_FROM, seg=p['seg'], at=r4(p['at']), axis=r4(p['axis']), u=r4([p['uv'][0], p['uv'][2]]), rows=[r4([*row, v]) for row, v in zip(p['rows'], p['v'])]) for k, p in enumerate(parts)],
    'pill': dict(half=r4(PILL_HALF), seg=PILL_SEG, z=TRAY_Z, y=TRAY_TOP, rad=PILL_RAD, sideU=r4([pill['uvSide'][0], pill['uvSide'][2]]), u=r4(pill['u']), top=r4(pill['uvTop']), rows=[r4([*row, v]) for row, v in zip(side, pill['v'])], foot=r4([PILL_RAD - .04, TRAY_TOP - .07, FLOOR])),
    'chute': dict(at=r4(CHUTE_AT), axis=r4(CHUTE_AXIS), cut=.235),
    'well': dict(step=STEP, open=r4(WELL_OPEN)),
    'floor': dict(y=FLOOR, rect=FLOOR_RECT),
    'paint': PAINT_RGB,
    'light': dict(max=LIGHT_MAX, key=r4(key_dir), shKey=r4(sh_key * EXPO), shRest=r4(sh_rest * EXPO)),
    'studio': dict(lo=LO, hi=HI, levels=[[w, h] for w, h, _ in LEVELS]),
}
with open(os.path.join(ROOT, 'src/lib/drum/shape.ts'), 'w') as f:
    f.write('/** scripts/drum-bake.py 가 블렌더로 만든 파일. 손으로 고치지 않는다. */\n')
    f.write("import type { DrumShape } from './shapeTypes.ts';\n\nexport const SHAPE: DrumShape = " + json.dumps(shape, ensure_ascii=False, separators=(',', ':')) + ';\n')
if 'blend' in sys.argv:
    show(machine + tray + pile + [tray_foot], True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, 'drum.blend'))
print('DONE', round(time.time() - T0), 's', TMP)
