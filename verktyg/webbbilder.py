# Gör webbbilder av renderingarna i mappen render/: ljusare filter, mjuk skugga, WebP i två storlekar,
# och sparar måttlinjernas punkter i data/bilder.json.
# Kräver:  pip install pillow numpy     Kör från repots rot:  python verktyg/webbbilder.py
import json, glob, os
import numpy as np
from PIL import Image
os.makedirs('assets/filter', exist_ok=True)
B = json.load(open('data/bilder.json')) if os.path.exists('data/bilder.json') else {}
mjuk = lambda t: (lambda c: c * c * (3 - 2 * c))(np.clip(t, 0, 1))
for p in sorted(glob.glob('render/*.png')):
    namn = os.path.basename(p)[:-4]
    ut = 'nibe-s735' if namn == 'nibe-s735-solo' else namn  # S735 säljs med ett filter per leverans
    a = np.asarray(Image.open(p).convert('RGBA')).astype(np.float32).copy(); h, w = a.shape[:2]
    x = np.minimum(np.arange(w), np.arange(w)[::-1]) / (w * .24); y = np.minimum(np.arange(h), np.arange(h)[::-1]) / (h * .2)
    f = mjuk(y)[:, None] * mjuk(x)[None, :]; al = a[..., 3] / 255; fast = np.clip((al - .75) / .2, 0, 1)
    a[..., 3] = 255 * al * (fast + (1 - fast) * f * .92)
    ljus = 255 * np.clip(a[..., :3] / 255 * 1.09, 0, 1) ** .93
    a[..., :3] = a[..., :3] * (1 - fast[..., None]) + ljus * fast[..., None]
    im = Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA')
    im.resize((1400, 1120), Image.LANCZOS).save(f'assets/filter/{ut}.webp', quality=82, method=6, alpha_quality=100)
    im.resize((800, 640), Image.LANCZOS).save(f'assets/filter/{ut}-800.webp', quality=80, method=6, alpha_quality=100)
    if os.path.exists(p[:-4] + '.json'): B[ut] = json.load(open(p[:-4] + '.json'))
    print('klar:', ut)
json.dump(B, open('data/bilder.json', 'w'), indent=1)
