"""Bake the two public elevation tiles and the Caspian shoreline into the offline game.

Run from the repository root, after fetching the three inputs in docs/geography.md.
Only Python's standard library is required. All coordinates use EPSG:4326.
"""
import base64
import gzip
import math
import struct
import zipfile
from pathlib import Path

TILES = Path("tmp")
RADIUS = 2000
SIZE = 321
WEST = 160
WIDTH = SIZE + WEST
LONGITUDE, LATITUDE = 49.962, 40.424
EAST, NORTH = 4235, 5550


def read_coast():
    with zipfile.ZipFile(TILES / "ne-coast.zip") as f:
        data = f.read("ne_10m_coastline.shp")
    cursor = 100
    while cursor < len(data):
        _, size = struct.unpack_from(">ii", data, cursor)
        start = cursor + 8
        cursor = start + size * 2
        if struct.unpack_from("<i", data, start)[0] != 3:
            continue
        west, south, east, north, n, m = struct.unpack_from("<4d2i", data, start + 4)
        if west > 50.5 or east < 49.5 or south > 40.8 or north < 40.04:
            continue
        parts = [*struct.unpack_from(f"<{n}i", data, start + 44), m]
        points = list(struct.iter_unpack("<2d", data[start + 44 + 4 * n:cursor]))
        for a, b in zip(parts, parts[1:]):
            line = [(lon, lat) for lon, lat in points[a:b]
                    if 49.43 < lon < 50.65 and 40.04 < lat < 40.8]
            if line:
                yield line


def shorelines():
    coast, pirallahi = sorted(read_coast(), key=len, reverse=True)[:2]
    assert len(coast) == 89 and len(pirallahi) == 15
    # Natural Earth is generalised. Recover the thin sand bar on the eastern tip
    # and the inner arc of the bay at the finer scale of the game.
    coast[70:73] = [(49.8934, 40.3690), (49.8775, 40.3721), (49.8586, 40.3704),
                    (49.8451, 40.3642), (49.8428, 40.3578), (49.8359, 40.3501),
                    (49.8403, 40.3378)]
    coast[44:53] = [(50.3665, 40.346), (50.3710, 40.3240), (50.3690, 40.306),
                    (50.3708, 40.2826), (50.3777, 40.2744), (50.3860, 40.2557),
                    (50.3911, 40.2350), (50.3879, 40.2211), (50.3822, 40.2350),
                    (50.3771, 40.2510), (50.3652, 40.269), (50.3585, 40.285),
                    (50.355, 40.303), (50.3422, 40.323), (50.322, 40.334),
                    (50.303, 40.340), (50.2737, 40.3273)]
    coast.extend([(48.86, 39.92), (48.86, 40.98), coast[0]])
    for points in (coast, pirallahi):
        yield [((lon - LONGITUDE) * EAST, (LATITUDE - lat) * NORTH) for lon, lat in points]


def distances(x, z, edges):
    # Even-odd horizontal ray test and distance to the nearest segment.
    inside = False
    best = 254 * 254
    for x0, z0, dx, dz, inv in edges:
        if (z0 > z) != (z0 + dz > z) and x < x0 + (z - z0) * dx / dz:
            inside = not inside
        a, b = x - x0, z - z0
        t = min(1, max(0, (a * dx + b * dz) * inv))
        best = min(best, (a - t * dx) ** 2 + (b - t * dz) ** 2)
    return 128 + round((0.5 if inside else -0.5) * math.sqrt(best))


def elevation(lon, lat, data):
    col = round((lon % 1) * 3600)
    row = round((41 - lat) * 3600)
    tile = data[math.floor(lon)]
    # Nine-point low pass removes isolated radar returns and modern buildings.
    samples = [struct.unpack_from(">h", tile, ((row + j) * 3601 + col + i) * 2)[0]
               for i in (-2, 0, 2) for j in (-2, 0, 2) if 0 <= col + i <= 3600]
    return max(0, min(255, round((sum(samples) / len(samples) + 28) / 2)))


def bake():
    data = {i: gzip.decompress((TILES / f"N40E0{i}.hgt.gz").read_bytes()) for i in (49, 50)}
    assert all(len(t) == 3601 * 3601 * 2 for t in data.values())
    edges = []
    for polygon in shorelines():
        for (x, z), (u, v) in zip(polygon, polygon[1:]):
            if (x, z) != (u, v):
                edges.append((x, z, u - x, v - z, 1 / ((u - x) ** 2 + (v - z) ** 2)))
    buf = bytearray()
    axis = [i * 2 * RADIUS / (SIZE - 1) - RADIUS for i in range(SIZE)]
    west_axis = [i * 2 * RADIUS / (SIZE - 1) - RADIUS for i in range(-WEST, 0)] + axis
    for z in axis:
        visible = [e for e in edges if min(e[1], e[1] + e[3]) - 255 <= z <= max(e[1], e[1] + e[3]) + 255]
        for x in west_axis:
            buf.extend((distances(x, z, visible), elevation(LONGITUDE + x / EAST, LATITUDE - z / NORTH, data)))
    # The game compresses 80 km into four. A 25 m Gaussian (world units)
    # eliminates needle-like relief from single modern radar returns.
    weights = (1, 4, 6, 4, 1)
    for _ in range(3):
        for axis_offset, length in ((1, WIDTH), (WIDTH, SIZE)):
            before = bytes(buf)
            for i in range(WIDTH * SIZE):
                p = i % WIDTH if axis_offset == 1 else i // WIDTH
                total = sum(w * before[(i + (max(0, min(length - 1, p + t - 2)) - p) * axis_offset) * 2 + 1]
                            for t, w in enumerate(weights))
                buf[2 * i + 1] = round(total / 16)
    out = Path("src/geography/relief.ts")
    out.parent.mkdir(exist_ok=True)
    with out.open("w", encoding="utf8", newline="\n") as f:
        f.write("// Generated by tools/relief.py. Natural Earth and Mapzen Terrain Tiles, see docs/geography.md.\n")
        f.write(f"export const gridSize = {SIZE}\nexport const westColumns = {WEST}\n")
        f.write("// prettier-ignore\nexport const relief = atob([\n")
        encoded = base64.b64encode(buf).decode("ascii")
        for n in range(0, len(encoded), 112):
            f.write("  '" + encoded[n:n + 112] + "',\n")
        f.write("].join(''))\n")


if __name__ == "__main__":
    bake()
