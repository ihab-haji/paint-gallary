"""Kitty Chase: cloud shapes and the light of the sky, from a CC0 sky scan (Poly Haven, kloofendal_48d_partly_cloudy_puresky).
  <python with numpy> make_sky.py <in.hdr> <out dir>
clouds.png  2048 x 512, the upper half of the sky (top row = straight up): R = how sunlit the cloud is, G = how much cloud there is. The game colours it.
env.bin     128 x 64 RGBE: the light the town is lit and reflected by; the sun itself is taken out (the game has its own), the ground is warm stone."""
import sys, os, struct, zlib
import numpy as np
buf = open(sys.argv[1], 'rb').read()
i = buf.index(b'\n\n') + 2
j = buf.index(b'\n', i)
t = buf[i:j].split()
H, W = int(t[1]), int(t[3])
p = j + 1
img = np.zeros((H, W, 4), np.uint8)
for y in range(H):
    p += 4
    for c in range(4):
        x = 0
        while x < W:
            n = buf[p]
            if n > 128:
                img[y, x:x + n - 128, c] = buf[p + 1]
                x += n - 128
                p += 2
            else:
                img[y, x:x + n, c] = np.frombuffer(buf, np.uint8, n, p + 1)
                x += n
                p += 1 + n
f = img[..., :3].astype(np.float32) * np.exp2(img[..., 3:4].astype(np.float32) - 136)
lum = f @ np.array([0.2126, 0.7152, 0.0722], np.float32)
sy, sx = np.unravel_index(lum.argmax(), lum.shape)
f = np.roll(f, W // 2 - sx, 1)          # the sun in the middle column
print('sun height', 90 - sy / H * 180, 'median', np.median(lum[:H // 2]))
up = f[:H // 2].reshape(H // 4, 2, W // 2, 2, 3).mean((1, 3))          # 1024 x 2048
r, g, b = up[..., 0], up[..., 1], up[..., 2]
ratio = r / np.maximum(b, 1e-4)
med = np.median(ratio)
a = np.clip((ratio - 0.52) / (0.86 - 0.52), 0, 1)
a = a * a * (3 - 2 * a)
l = 0.2126 * r + 0.7152 * g + 0.0722 * b
lo, hi = np.percentile(l[a > 0.6], [4, 92]) if (a > 0.6).any() else (0.2, 1)
s = np.clip((l - lo) / (hi - lo), 0, 1) ** 0.8
yy, xx = np.mgrid[0:up.shape[0], 0:up.shape[1]]
h_, w_ = up.shape[:2]
d = np.hypot((xx - w_ / 2) / w_ * 360 * np.cos(np.radians(90 - yy / h_ * 90)), (yy / h_ * 90) - sy / H * 180)
a *= np.clip((d - 7) / 9, 0, 1)          # no baked sun
print('cloud cover', a.mean(), 'ratio median', med, up.shape)
out = np.dstack([s, a, np.zeros_like(a)])


def png(path, arr):
    arr = np.clip(arr * 255 + 0.5, 0, 255).astype(np.uint8)
    raw = b''.join(b'\0' + row.tobytes() for row in arr)
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', arr.shape[1], arr.shape[0], 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw, 6)) + ch(b'IEND', b''))


png(sys.argv[2] + '/clouds.png', out)
e = np.minimum(f, 5.0 * np.median(lum[:H // 2])).reshape(64, H // 64, 128, W // 128, 3).mean((1, 3))
e /= (e[:32] @ np.array([0.2126, 0.7152, 0.0722])).mean()          # the sky's mean brightness is 1
grey = (e @ np.array([0.2126, 0.7152, 0.0722]))[..., None]
e = grey + (e - grey) * 0.8
for y in range(32, 64):          # light thrown back up by sunlit paving
    q = min(1, (y - 31) / 5)
    e[y] = e[y] * (1 - q) + np.array([0.60, 0.50, 0.385]) * q
m = e.max(2)
ex = np.ceil(np.log2(np.maximum(m, 1e-6)))
o = np.zeros((64, 128, 4), np.uint8)
o[..., :3] = np.clip(e / np.exp2(ex)[..., None] * 255, 0, 255)
o[..., 3] = ex + 128
open(sys.argv[2] + '/env.bin', 'wb').write(o.tobytes())
