# Cut flat surfaces out of a wall plate, even out baked lighting, and build a
# matching normal map. Usage: python3 extract.py <plate.png> <out_dir>
import sys, cv2, numpy as np
plate, out = sys.argv[1], sys.argv[2]
img = cv2.imread(plate, cv2.IMREAD_COLOR).astype(np.float32) / 255.0

# name: (x0, y0, x1, y1, mirror, flatten_sigma_fraction)
REGIONS = {
    'cryo2_door':       (722, 203, 1198, 930, False, 0.18),
    'cryo2_panel':      (1330, 203, 1795, 832, False, 0.22),
    'cryo2_panel_m':    (1330, 203, 1795, 832, True, 0.22),
    'cryo2_reader':     (1203, 533, 1237, 640, False, 0.0),
}
TARGET = 0.34   # target median brightness (linear-ish 0..1 in sRGB space)

def srgb_to_lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def lin_to_srgb(c): return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(np.clip(c, 0, None), 1 / 2.4) - 0.055)

for name, (x0, y0, x1, y1, mirror, sig) in REGIONS.items():
    crop = img[y0:y1, x0:x1].copy()
    if mirror: crop = crop[:, ::-1]
    lin = srgb_to_lin(crop)
    L = lin @ np.array([0.0722, 0.7152, 0.2126], np.float32)     # BGR luminance
    if sig > 0:
        s = sig * min(L.shape)
        low = cv2.GaussianBlur(L, (0, 0), s) + 1e-4
        gain = np.clip((np.median(low) / low) ** 0.85, 0.5, 3.0)  # even out light pools
        lin = lin * gain[..., None]
    out_srgb = lin_to_srgb(lin)
    med = np.median(out_srgb @ np.array([0.0722, 0.7152, 0.2126], np.float32))
    out_srgb = np.clip(out_srgb * (TARGET / med), 0, 1)
    # upscale 2x (Lanczos) so close-ups filter more smoothly
    h, w = out_srgb.shape[:2]
    big = cv2.resize(out_srgb, (w * 2, h * 2), interpolation=cv2.INTER_LANCZOS4)
    cv2.imwrite(f'{out}/{name}.jpg', np.clip(big * 255, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 90])
    # normal map from fine detail only (OpenGL convention, green = up)
    g = cv2.cvtColor(np.clip(big, 0, 1).astype(np.float32), cv2.COLOR_BGR2GRAY)
    detail = g - cv2.GaussianBlur(g, (0, 0), 6)
    detail = cv2.GaussianBlur(detail, (0, 0), 1.4)
    gx = cv2.Sobel(detail, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(detail, cv2.CV_32F, 0, 1, ksize=3)
    k = 1.6
    n = np.dstack([np.ones_like(gx), gy * k, -gx * k])          # B, G, R  ->  z, y, x
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    cv2.imwrite(f'{out}/{name}_n.jpg', ((n * 0.5 + 0.5) * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 90])
    print(name, big.shape[1], 'x', big.shape[0])
