"""Draw the Power Labs logo in every size the frontend needs.

Run it again after changing the logo: python3 brand/make_icons.py
It needs only the standard library. The logo has only straight edges, so the
exact share of every pixel that a rectangle covers gives clean edges.
"""

import pathlib
import struct
import zlib

ROOT = pathlib.Path(__file__).parent.parent
APP = ROOT / "public/static/power-pilot"
LANDING_PAGE = ROOT / "landing-page/public/static/power-pilot"

GREEN = (0x1E, 0xA8, 0x51)
BLACK = (0, 0, 0)
GRAY = (0xA0, 0xA0, 0xA0)
WHITE = (255, 255, 255)

# The two shapes of logo.svg, as paths and as rectangles (x0, y0, x1, y1).
GREEN_PATH = "M175 87h448v365h-166v-136h32v-93H311v497H175z"
DARK_PATH = "M316 227h136v357h171v136H316z"
GREEN_RECTS = [
    (175, 87, 311, 720),
    (311, 87, 623, 223),
    (489, 223, 623, 316),
    (457, 316, 623, 452),
]
DARK_RECTS = [(316, 227, 452, 720), (452, 584, 623, 720)]
LEFT, TOP, RIGHT, BOTTOM = 175, 87, 623, 720


def coverage(pixel, start, end):
    """Return how much of one pixel lies between start and end."""
    return max(0.0, min(pixel + 1, end) - max(pixel, start))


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

    def logo(self, height, dark=BLACK, light=GREEN):
        """Draw the logo in the middle, `height` is a share of the image."""
        scale = height * self.height / (BOTTOM - TOP)
        off_x = self.width / 2 - (LEFT + RIGHT) / 2 * scale
        off_y = self.height / 2 - (TOP + BOTTOM) / 2 * scale
        for color, rects in ((light, GREEN_RECTS), (dark, DARK_RECTS)):
            shares = {}
            for x0, y0, x1, y1 in rects:
                x0, x1 = x0 * scale + off_x, x1 * scale + off_x
                y0, y1 = y0 * scale + off_y, y1 * scale + off_y
                for y in range(int(y0), min(self.height, int(y1) + 1)):
                    for x in range(int(x0), min(self.width, int(x1) + 1)):
                        share = coverage(x, x0, x1) * coverage(y, y0, y1)
                        shares[x, y] = shares.get((x, y), 0.0) + share
            for (x, y), share in shares.items():
                self._blend(x, y, color, min(1.0, share))
        return self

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
    """White rounded tile, so the black part shows on dark pages too."""
    return Image(size, size, WHITE, size * 0.18).logo(0.86 if size <= 48 else 0.74)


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
    write(icons / "favicon-apple-180x180.png", Image(180, 180, WHITE).logo(0.68).png())
    for size in (48, 72, 96, 128, 192, 384, 512):
        write(
            icons / f"maskable_icon-{size}x{size}.png",
            Image(size, size, WHITE).logo(0.58).png(),
        )
    for width, height in ((70, 70), (150, 150), (310, 150), (310, 310)):
        write(
            icons / f"tile-win-{width}x{height}.png",
            Image(width, height, WHITE).logo(0.66).png(),
        )
    favicon_ico = ico([favicon(16), favicon(32), favicon(48)])
    write(icons / "favicon.ico", favicon_ico)
    write(LANDING_PAGE / "icons/favicon.ico", favicon_ico)
    write(LANDING_PAGE / "icons/favicon-192x192.png", favicon(192).png())
    write(
        icons / "mask-icon.svg",
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="50 50 700 700">'
        f'<path d="{GREEN_PATH}{DARK_PATH}"/></svg>\n',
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
    # Start screen, before the theme is known: follow the system setting.
    write(
        APP / "images/home-assistant-logo-loading.svg",
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="50 50 700 700" role="presentation">\n'
        "  <style>\n"
        "    .bar { animation: pulse 1600ms ease-in-out infinite; }\n"
        "    @keyframes pulse { 50% { opacity: .45; } }\n"
        "    @media (prefers-color-scheme: dark) { .bar { fill: #a0a0a0; } }\n"
        "    @media (prefers-reduced-motion: reduce) { .bar { animation: none; } }\n"
        "  </style>\n"
        f'  <path fill="#1ea851" d="{GREEN_PATH}"/>\n'
        f'  <path class="bar" d="{DARK_PATH}"/>\n'
        "</svg>\n",
    )
    # Push notifications of a browser. Android uses only the shape.
    write(
        APP / "images/notification-badge.png",
        Image(96, 96).logo(0.92, WHITE, WHITE).png(),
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
            Image(120, 144).logo(0.7, GRAY).png(),
        )


if __name__ == "__main__":
    main()
