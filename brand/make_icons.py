"""Draw the Power Labs logo in every size the frontend needs.

Run it again after changing the logo: python3 brand/make_icons.py
It needs only the standard library.

Change these by hand, they have the logo or its color in the code:
src/components/ha-logo-svg.ts, src/resources/home-assistant-logo-svg.ts and the
mask-icon in src/html/index.html.template.

A browser keeps an image for a month, so it can show the old logo that long.

Core has icons too. To draw those, give the folder of that repository:
python3 brand/make_icons.py ../power-pilot-core
"""

import math
import pathlib
import struct
import sys
import zlib

ROOT = pathlib.Path(__file__).parent.parent
APP = ROOT / "public/static/power-pilot"
LANDING_PAGE = ROOT / "landing-page/public/static/power-pilot"

# Both are clear on white and on dark, so there is one logo for both.
TEAL = (0x04, 0xA6, 0x95)
PURPLE = (0x8F, 0x57, 0xE4)
WHITE = (255, 255, 255)


def css(color):
    """Return a color the way a browser wants it."""
    return "#{:02x}{:02x}{:02x}".format(*color)


def letters(size, stroke, bar, gap, corner, elbow, over=0.0):
    """Return the corners of the P and the L, as (x, y, radius).

    The logo is a square of `size`. `stroke` is the width of the vertical parts,
    `bar` the height of the horizontal ones, and `gap` the space between the P and
    the L. `corner` rounds the P at the top left, `elbow` the L outside and inside.
    `over` lets the round side of the P stick out, so it looks as wide as the L.
    """
    middle = stroke + gap
    top = bar + gap
    bowl = top + bar
    right = size + over
    inside = right - stroke
    end = middle + stroke + gap
    letter_p = [
        (0, 0, corner),
        (right, 0, bowl / 2),
        (right, bowl, bowl / 2),
        (end, bowl, 0),
        (end, top, 0),
        (inside, top, gap / 2),
        (inside, bar, gap / 2),
        (stroke, bar, 0),
        (stroke, size, 0),
        (0, size, 0),
    ]
    letter_l = [
        (middle, top, 0),
        (middle + stroke, top, 0),
        (middle + stroke, size - bar, elbow[1]),
        (size, size - bar, 0),
        (size, size, 0),
        (middle, size, elbow[0]),
    ]
    return letter_p, letter_l


# The drawing in logo.svg: a grid of 9 by 9, where a stroke is 2 and the gap is 1.
# The horizontal parts are a little thinner, otherwise they look thicker.
LOGO_SIZE = 432
LOGO = letters(LOGO_SIZE, 96, 93.12, 48, 48, (120, 24), over=3.36)
VIEW_BOX = "0 0 512 512"
MARGIN = 40

# Small icons on whole pixels, otherwise the gap becomes a blur:
# the size of the logo, the place of its corner, and the letters.
SMALL = {
    16: (1, letters(14, 3, 3, 1, 1.5, (3, 0))),
    32: (2, letters(27, 6, 6, 3, 3, (7.5, 1.5))),
    48: (1, letters(45, 10, 10, 5, 5, (12.5, 2.5))),
}


def curves(corners):
    """Return for every corner where its curve starts and ends."""
    result = []
    for i, (x, y, radius) in enumerate(corners):
        points = []
        for other in (corners[i - 1], corners[(i + 1) % len(corners)]):
            distance = math.dist((x, y), other[:2])
            points.append(
                (
                    x + (other[0] - x) / distance * radius,
                    y + (other[1] - y) / distance * radius,
                )
            )
        result.append((*points, radius))
    return result


def path(corners, offset=0.0):
    """Return the shape as the path of an SVG."""

    def number(value):
        return f"{value + offset:.2f}".rstrip("0").rstrip(".")

    result = ""
    last = None
    around = curves(corners)
    for i, (start, end, radius) in enumerate(around):
        if last is None or math.dist(start, last) > 0.001:
            result += f"{'L' if result else 'M'}{number(start[0])} {number(start[1])}"
        if radius:
            before, (x, y, _), after = (
                corners[i - 1],
                corners[i],
                corners[(i + 1) % len(corners)],
            )
            turn = (x - before[0]) * (after[1] - y) - (y - before[1]) * (after[0] - x)
            size = f"{radius:.2f}".rstrip("0").rstrip(".")
            result += (
                f"A{size} {size} 0 0 {int(turn > 0)} {number(end[0])} {number(end[1])}"
            )
        last = end
    return result + "Z"


def outline(corners, scale, off_x, off_y):
    """Return the shape as a polygon in pixels, with enough points for a curve."""
    result = []
    for (x, y, radius), (start, end, _) in zip(corners, curves(corners), strict=True):
        # The corner of a square around a quarter circle is opposite its center
        center = (start[0] + end[0] - x, start[1] + end[1] - y)
        steps = max(1, math.ceil(math.sqrt(radius * scale) * 6)) if radius else 0
        for step in range(steps + 1):
            angle = math.pi / 2 * step / max(1, steps)
            near, far = math.cos(angle), math.sin(angle)
            result.append(
                tuple(
                    (
                        center[axis]
                        + (start[axis] - center[axis]) * near
                        + (end[axis] - center[axis]) * far
                    )
                    * scale
                    + offset
                    for axis, offset in ((0, off_x), (1, off_y))
                )
            )
    return result


def coverage(polygon, width, height, rows=32):
    """Return how much of every pixel the polygon covers, from 0 to 1.

    It cuts every row of pixels in thin rows. In a thin row, the share of a pixel
    between two edges is exact.
    """
    shares = {}
    edges = [
        (*sorted((a, b), key=lambda point: point[1]),)
        for a, b in zip(polygon, polygon[1:] + polygon[:1], strict=True)
        if a[1] != b[1]
    ]
    for y in range(height):
        near = [edge for edge in edges if edge[0][1] < y + 1 and edge[1][1] > y]
        for row in range(rows if near else 0):
            line = y + (row + 0.5) / rows
            crossings = sorted(
                a[0] + (line - a[1]) / (b[1] - a[1]) * (b[0] - a[0])
                for a, b in near
                if a[1] <= line < b[1]
            )
            for start, end in zip(crossings[::2], crossings[1::2], strict=True):
                for x in range(max(0, int(start)), min(width, math.ceil(end))):
                    share = min(x + 1, end) - max(x, start)
                    shares[x, y] = shares.get((x, y), 0.0) + share / rows
    return shares


class Image:
    """A small RGBA image."""

    def __init__(self, width, height, background=None, radius=0.0):
        self.width = width
        self.height = height
        self.pixels = [[(0, 0, 0, 0.0)] * width for _ in range(height)]
        if background:
            self._tile(background, radius)

    def _blend(self, x, y, color, alpha):
        if alpha <= 0:
            return
        red, green, blue, below = self.pixels[y][x]
        total = alpha + below * (1 - alpha)
        mixed = [
            (new * alpha + old * below * (1 - alpha)) / total
            for new, old in zip(color, (red, green, blue), strict=True)
        ]
        self.pixels[y][x] = (*mixed, total)

    def _tile(self, color, radius):
        """Fill the image with a rounded tile."""
        samples = 8
        for y in range(self.height):
            for x in range(self.width):
                near_x = min(x, self.width - 1 - x)
                near_y = min(y, self.height - 1 - y)
                if near_x >= radius or near_y >= radius:
                    self._blend(x, y, color, 1.0)
                    continue
                inside = 0
                for i in range(samples):
                    for j in range(samples):
                        dx = radius - (near_x + (i + 0.5) / samples)
                        dy = radius - (near_y + (j + 0.5) / samples)
                        inside += (
                            dx <= 0 or dy <= 0 or dx * dx + dy * dy <= radius * radius
                        )
                self._blend(x, y, color, inside / samples**2)

    def draw(self, shapes, scale, off_x, off_y, colors):
        """Draw the P and the L."""
        for corners, color in zip(shapes, colors, strict=True):
            polygon = outline(corners, scale, off_x, off_y)
            for (x, y), share in coverage(polygon, self.width, self.height).items():
                self._blend(x, y, color, min(1.0, share))
        return self

    def logo(self, height, colors=(TEAL, PURPLE)):
        """Draw the logo in the middle, `height` is a share of the image."""
        size = height * self.height
        return self.draw(
            LOGO,
            size / LOGO_SIZE,
            (self.width - size) / 2,
            (self.height - size) / 2,
            colors,
        )

    def png(self):
        """Return the image as PNG."""
        rows = b"".join(
            b"\0"
            + bytes(
                round(value)
                for red, green, blue, alpha in row
                for value in (red, green, blue, alpha * 255)
            )
            for row in self.pixels
        )

        def chunk(kind, data):
            body = kind + data
            return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

        header = struct.pack(">IIBBBBB", self.width, self.height, 8, 6, 0, 0, 0)
        return (
            b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", header)
            + chunk(b"IDAT", zlib.compress(rows, 9))
            + chunk(b"IEND", b"")
        )


def favicon(size):
    """The small ones are only the logo, the others are on a white rounded tile."""
    if size in SMALL:
        place, shapes = SMALL[size]
        return Image(size, size).draw(shapes, 1, place, place, (TEAL, PURPLE))
    return Image(size, size, WHITE, size * 0.18).logo(0.62)


def ico(images):
    """Return a .ico file that holds PNG images."""
    offset = 6 + 16 * len(images)
    entries = body = b""
    for image in images:
        data = image.png()
        entries += struct.pack(
            "<BBBBHHII", image.width % 256, image.height % 256, 0, 0, 1, 32, len(data), offset
        )
        body += data
        offset += len(data)
    return struct.pack("<HHH", 0, 1, len(images)) + entries + body


def write(path, data):
    """Write one file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data if isinstance(data, bytes) else data.encode())


def main():
    """Write all images."""
    icons = APP / "icons"
    for size in (16, 32, 192, 384, 512, 1024):
        write(icons / f"favicon-{size}x{size}.png", favicon(size).png())
    # iOS and Android cut out their own shape, so these fill the whole square.
    # Android may hide everything outside the middle circle (80% wide).
    write(icons / "favicon-apple-180x180.png", Image(180, 180, WHITE).logo(0.6).png())
    for size in (48, 72, 96, 128, 192, 384, 512):
        write(
            icons / f"maskable_icon-{size}x{size}.png",
            Image(size, size, WHITE).logo(0.52).png(),
        )
    for width, height in ((70, 70), (150, 150), (310, 150), (310, 310)):
        write(
            icons / f"tile-win-{width}x{height}.png",
            Image(width, height, WHITE).logo(0.6).png(),
        )
    favicon_ico = ico([favicon(16), favicon(32), favicon(48)])
    write(icons / "favicon.ico", favicon_ico)
    write(LANDING_PAGE / "icons/favicon.ico", favicon_ico)
    write(LANDING_PAGE / "icons/favicon-192x192.png", favicon(192).png())
    letter_p, letter_l = (path(corners, MARGIN) for corners in LOGO)
    write(
        icons / "mask-icon.svg",
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{VIEW_BOX}">'
        f'<path d="{letter_p}{letter_l}"/></svg>\n',
    )
    write(
        icons / "browserconfig.xml",
        '<?xml version="1.0" encoding="utf-8"?>\n<browserconfig>\n'
        "  <msapplication>\n    <tile>\n"
        '      <square70x70logo src="/static/power-pilot/icons/tile-win-70x70.png"/>\n'
        '      <square150x150logo src="/static/power-pilot/icons/tile-win-150x150.png"/>\n'
        '      <wide310x150logo src="/static/power-pilot/icons/tile-win-310x150.png"/>\n'
        '      <square310x310logo src="/static/power-pilot/icons/tile-win-310x310.png"/>\n'
        "      <TileColor>#ffffff</TileColor>\n"
        "    </tile>\n  </msapplication>\n</browserconfig>\n",
    )
    # Start screen, before the theme is known.
    write(
        APP / "images/home-assistant-logo-loading.svg",
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{VIEW_BOX}" role="presentation">\n'
        "  <style>\n"
        "    .l { animation: pulse 1600ms ease-in-out infinite; }\n"
        "    @keyframes pulse { 50% { opacity: .45; } }\n"
        "    @media (prefers-reduced-motion: reduce) { .l { animation: none; } }\n"
        "  </style>\n"
        f'  <path fill="{css(TEAL)}" d="{letter_p}"/>\n'
        f'  <path class="l" fill="{css(PURPLE)}" d="{letter_l}"/>\n'
        "</svg>\n",
    )
    # Push notifications of a browser. Android uses only the shape.
    write(
        APP / "images/notification-badge.png",
        Image(96, 96).logo(0.84, (WHITE, WHITE)).png(),
    )
    # Upstream's mascot in the voice assistant setup.
    for name in (
        "area",
        "change-wake-word",
        "error",
        "great-job",
        "heart",
        "hi",
        "ok-nabu",
        "sleep",
        "update",
    ):
        write(
            APP / f"images/voice-assistant/{name}.png",
            Image(120, 144).logo(0.6).png(),
        )


def core_icons(core):
    """Write the images that Core shows for itself. Dark mode has its own name."""
    if not (core / "overlay/power_pilot").is_dir():
        sys.exit(f"{core} is not the folder of power-pilot-core")
    for size, name in ((256, "icon.png"), (512, "icon@2x.png")):
        image = Image(size, size).logo(0.9).png()
        write(core / "overlay/power_pilot/brand" / name, image)
        write(core / "overlay/power_pilot/brand" / f"dark_{name}", image)


if __name__ == "__main__":
    main()
    if len(sys.argv) > 1:
        core_icons(pathlib.Path(sys.argv[1]))
