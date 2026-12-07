"""
Build the Cryo Sleep Bay textures for the 3D prototype from the original
2D game art.

    python3 tools/extract_art.py ../Images textures/art
    (needs: pip install opencv-python numpy)

What it does
------------
* Wall plates: each painted wall (Cryo Room 1-4.png) is drawn straight-on
  with the same layout, so the whole wall is cropped (x 60-1860, y 95-937 =
  ceiling line to floor line) and mapped onto the 3D wall with one scale.
  Every wall-mounted 3D part (pilasters, panels, doors, pipes, trim, light
  fixtures) uses the same mapping, so it picks up its own painted pixels.
* Objects standing in front of the wall (lockers, pods, chests, terminal,
  wiring box) get their own crops, mapped onto them from the front.
* Floor and ceiling are straightened out of the perspective strips at the
  bottom/top of the plates using the painter's camera recovered from the
  floor tile seams (horizon y=576, 3.5 m from the wall, 1.045 m high).
* Light pools painted into the art are evened out so the 3D lights don't
  double them, and a normal map is generated for each texture so painted
  grooves and bolts catch the 3D light.
* Cut-out cards (spacesuit, helmet, foil jacket) are masked with GrabCut.
"""
import sys, os, cv2, numpy as np

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

def load(name, alpha=False):
    im = cv2.imread(os.path.join(SRC, name), cv2.IMREAD_UNCHANGED)
    if im is None: raise SystemExit(f'missing {name}')
    if im.ndim == 2: im = cv2.cvtColor(im, cv2.COLOR_GRAY2BGRA)
    if im.shape[2] == 3: im = cv2.cvtColor(im, cv2.COLOR_BGR2BGRA)
    return im.astype(np.float32) / 255.0

def over(top, base):
    a = top[..., 3:4]
    out = base.copy(); out[..., :3] = top[..., :3] * a + base[..., :3] * (1 - a); out[..., 3] = 1
    return out

LUM = np.array([0.0722, 0.7152, 0.2126], np.float32)   # BGR
def s2l(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def l2s(c): return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.clip(c, 0, None), 1 / 2.4) - 0.055)

def flatten(bgr, sigma_frac=0.2, power=0.8):
    """Even out large-scale light pools while keeping colour and detail."""
    if sigma_frac <= 0 or power <= 0: return bgr
    lin = s2l(bgr)
    L = lin @ LUM
    low = cv2.GaussianBlur(L, (0, 0), sigma_frac * min(L.shape)) + 1e-4
    gain = np.clip((np.median(low) / low) ** power, 0.45, 3.0)
    return np.clip(l2s(lin * gain[..., None]), 0, 1)

EXPOSURE = 1.0
def save(name, bgr, normal=True, scale=1.0, k=1.6, alpha=None, q=88):
    img = np.clip(bgr * EXPOSURE, 0, 1)
    if scale != 1.0:
        img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_LANCZOS4)
        if alpha is not None: alpha = cv2.resize(alpha, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_LINEAR)
    if alpha is not None:
        rgba = np.dstack([img, np.clip(alpha, 0, 1)])
        cv2.imwrite(f'{OUT}/{name}.png', (rgba * 255).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 9])
    else:
        cv2.imwrite(f'{OUT}/{name}.jpg', (img * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q])
    if normal:
        g = cv2.cvtColor(img.astype(np.float32), cv2.COLOR_BGR2GRAY)
        d = g - cv2.GaussianBlur(g, (0, 0), 6)
        d = cv2.GaussianBlur(d, (0, 0), 1.3)
        gx = cv2.Sobel(d, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(d, cv2.CV_32F, 0, 1, ksize=3)
        n = np.dstack([np.ones_like(gx), gy * k, -gx * k]); n /= np.linalg.norm(n, axis=2, keepdims=True)
        cv2.imwrite(f'{OUT}/{name}_n.jpg', ((n * 0.5 + 0.5) * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 85])
    print(f'{name}: {img.shape[1]}x{img.shape[0]}')

def crop(im, x0, y0, x1, y1): return im[y0:y1, x0:x1, :3].copy()

def grabcut(bgr, rect_pad=6, fg_hint=None, bg_hint=None, iters=8):
    img8 = (np.clip(bgr, 0, 1) * 255).astype(np.uint8)
    h, w = img8.shape[:2]
    mask = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    mask[rect_pad:h - rect_pad, rect_pad:w - rect_pad] = cv2.GC_PR_FGD
    mask[:rect_pad, :] = mask[-rect_pad:, :] = cv2.GC_BGD
    mask[:, :rect_pad] = mask[:, -rect_pad:] = cv2.GC_BGD
    for (x0, y0, x1, y1) in (bg_hint or []): mask[y0:y1, x0:x1] = cv2.GC_BGD
    for (x0, y0, x1, y1) in (fg_hint or []): mask[y0:y1, x0:x1] = cv2.GC_FGD
    bgd, fgd = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
    cv2.grabCut(img8, mask, None, bgd, fgd, iters, cv2.GC_INIT_WITH_MASK)
    m = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 1.0, 0.0).astype(np.float32)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats((m > 0.5).astype(np.uint8))
    if n > 1:
        big = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA]); m = (lab == big).astype(np.float32)
    return cv2.GaussianBlur(m, (0, 0), 0.8)

# ---------------- sources ----------------
w1 = load('Cryo Room 1.png'); term = load('Cryo Room 1 Terminal.png')
w2 = load('Cryo Room 2.png'); w3 = load('Cryo Room 3.png'); pods = load('Cryo Room 3 Pods.png')
w4 = load('Cryo Room 4.png')
chests = {k: load(f) for k, f in [('001', 'Cryo Room 2 001 closed.png'), ('002', 'Cryo Room 2 002 closed.png'),
                                  ('003', 'Cryo Room 4 003 closed.png'), ('004', 'Cryo Room 4 004 closed.png')]}
term_close = load('closeups/Cryo Room 1 Terminal Closeup.png')

# Global exposure: set so the flattened wall-4 plate has a sensible median
_p = flatten(crop(w4, 60, 95, 1860, 937), 0.25, 0.8)
EXPOSURE = 0.30 / float(np.median(_p @ LUM))
print('exposure', round(EXPOSURE, 3))

# ---------------- wall plates ----------------
PLATE = (60, 95, 1860, 937)
def plate(name, im):
    p = flatten(crop(im, *PLATE), 0.25, 0.8)
    save(name, p)

# wall 2: replace the painted left panel (coat rack + jacket) with the right panel mirrored
w2c = w2.copy()
L0, L1, R0, R1, Y0, Y1 = 100, 605, 1315, 1820, 190, 850
w2c[Y0:Y1, L0:L1, :3] = w2[Y0:Y1, R0:R1, :3][:, ::-1]
save('cryo_metal_tile', flatten(crop(w4, 225, 420, 455, 650), 0.4, 0.9))   # tiles on the sides of wall parts
plate('cryo_wall1', w1); plate('cryo_wall2', w2c); plate('cryo_wall3', w3); plate('cryo_wall4', w4)

# coat rack strip + foil jacket card (from the original wall 2 art)
save('cryo_rack', flatten(crop(w2, 205, 322, 547, 392), 0, 0))
jk = crop(w2, 362, 378, 532, 678)
save('cryo_jacket', jk, normal=False, alpha=grabcut(jk, 4, fg_hint=[(50, 60, 120, 260)]))

# ---------------- wall 1: lockers, suit, terminal ----------------
LOCK = {'cryo_locker1': (40, 172, 303, 986), 'cryo_locker2': (312, 172, 585, 986), 'cryo_locker4': (1617, 172, 1880, 986)}
for n, b in LOCK.items(): save(n, flatten(crop(w1, *b), 0.3, 0.5))
save('cryo_locker_inner', flatten(crop(w1, 1665, 380, 1832, 700), 0.4, 0.8))   # tiles on locker sides/shelves
# spacesuit + boots (one card) and the helmet on the shelf, cut out of locker 3
suit = crop(w1, 1355, 352, 1565, 798)
save('cryo_suit', flatten(suit, 0, 0), normal=False, alpha=grabcut(suit, 4,
     fg_hint=[(55, 30, 125, 120), (40, 120, 140, 300), (30, 300, 70, 420), (130, 370, 185, 435)],
     bg_hint=[(0, 0, 18, 446), (160, 0, 210, 330), (0, 430, 25, 446), (85, 360, 120, 380)]))
helm = crop(w1, 1362, 240, 1450, 316)
save('cryo_helmet', helm, normal=False, alpha=grabcut(helm, 2, fg_hint=[(22, 15, 62, 58)], bg_hint=[(0, 0, 8, 76), (80, 0, 88, 76)]))
save('cryo_terminal', crop(term_close, 52, 55, 1885, 1015), scale=0.6)

# ---------------- wall 3: pods, wiring box, hose ----------------
w3p = over(pods, w3)
for i, cx in enumerate([324.5, 719.5, 1117.5, 1516]):
    x0 = int(cx - 200); save(f'cryo_pod{i + 1}', flatten(crop(w3p, x0, 225, x0 + 400, 1012), 0.35, 0.4))
save('cryo_wirebox', crop(w3p, 1795, 636, 1905, 780))
save('cryo_hose', np.ascontiguousarray(np.rot90(crop(w3p, 1836, 0, 1882, 620))))   # length runs along x

# ---------------- chests ----------------
plates = {'001': w2, '002': w2, '003': w4, '004': w4}
for k, im in chests.items():
    x0, y0, x1, y1 = cv2.boundingRect((im[..., 3] > 0.1).astype(np.uint8))
    full = over(im, plates[k])
    save(f'cryo_chest{k}', flatten(crop(full, x0, y0 + 20, x0 + x1, y0 + y1), 0, 0))
    side = crop(full, x0 + 105, y0 + 97, x0 + 225, y0 + 152) * 0.8               # flat metal from the same chest
    side = np.vstack([np.hstack([side, side[:, ::-1]]), np.hstack([side[::-1], side[::-1, ::-1]])])   # mirror-tile: no seams
    save(f'cryo_chest{k}_side', side)

# ---------------- floor & ceiling (straightened from perspective) ----------------
F, D, YH, CAM_H, H = 1209.0, 3.5, 576.0, 1.045, 2.438
def rectify(im, t_max, ppm, ceiling=False, half_w=2.44):
    """Map (X across wall, t = distance from wall) onto the painting."""
    w, h = int(2 * half_w * ppm), int(t_max * ppm)
    X = (np.arange(w) + 0.5) / ppm - half_w
    t = (np.arange(h) + 0.5) / ppm
    XX, TT = np.meshgrid(X, t)
    dep = D - TT
    sx = (960 + F * XX / dep).astype(np.float32)
    sy = ((YH - F * (H - CAM_H) / dep) if ceiling else (YH + F * CAM_H / dep)).astype(np.float32)
    return cv2.remap(np.ascontiguousarray(im[..., :3]), sx, sy, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
floor = flatten(rectify(w4, 1.0, 360), 0.4, 0.6)
save('cryo_floor_strip', floor)
fy0, fy1, fx0 = int(0.05 * 360), int(0.56 * 360), int((2.44 + 0.0) * 360)
save('cryo_floor_tile', floor[fy0:fy1, fx0:fx0 + int(0.87 * 360)])
ceil = flatten(rectify(w4, 0.56, 360, ceiling=True), 0.4, 0.6)
save('cryo_ceiling_strip', ceil)
save('cryo_ceiling_tile', ceil[int(0.08 * 360):int(0.5 * 360), int((2.44 - 0.85) * 360):int((2.44 - 0.35) * 360)])
