"""
Build the Cryo Sleep Bay textures for the 3D prototype from the original
2D game art.

    python3 tools/extract_art.py ../Images textures/art
    (needs: pip install opencv-python numpy)

Wall plates: uses the high-resolution Images/Cryo_Room_N.jpg (3840x2160) when
present, otherwise the original Images/Cryo Room N.png. The two are pixel-
aligned (same camera, 2x resolution), so every coordinate below is written in
1920x1080 plate pixels and scaled to whichever image is being cropped.
Art that only exists at the old resolution and lighting (pods, chests,
terminal close-up) is colour-graded to match the new plates.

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
    if top.shape[:2] != base.shape[:2]:
        top = cv2.resize(top, (base.shape[1], base.shape[0]), interpolation=cv2.INTER_CUBIC)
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
def save(name, bgr, normal=True, scale=1.0, k=1.6, alpha=None, q=88, normal_scale=1.0):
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
        src = img if normal_scale == 1.0 else cv2.resize(img, None, fx=normal_scale, fy=normal_scale, interpolation=cv2.INTER_AREA)
        g = cv2.cvtColor(src.astype(np.float32), cv2.COLOR_BGR2GRAY)
        d = g - cv2.GaussianBlur(g, (0, 0), 6)
        d = cv2.GaussianBlur(d, (0, 0), 1.3)
        gx = cv2.Sobel(d, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(d, cv2.CV_32F, 0, 1, ksize=3)
        n = np.dstack([np.ones_like(gx), gy * k, -gx * k]); n /= np.linalg.norm(n, axis=2, keepdims=True)
        cv2.imwrite(f'{OUT}/{name}_n.jpg', ((n * 0.5 + 0.5) * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 85])
    print(f'{name}: {img.shape[1]}x{img.shape[0]}')

def crop(im, x0, y0, x1, y1):
    k = im.shape[1] / 1920.0          # coordinates are in 1920-wide plate pixels
    return im[int(round(y0 * k)):int(round(y1 * k)), int(round(x0 * k)):int(round(x1 * k)), :3].copy()

def crop_a(im, x0, y0, x1, y1):
    k = im.shape[1] / 1920.0
    return im[int(round(y0 * k)):int(round(y1 * k)), int(round(x0 * k)):int(round(x1 * k))].copy()

def grabcut(bgr, rect_pad=6, fg_hint=None, bg_hint=None, iters=8, keep_largest=True):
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
    if keep_largest and n > 1:
        big = 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA]); m = (lab == big).astype(np.float32)
    return cv2.GaussianBlur(m, (0, 0), 0.8)

# ---------------- sources ----------------
def plate_src(n):
    for f in (f'Cryo_Room_{n}.jpg', f'Cryo_Room_{n},jpg', f'Cryo_Room_{n}.jpeg'):
        if os.path.exists(os.path.join(SRC, f)): print('plate', n, '<-', f); return load(f)
    return load(f'Cryo Room {n}.png')
old = {n: load(f'Cryo Room {n}.png') for n in (1, 2, 3, 4)}
w1, w2, w3, w4 = (plate_src(n) for n in (1, 2, 3, 4))
term = load('Cryo Room 1 Terminal.png'); pods = load('Cryo Room 3 Pods.png')

def grade_lut(o, n):
    """Per-channel tone curve taking the old plate's look to the new one (they are pixel-aligned)."""
    n = cv2.resize(n, (o.shape[1], o.shape[0]), interpolation=cv2.INTER_AREA)
    luts = []
    for c in range(3):
        a = np.clip(o[..., c].ravel() * 255, 0, 255).astype(int); b = n[..., c].ravel()
        cnt = np.bincount(a, minlength=256); tot = np.bincount(a, weights=b, minlength=256)
        lut = np.zeros(256, np.float32); prev = 0.0
        for v in range(256):                       # mean new value for each old value
            prev = tot[v] / cnt[v] if cnt[v] > 30 else prev
            lut[v] = prev
        lut = np.maximum.accumulate(cv2.GaussianBlur(lut.reshape(1, -1), (0, 0), 3).ravel())
        luts.append(lut)
    return luts
def grade(im, luts):
    out = im.copy()
    for c in range(3): out[..., c] = luts[c][np.clip(im[..., c] * 255, 0, 255).astype(int)]
    return out
LUT = {n: grade_lut(old[n], (w1, w2, w3, w4)[n - 1]) for n in (1, 2, 3, 4)}
chests = {k: load(f) for k, f in [('001', 'Cryo Room 2 001 closed.png'), ('002', 'Cryo Room 2 002 closed.png'),
                                  ('003', 'Cryo Room 4 003 closed.png'), ('004', 'Cryo Room 4 004 closed.png')]}
term_close = load('closeups/Cryo Room 1 Terminal Closeup.png')

# Global exposure: set so the flattened wall-4 plate has a sensible median
EXPOSURE = 1.15   # keep the plates' own moody exposure; a small lift offsets the 3D tone mapping
print('exposure', round(EXPOSURE, 3))

# ---------------- wall plates ----------------
PLATE = (60, 95, 1860, 937)
def plate(name, im):
    p = flatten(crop(im, *PLATE), 0.25, 0.5)
    save(name, p, normal_scale=0.5)

# wall 2: replace the painted left panel (coat rack + jacket) with the right panel mirrored
w2c = w2.copy(); k2 = w2.shape[1] // 1920
L0, L1, R0, R1, Y0, Y1 = (v * k2 for v in (100, 605, 1315, 1820, 190, 850))
w2c[Y0:Y1, L0:L1, :3] = w2[Y0:Y1, R0:R1, :3][:, ::-1]
save('cryo_metal_tile', flatten(crop(w4, 225, 420, 455, 650), 0.4, 0.9))   # tiles on the sides of wall parts
plate('cryo_wall1', w1); plate('cryo_wall2', w2c); plate('cryo_wall3', w3); plate('cryo_wall4', w4)

# Grabcut hint boxes below are in 1920-plate pixels relative to each crop; scale to the image.
def hk(boxes, im): k = im.shape[1] / 1920.0; return [tuple(int(v * k) for v in b) for b in boxes]

def depth_map(alpha, name, blur=0.02):
    """Rounded 'inflated' depth (0..1) from a cut-out's silhouette: the 3D page
    turns it into a closed relief mesh, so a painted figure gains real volume."""
    m = (alpha > 0.5).astype(np.uint8)
    d = cv2.distanceTransform(m, cv2.DIST_L2, 5)
    d = np.sqrt(d / max(d.max(), 1e-3))
    d = cv2.GaussianBlur(d, (0, 0), blur * max(d.shape)) * m
    cv2.imwrite(f'{OUT}/{name}_depth.png', (np.clip(d / max(d.max(), 1e-3), 0, 1) * 255).astype(np.uint8))

def keep_big(alpha, frac=0.02):
    m = (alpha > 0.5).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    keep = np.zeros_like(alpha)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] > frac * m.size: keep[lab == i] = 1
    return cv2.GaussianBlur(keep * alpha, (0, 0), 0.6)

# coat rack strip + foil jacket card
save('cryo_rack', flatten(crop(w2, 205, 322, 547, 392), 0, 0))
jk = crop(w2, 362, 378, 532, 678)
save('cryo_jacket', jk, normal=False, alpha=grabcut(jk, 6, fg_hint=hk([(50, 60, 120, 260)], w2)))

# ---------------- wall 1: lockers, suit, terminal ----------------
LOCK = {'cryo_locker1': (40, 172, 303, 986), 'cryo_locker2': (312, 172, 585, 986), 'cryo_locker4': (1617, 172, 1880, 986)}
for n, b in LOCK.items(): save(n, flatten(crop(w1, *b), 0.3, 0.4))
save('cryo_locker_inner', flatten(crop(w1, 1665, 380, 1832, 700), 0.4, 0.8))   # tiles on locker sides/shelves

# spacesuit (+ spare boots) in locker 3, and the helmet on its shelf.
# The suit is dark metal on a dark locker, so GrabCut gets firm hints: boxes
# and polygons below are in pixels of the 420 x 892 high-res suit crop.
SUIT_FG = [(80, 35, 190, 120), (60, 130, 240, 370), (30, 150, 60, 330), (250, 150, 300, 430),
           (50, 360, 250, 420), (45, 420, 130, 860), (170, 420, 240, 860)]
SUIT_BOOTS = [(265, 760, 385, 870)]
SUIT_BG = [(0, 0, 20, 892), (200, 0, 420, 48), (0, 0, 70, 30), (335, 60, 420, 700), (305, 470, 420, 720), (0, 884, 420, 892)]
SUIT_BGPOLY = [[(138, 455), (162, 455), (168, 700), (166, 845), (150, 845), (141, 700)],
               [(300, 50), (345, 50), (345, 385), (323, 385), (318, 250), (305, 140)],
               [(18, 28), (85, 28), (62, 112), (32, 150), (18, 150)], [(18, 150), (27, 150), (27, 892), (18, 892)]]
def suit_cut(img, fg, bg, polys, iters=10):
    k = img.shape[1] / 420.0
    sc = lambda bx: [tuple(int(v * k) for v in b) for b in bx]
    pl = [np.array([(int(x * k), int(y * k)) for x, y in p], np.int32) for p in polys]
    img8 = (np.clip(img, 0, 1) * 255).astype(np.uint8); h, w = img8.shape[:2]
    m = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    hull = np.zeros((h, w), np.uint8)
    for (x0, y0, x1, y1) in sc(fg): cv2.rectangle(hull, (x0 - int(25 * k), y0 - int(25 * k)), (x1 + int(25 * k), y1 + int(25 * k)), 1, -1)
    m[hull == 1] = cv2.GC_PR_FGD
    for (x0, y0, x1, y1) in sc(fg): m[y0:y1, x0:x1] = cv2.GC_FGD
    for (x0, y0, x1, y1) in sc(bg): m[y0:y1, x0:x1] = cv2.GC_BGD
    for p in pl: cv2.fillPoly(m, [p], int(cv2.GC_BGD))
    b_, f_ = np.zeros((1, 65)), np.zeros((1, 65))
    cv2.grabCut(img8, m, None, b_, f_, iters, cv2.GC_INIT_WITH_MASK)
    a = np.where((m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD), 1.0, 0.0).astype(np.float32)
    a = cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    a = cv2.morphologyEx(a, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    for p in pl: cv2.fillPoly(a, [p], 0.0)
    return cv2.GaussianBlur(a, (0, 0), 0.8)

suit = crop(w1, 1355, 352, 1565, 798)
suit_full = suit_cut(suit, SUIT_FG + SUIT_BOOTS, SUIT_BG, SUIT_BGPOLY)
save('cryo_suit', flatten(suit, 0, 0), normal=False, alpha=suit_full)
depth_map(suit_full, 'cryo_suit')
helm = crop(w1, 1362, 240, 1450, 316)
helm_a = grabcut(helm, 4, fg_hint=hk([(22, 15, 62, 58)], w1), bg_hint=hk([(0, 0, 8, 76), (80, 0, 88, 76)], w1))
save('cryo_helmet', helm, normal=False, alpha=helm_a)

# pod 4 occupant: the same suit (body only, no spare boots) with the helmet on
body_a = suit_cut(suit, SUIT_FG, SUIT_BG + [(255, 735, 420, 892)], SUIT_BGPOLY)
k1 = w1.shape[1] / 1920.0
ys, xs = np.where(body_a[: int(60 * k1)] > 0.5)               # neck ring = top of the body mask
neck_x, neck_y, ring_w = xs.mean(), ys.min(), xs.max() - xs.min()
pad = int(120 * k1)
H_, W_ = suit.shape[:2]
canvas = np.zeros((H_ + pad, W_, 3), np.float32); ca = np.zeros((H_ + pad, W_), np.float32)
canvas[pad:] = suit; ca[pad:] = body_a
hys, hxs = np.where(helm_a > 0.5)
hw = hxs.max() - hxs.min(); sc = 1.3 * ring_w / hw
hel = cv2.resize(helm, None, fx=sc, fy=sc, interpolation=cv2.INTER_AREA); hel_a = cv2.resize(helm_a, None, fx=sc, fy=sc, interpolation=cv2.INTER_AREA)
hys, hxs = np.where(hel_a > 0.5)
cx = int(neck_x + pad * 0 - (hxs.min() + hxs.max()) / 2); cy = int(neck_y + pad + 0.35 * ring_w - hys.max())
h2, w2_ = hel.shape[:2]
y0, x0 = max(cy, 0), max(cx, 0); y1, x1 = min(cy + h2, canvas.shape[0]), min(cx + w2_, canvas.shape[1])
sub_a = hel_a[y0 - cy:y1 - cy, x0 - cx:x1 - cx][..., None]
canvas[y0:y1, x0:x1] = hel[y0 - cy:y1 - cy, x0 - cx:x1 - cx] * sub_a + canvas[y0:y1, x0:x1] * (1 - sub_a)
ca[y0:y1, x0:x1] = np.maximum(ca[y0:y1, x0:x1], sub_a[..., 0])
save('cryo_pod_suit', canvas, normal=False, alpha=ca)
depth_map(ca, 'cryo_pod_suit')
print('pod suit aspect (w/h):', round(W_ / (H_ + pad), 4))

save('cryo_terminal', grade(crop(term_close, 52, 55, 1885, 1015), LUT[1]), scale=0.75)

# ---------------- wall 3: pods, wiring box, hose ----------------
pods_g = pods.copy(); pods_g[..., :3] = grade(pods[..., :3], LUT[3])
w3p = over(pods_g, w3)
for i, cx in enumerate([324.5, 719.5, 1117.5, 1516]):
    x0 = cx - 200; save(f'cryo_pod{i + 1}', flatten(crop(w3p, x0, 225, x0 + 400, 1012), 0.35, 0.4))
save('cryo_wirebox', crop(w3p, 1795, 636, 1905, 780))
save('cryo_hose', np.ascontiguousarray(np.rot90(crop(w3p, 1836, 0, 1882, 620))))   # length runs along x

# ---------------- chests ----------------
plates = {'001': (w2, 2), '002': (w2, 2), '003': (w4, 4), '004': (w4, 4)}
for k, im in chests.items():
    base, n = plates[k]
    g = im.copy(); g[..., :3] = grade(im[..., :3], LUT[n])
    x0, y0, x1, y1 = cv2.boundingRect((im[..., 3] > 0.1).astype(np.uint8))   # in 1920 px
    full = over(g, base)
    save(f'cryo_chest{k}', flatten(crop(full, x0, y0 + 20, x0 + x1, y0 + y1), 0, 0))
    side = crop(full, x0 + 105, y0 + 97, x0 + 225, y0 + 152) * 0.85            # flat metal from the same chest
    side = np.vstack([np.hstack([side, side[:, ::-1]]), np.hstack([side[::-1], side[::-1, ::-1]])])   # mirror-tile: no seams
    save(f'cryo_chest{k}_side', side)

# ---------------- floor & ceiling (straightened from perspective) ----------------
F, D, YH, CAM_H, H = 1209.0, 3.5, 576.0, 1.045, 2.438     # painter's camera, in 1920-plate pixels
def rectify(im, t_max, ppm, ceiling=False, half_w=2.44):
    """Map (X across wall, t = distance from wall) onto the painting."""
    k = im.shape[1] / 1920.0
    w, h = int(2 * half_w * ppm), int(t_max * ppm)
    X = (np.arange(w) + 0.5) / ppm - half_w
    t = (np.arange(h) + 0.5) / ppm
    XX, TT = np.meshgrid(X, t)
    dep = D - TT
    sx = ((960 + F * XX / dep) * k).astype(np.float32)
    sy = (((YH - F * (H - CAM_H) / dep) if ceiling else (YH + F * CAM_H / dep)) * k).astype(np.float32)
    return cv2.remap(np.ascontiguousarray(im[..., :3]), sx, sy, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
PPM = 500
floor = flatten(rectify(w4, 1.0, PPM), 0.4, 0.5)
save('cryo_floor_strip', floor, normal_scale=0.5)
fy0, fy1, fx0 = int(0.05 * PPM), int(0.56 * PPM), int(2.44 * PPM)
save('cryo_floor_tile', floor[fy0:fy1, fx0:fx0 + int(0.87 * PPM)])
ceil = flatten(rectify(w4, 0.56, PPM, ceiling=True), 0.4, 0.5)
save('cryo_ceiling_strip', ceil, normal_scale=0.5)
save('cryo_ceiling_tile', ceil[int(0.08 * PPM):int(0.5 * PPM), int((2.44 - 0.85) * PPM):int((2.44 - 0.35) * PPM)])
