"""Shared helpers for the Starlock texture extractors (extract_art.py, extract_lab.py).
Call init(src_dir, out_dir) first. Coordinates are 1920-wide plate pixels.
The original 2D art the extractors still read (old plates for colour grading, the
lab furniture overlays) lives in archive/2d/Images; path() looks there too."""
import os, cv2, numpy as np
SRC = OUT = None
EXPOSURE = 1.0
def init(src, out):
    global SRC, OUT
    SRC, OUT = src, out
    os.makedirs(out, exist_ok=True)
def path(name):
    """A source image: in Images/, or (the original 2D art) in archive/2d/Images/."""
    p = os.path.join(SRC, name)
    if not os.path.exists(p):
        alt = os.path.join(SRC, '..', 'archive', '2d', 'Images', name)
        if os.path.exists(alt): return alt
    return p

def load(name, alpha=False):
    im = cv2.imread(path(name), cv2.IMREAD_UNCHANGED)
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

def extend_plate(img, donor=None):
    """Widen a 16 ft wall plate (the x 60-1860 crop) to a 20 ft wall: on each side
    add a copy of the corner column and the outer wall panel squeezed into the rest
    of the extra width, so the original corner column becomes a pilaster.
    donor: another plate of the same room to take the column and panel from, for
    walls whose outer bays are painted with something else (the cryo lockers)."""
    src = img if donor is None else donor
    h, w = img.shape[:2]
    k = w / 1800.0                                   # crop px per plate px
    ext, col = int(round(225 * k)), int(round(55 * k))
    fill = lambda a, b: cv2.resize(src[:, int(a * k):int(b * k)], (ext - col, h), interpolation=cv2.INTER_AREA)
    left = np.hstack([src[:, :col], fill(55, 530)])          # plate x 115-590 = the left panel
    right = np.hstack([fill(1270, 1745), src[:, w - col:]])  # plate x 1330-1805 = the right panel
    return np.hstack([left, img, right])
