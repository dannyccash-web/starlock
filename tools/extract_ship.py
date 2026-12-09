"""
Build the wall textures for the rest of the ship (Bridge, Shuttle Bay, the two
crew-quarters passages, Cabins 1-4, Engineering) from the wall masters.

    python3 tools/extract_ship.py <masters folder> textures/ship  [Images/Cryo_Room_3.jpg]
    (needs: pip install opencv-python numpy)

<masters folder> is Images/Starlock_Room_Walls_Masters.zip unzipped (folders
01_Bridge, 04_Shuttle_Bay, ...). The masters are 3840 or 2880/2400/1360 x 2160
straight-on paintings with the same camera as the cryo/lab plates, so every
coordinate in js/3d/ship_rooms.js is written in 1920 x 1080 plate pixels (half
the master's size), ceiling line y 95, floor line y 937, 16 ft = 1800 px.

Each texture is the whole painting (ceiling and floor bands included, so props
standing out from the wall can use the pixels painted below the floor line)
at 4/3 of the 1920 scale. Walls that are 20 ft long (the 16 ft paintings of the
Bay, Engineering, the Bridge's aft wall and each half of the passage side walls)
are widened like the cryo plates: the painting is cropped to its 16 ft (x 60-1860)
and on each side gets a copy of its corner column and a plain wall panel squeezed
into the extra 2 ft. The plain panel comes from Cryo_Room_3 (the pod wall, all
plain panels), colour-matched to the wall it is added to.

Bridge walls also get <name>_mask.png: white = wall, black = window glass
(the painted black windows), so the 3D view can cut the windows out and show
the stars behind them.
"""
import os, sys, json, cv2, numpy as np

SRC, OUT = sys.argv[1], sys.argv[2]
DONOR = sys.argv[3] if len(sys.argv) > 3 else os.path.join(os.path.dirname(__file__), '..', 'Images', 'Cryo_Room_3.jpg')
os.makedirs(OUT, exist_ok=True)
K = 4 / 3                       # texture px per 1920-plate px
EXPOSURE = 1.12

# name: (master file, extend to 20 ft?, window mask?)
WALLS = {
    'bridge_fwd': ('01_Bridge/Bridge_Wall_01_Forward.png', False, True),
    'bridge_facet_p': ('01_Bridge/Bridge_Wall_02_Forward_Port_Facet.png', False, True),
    'bridge_facet_s': ('01_Bridge/Bridge_Wall_03_Forward_Starboard_Facet.png', False, True),
    'bridge_stbd': ('01_Bridge/Bridge_Wall_04_Starboard_Comms.png', False, True),
    'bridge_aft': ('01_Bridge/Bridge_Wall_05_Aft_Science_Lab.png', True, False),
    'bridge_port': ('01_Bridge/Bridge_Wall_06_Port_Power.png', False, True),
    'bay_aft': ('04_Shuttle_Bay/Shuttle_Bay_Wall_01_Aft_Passages.png', True, False),
    'bay_port': ('04_Shuttle_Bay/Shuttle_Bay_Wall_02_Port_Cargo.png', True, False),
    'bay_fwd': ('04_Shuttle_Bay/Shuttle_Bay_Wall_03_Forward_Airlock.png', True, False),
    'bay_stbd': ('04_Shuttle_Bay/Shuttle_Bay_Wall_04_Starboard_Closed.png', True, False),
    'eng_aft': ('07_Engineering/Engineering_Wall_01_Aft_Drives.png', True, False),
    'eng_port': ('07_Engineering/Engineering_Wall_02_Port_Tools.png', True, False),
    'eng_fwd': ('07_Engineering/Engineering_Wall_03_Forward_Control.png', True, False),
    'eng_stbd': ('07_Engineering/Engineering_Wall_04_Starboard_Coolant.png', True, False),
}
for side, d, names in (('pp', '05_Port_Passage/Port_Passage', ('Engineer', 'Reyes')), ('sp', '06_Starboard_Passage/Starboard_Passage', ('Tarn', 'Vance'))):
    WALLS[f'{side}_fore'] = (f'{d}_Wall_01_Fore_Shuttle_Bay.png', False, False)
    WALLS[f'{side}_out_fore'] = (f'{d}_Wall_02_Outboard_Fore_{names[0]}.png', True, False)
    WALLS[f'{side}_out_aft'] = (f'{d}_Wall_03_Outboard_Aft_{names[1]}.png', True, False)
    WALLS[f'{side}_aft'] = (f'{d}_Wall_04_Aft_Engineering.png', False, False)
    WALLS[f'{side}_in_fore'] = (f'{d}_Wall_05_Inboard_Fore.png', True, False)
    WALLS[f'{side}_in_aft'] = (f'{d}_Wall_06_Inboard_Aft.png', True, False)
for n, who in ((1, 'Engineer'), (2, 'Reyes'), (3, 'Tarn'), (4, 'Vance')):
    for w, part in (('a', 'A_Door'), ('b', 'B_Bunk'), ('c', 'C_Desk'), ('d', 'D_Storage')):
        WALLS[f'cab{n}_{w}'] = (f'Cabin_{n}_{who}/Cabin_{n}_{who}_Wall_{part}.png', False, False)

def s2l(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def l2s(c): return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.clip(c, 0, None), 1 / 2.4) - 0.055)
LUM = np.array([0.0722, 0.7152, 0.2126], np.float32)
def flatten(bgr, sigma_frac=0.25, power=0.45):
    """Even out the painted light pools a little (the 3D lights add their own)."""
    lin = s2l(bgr); L = lin @ LUM
    small = cv2.resize(L, (L.shape[1] // 8, L.shape[0] // 8), interpolation=cv2.INTER_AREA)       # blur small: fast
    low = cv2.resize(cv2.GaussianBlur(small, (0, 0), sigma_frac * min(small.shape)), (L.shape[1], L.shape[0]), interpolation=cv2.INTER_LINEAR) + 1e-4
    gain = np.clip((np.median(low) / low) ** power, 0.5, 2.5)
    return np.clip(l2s(lin * gain[..., None]), 0, 1)

def load(path, size=None):
    im = cv2.imread(path, cv2.IMREAD_COLOR)
    if im is None: raise SystemExit('missing ' + path)
    im = im.astype(np.float32) / 255
    if size: im = cv2.resize(im, size, interpolation=cv2.INTER_AREA)
    return im

donor = load(DONOR)
donor = cv2.resize(donor, (int(1920 * K), int(1080 * K)), interpolation=cv2.INTER_AREA)
p = lambda v: int(round(v * K))
donor_panel = donor[:, p(115):p(590)]

def match(src, ref):
    """Colour-match src to ref (per-channel mean / std over the wall rows)."""
    a, b = src[p(200):p(850)], ref[p(200):p(850)]
    out = src.copy()
    for c in range(3):
        out[..., c] = (src[..., c] - a[..., c].mean()) / (a[..., c].std() + 1e-4) * b[..., c].std() * 0.8 + b[..., c].mean()
    return np.clip(out, 0, 1)

def extend(img):
    """16 ft painting (x 60-1860) -> 20 ft texture: column + squeezed plain panel each side."""
    crop = img[:, p(60):p(1860)]
    ext, col = p(225), p(55)
    panel = match(donor_panel, crop)
    fill = cv2.resize(panel, (ext - col, img.shape[0]), interpolation=cv2.INTER_AREA)
    left = np.hstack([img[:, p(60):p(60) + col], fill])
    right = np.hstack([fill[:, ::-1], img[:, p(1860) - col:p(1860)]])
    out = np.hstack([left, crop, right])
    # ceiling and floor bands of the new strips: stretch the painting's own edge bands
    for (a, b) in ((0, p(95)), (p(937), img.shape[0])):
        out[a:b, :ext] = cv2.resize(img[a:b, p(60):p(60) + ext], (ext, b - a))
        out[a:b, -ext:] = cv2.resize(img[a:b, p(1860) - ext:p(1860)], (ext, b - a))
    return out

def normal_map(img, k=1.6):
    g = cv2.cvtColor(cv2.resize(img, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA).astype(np.float32), cv2.COLOR_BGR2GRAY)
    d = g - cv2.GaussianBlur(g, (0, 0), 6)
    d = cv2.GaussianBlur(d, (0, 0), 1.2)
    gx = cv2.Sobel(d, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(d, cv2.CV_32F, 0, 1, ksize=3)
    n = np.dstack([np.ones_like(gx), gy * k, -gx * k]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)

def window_mask(img):
    """Painted black window glass (big, very dark regions in the upper part)."""
    small = cv2.resize(img, (img.shape[1] // 4, img.shape[0] // 4), interpolation=cv2.INTER_AREA)
    L = small @ np.array([0.114, 0.587, 0.299], np.float32)
    dark = (L < 0.045).astype(np.uint8)
    dark[int(small.shape[0] * 0.62):] = 0
    n, lab, st, _ = cv2.connectedComponentsWithStats(dark)
    m = np.zeros_like(dark)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] > 0.01 * dark.size: m[lab == i] = 1
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    m = cv2.erode(m, np.ones((3, 3), np.uint8))
    return ((1 - m) * 255).astype(np.uint8)

meta = {}
for name, (f, ext, win) in WALLS.items():
    src = os.path.join(SRC, f)
    im = cv2.imread(src, cv2.IMREAD_COLOR)
    if im is None: raise SystemExit('missing ' + src)
    pw = im.shape[1] / 2                         # width in 1920-plate px
    img = cv2.resize(im.astype(np.float32) / 255, (p(pw), p(1080)), interpolation=cv2.INTER_AREA)
    mask = window_mask(img) if win else None
    img = np.clip(flatten(img) * EXPOSURE, 0, 1)
    if ext: img = extend(img)
    cv2.imwrite(f'{OUT}/{name}.jpg', (img * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 86])
    cv2.imwrite(f'{OUT}/{name}_n.jpg', normal_map(img), [cv2.IMWRITE_JPEG_QUALITY, 85])
    if mask is not None: cv2.imwrite(f'{OUT}/{name}_mask.png', mask)
    meta[name] = {'pw': pw, 'ext': ext}
    print(name, img.shape[1], 'x', img.shape[0], '(ext)' if ext else '', '(windows)' if win else '')
json.dump(meta, open(f'{OUT}/plates.json', 'w'), indent=1)
