"""
Build the Science Lab, start-screen and extra cryo-state textures for the 3D game.

    python3 tools/extract_lab.py ../Images textures
    (needs: pip install opencv-python numpy)

Writes room art into <out>/art and start-screen art into <out>/ui.

Science_Lab_N.jpg (3840x2160) are bare walls, pixel-aligned with the original
Science Lab N.png and with the same layout as the cryo plates, so the 3D walls
reuse the cryo wall geometry. Furniture only exists in the original overlay
PNGs: each is colour-graded to the new plates (per-channel curve fitted from
the aligned old/new plates), composited over the new plate and cropped.
All coordinates are 1920x1080 plate pixels.
"""
import sys, os, cv2, numpy as np
import artlib as A
from artlib import load, over, flatten, save, crop, crop_a, grade_lut, grade, depth_map, rectify

SRC, OUT = sys.argv[1], sys.argv[2]
ART, UI = os.path.join(OUT, 'art'), os.path.join(OUT, 'ui')
A.init(SRC, ART); os.makedirs(UI, exist_ok=True)
A.EXPOSURE = 1.15

def bbox(im):
    """Alpha bounding box of an overlay, in 1920 px."""
    k = im.shape[1] / 1920.0
    x, y, w, h = cv2.boundingRect((im[..., 3] > 0.15).astype(np.uint8))
    return tuple(int(round(v / k)) for v in (x, y, x + w, y + h))

def graded(name, luts):
    im = load(name); im[..., :3] = grade(im[..., :3], luts); return im

def card(name, im, box, pad=4, normal=False):
    """Cut-out card (RGBA) from an overlay, cropped to box (+pad)."""
    x0, y0, x1, y1 = box[0] - pad, box[1] - pad, box[2] + pad, box[3] + pad
    c = crop_a(im, x0, y0, x1, y1)
    save(name, c[..., :3], normal=normal, alpha=c[..., 3])
    return (x0, y0, x1, y1)

# ---------------------------------------------------------------- plates
new = {n: load(f'Science_Lab_{n}.jpg') for n in (1, 2, 3, 4)}
old = {n: load(f'Science Lab {n}.png') for n in (1, 2, 3, 4)}
LUT = {n: grade_lut(old[n], new[n]) for n in (1, 2, 3, 4)}
PLATE = (60, 95, 1860, 937)
for n in (1, 2, 3, 4):
    save(f'lab_wall{n}', A.extend_plate(flatten(crop(new[n], *PLATE), 0.25, 0.5)), normal_scale=0.5)
save('lab_metal_tile', flatten(crop(new[1], 225, 420, 455, 650), 0.4, 0.9))

PPM = 500
floor = flatten(rectify(new[1], 1.0, PPM), 0.4, 0.5)
save('lab_floor_strip', floor, normal_scale=0.5)
save('lab_floor_tile', floor[int(0.05 * PPM):int(0.56 * PPM), int(2.44 * PPM):int(2.44 * PPM) + int(0.87 * PPM)])
ceil = flatten(rectify(new[1], 0.56, PPM, ceiling=True), 0.4, 0.5)
save('lab_ceiling_strip', ceil, normal_scale=0.5)
save('lab_ceiling_tile', ceil[int(0.08 * PPM):int(0.5 * PPM), int((2.44 - 0.85) * PPM):int((2.44 - 0.35) * PPM)])

boxes = {}
def comp(n, *names):
    """Graded overlays composited over the new plate n."""
    base = new[n].copy()
    for nm in names: base = over(graded(nm, LUT[n]), base)
    return base

# ---------------------------------------------------------------- wall D (Science Lab 1): workbench, tools, display, rack
work = graded('Science Lab 1 workshop.png', LUT[1])
c1 = over(work, new[1])
save('lab_bench', flatten(crop(c1, 120, 530, 1215, 1012), 0.3, 0.3))
# overhead tool rail: cut-out card of the overlay's upper part
tools = work.copy(); kt = tools.shape[0] / 1080; tools[int(530 * kt):, :, 3] = 0
tools[int(300 * kt):int(522 * kt), int(800 * kt):int(1124 * kt), 3] = 0     # the backlit display is its own part
boxes['tools'] = card('lab_tools', tools, (160, 110, 1130, 528), pad=0)
rack = work.copy(); rack[:, :int(1250 * rack.shape[1] / 1920), 3] = 0
boxes['rack'] = card('lab_rack', rack, bbox(rack))
for nm, key in [('Science Lab 1 Scanner.png', 'scanner'), ('Science Lab 1 Scanner Cover.png', 'scanner_cover'),
                ('Science Lab 1 Schematic 1.png', 'schematic1'), ('Science Lab 1 Schematic 2.png', 'schematic2')]:
    im = graded(nm, LUT[1]); boxes[key] = card('lab_' + key, im, bbox(im))
bl = load('closeups/Science Lab 1 Backlight.png'); bl[..., :3] = grade(bl[..., :3], LUT[1])
save('lab_backlight', crop(bl, 256, 84, 1664, 1016), scale=0.6)

# ---------------------------------------------------------------- wall A (Science Lab 2): coat stand, terminal cabinet
coat = graded('Science Lab 2 lab coat.png', LUT[2])
cb = bbox(coat); boxes['coat'] = cb
k = coat.shape[1] / 1920.0
ca = crop_a(coat, *cb)
save('lab_coat', ca[..., :3], normal=False, alpha=ca[..., 3]); depth_map(ca[..., 3], 'lab_coat')
reader = graded('Science Lab 2 card reader.png', LUT[2])
c2 = over(reader, new[2])
save('lab_cab2', flatten(crop(c2, 1315, 580, 1802, 1002), 0.3, 0.3))
ut = load('closeups/Science Lab 2 Terminal.png'); ut[..., :3] = grade(ut[..., :3], LUT[2])
save('lab_upgrade_term', crop(ut, 405, 35, 1515, 960), scale=0.6)

# ---------------------------------------------------------------- wall C (Science Lab 3): monitor stand, diagrams, specimen desk
spec = graded('Science Lab 3 specimens.png', LUT[3])
c3 = over(spec, new[3])
save('lab_desk', flatten(crop(c3, 840, 612, 1730, 1010), 0.3, 0.3))
stand = spec.copy(); stand[:, int(760 * k):, 3] = 0
boxes['stand'] = card('lab_stand', stand, bbox(stand))
save('lab_diagram1', crop(c3, 800, 343, 1122, 559)); save('lab_diagram2', crop(c3, 1375, 340, 1714, 563))
for i in (1, 2, 3):
    im = graded(f'Science Lab 3 Glitch {i}.png', LUT[3]); boxes[f'glitch{i}'] = card(f'lab_glitch{i}', im, bbox(im))
st = load('closeups/Science Lab 3 Terminal.png'); st[..., :3] = grade(st[..., :3], LUT[3])
save('lab_specimen_term', crop(st, 110, 80, 1756, 904), scale=0.6)

# ---------------------------------------------------------------- wall B (Science Lab 4): log terminal, tall cabinet
term4 = graded('Science Lab 4 terminal.png', LUT[4])
c4 = over(term4, new[4])
save('lab_cab4', flatten(crop(c4, 120, 552, 610, 1002), 0.3, 0.3))
lt = load('closeups/Science Lab 4 Terminal.png'); lt[..., :3] = grade(lt[..., :3], LUT[4])
save('lab_log_term', crop(lt, 200, 16, 1746, 770), scale=0.6)
cab = graded('Science Lab 4 Cabinet Unlocked.png', LUT[4])
boxes['cabinet'] = bbox(cab)
save('lab_tall', flatten(crop(over(cab, new[4]), *boxes['cabinet']), 0.3, 0.3))
cabo = graded('Science Lab 4 Cabinet Open.png', LUT[4]); boxes['cabinet_open'] = bbox(cabo)
ins = flatten(crop(over(cabo, new[4]), 1420, 285, 1600, 950), 0.3, 0.3)    # interior strip beside the open door
save('lab_tall_inside', np.hstack([ins, ins[:, ::-1]]))                     # mirrored to the full cabinet width
lock = graded('Science Lab 4 Cabinet Locked.png', LUT[4]); boxes['lock'] = card('lab_tall_lock', lock, bbox(lock))
amp = graded('Science Lab 4 Signal Amplifier.png', LUT[4]); boxes['amplifier'] = card('lab_amplifier', amp, bbox(amp))

# ---------------------------------------------------------------- cryo: pod-wall states
c3old = load('Cryo Room 3.png'); c3new = load('Cryo_Room_3.jpg'); L3 = grade_lut(c3old, c3new)
wb = over(graded('Cryo Room 3 Pods B.png', L3), c3new)
save('cryo_wirebox_b', crop(wb, 1795, 636, 1905, 780))

# ---------------------------------------------------------------- start screen
fr = cv2.imread(os.path.join(SRC, 'starlock_start_screen.png'), cv2.IMREAD_UNCHANGED)
if fr.shape[2] == 4 and fr[..., 3].min() < 250:
    rgba = fr                                    # already has a transparent window
else:
    bgr = fr[..., :3]
    white = (bgr.min(axis=2) > 236).astype(np.uint8)
    n, lab, st_, _ = cv2.connectedComponentsWithStats(white)
    win = (lab == lab[fr.shape[0] // 2, fr.shape[1] // 2]).astype(np.uint8)   # the window: white region at the centre
    win = cv2.morphologyEx(win, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    win = cv2.dilate(win, np.ones((5, 5), np.uint8))                       # eat the anti-aliased rim
    alpha = 1 - cv2.GaussianBlur(win.astype(np.float32), (0, 0), 1.5)
    rgba = np.dstack([bgr, (alpha * 255).astype(np.uint8)])
rgba = cv2.resize(rgba, (2560, 1440), interpolation=cv2.INTER_AREA)
cv2.imwrite(os.path.join(UI, 'start_frame.webp'), rgba, [cv2.IMWRITE_WEBP_QUALITY, 90])
sp = cv2.imread(os.path.join(SRC, 'starlock_start_screen_space.jpg'))
cv2.imwrite(os.path.join(UI, 'start_space.jpg'), cv2.resize(sp, (2560, 1440), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 88])
logo = cv2.imread(os.path.join(SRC, 'starlock_logo_2.png'), cv2.IMREAD_UNCHANGED)
print('logo', logo.shape)


# ---------------------------------------------------------------- remastered art (Dec 2026)
def load_white(name):
    """RGB art on a white background → (BGR float, bbox in image px)."""
    im = cv2.imread(os.path.join(SRC, name)).astype(np.float32) / 255
    m = (im.min(axis=2) < 0.92).astype(np.uint8)
    x, y, w, h = cv2.boundingRect(m)
    c = im[y:y + h, x:x + w].copy()
    c[c.min(axis=2) > 0.92] = 0.04                       # background showing past the chamfered corners
    return c

# footlockers: lid band from the closed art, body front + insides from the open art
for k, wall in [('001', 2), ('002', 2), ('003', 4), ('004', 4)]:
    cl, op = load_white(f'Cryo Room {wall} {k} closed.jpg'), load_white(f'Cryo Room {wall} {k} open.jpg')
    lid_h = int(round(cl.shape[0] * 0.25)); body_h = cl.shape[0] - lid_h
    hO, wO = op.shape[:2]
    save(f'cryo_chest{k}_lid', cl[:lid_h])
    save(f'cryo_chest{k}_body', op[hO - body_h:])            # front while open
    save(f'cryo_chest{k}_bodyc', cl[lid_h:])                 # front while shut (003 shows its scrambled dials)
    panel = cl[int(cl.shape[0] * 0.55):int(cl.shape[0] * 0.8), int(cl.shape[1] * 0.15):int(cl.shape[1] * 0.30)]
    save(f'cryo_chest{k}_side', np.hstack([panel, panel[:, ::-1]]))
    save(f'cryo_chest{k}_foam', op[int(hO * 0.05):int(hO * 0.39), int(wO * 0.19):int(wO * 0.85)])
    inner = op[int(hO * 0.44):int(hO * 0.53), int(wO * 0.25):int(wO * 0.45)]
    save(f'cryo_chest{k}_inner', np.hstack([inner, inner[:, ::-1]]))

# screens: the remastered close-ups (already in the new look, so no grading)
def closeup(name): return cv2.imread(os.path.join(SRC, name)).astype(np.float32) / 255
save('cryo_terminal', crop(closeup('Cryo Room 1 Terminal Closeup.jpg'), 52, 55, 1885, 1015), scale=0.75)
save('lab_upgrade_term', crop(closeup('Science Lab 2 Terminal.jpg'), 405, 35, 1515, 960), scale=0.6)
save('lab_specimen_term', crop(closeup('Science Lab 3 Terminal.jpg'), 110, 80, 1756, 904), scale=0.6)
save('lab_log_term', crop(closeup('Science Lab 4 Terminal.jpg'), 200, 16, 1746, 770), scale=0.6)
cc = cv2.imread(os.path.join(SRC, 'Cryo Room 4 Chest Closeup.jpg'))
cv2.imwrite(os.path.join(UI, 'closeup_chest_combo.jpg'), cv2.resize(cc, (1920, 1080), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 88])

# the floor: one image for the whole 20 x 20 ft floor
fl = cv2.imread(os.path.join(SRC, 'floor.jpg')).astype(np.float32) / 255
A.EXPOSURE = 1.0
save('floor', cv2.resize(fl, (2048, 2048), interpolation=cv2.INTER_AREA), normal_scale=0.5)
A.EXPOSURE = 1.15

print('BOXES =', boxes)
