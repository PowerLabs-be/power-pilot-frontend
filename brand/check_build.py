"""Fail the build when the result is empty, English only or not fully rebranded.

    python3 brand/check_build.py dist/home_assistant_frontend-*.whl \
        dist/home_assistant_frontend_landingpage-*.tar.gz

It reads the finished files, not the build folder, and needs only the standard
library. The rules come from brand/rules.json and brand/own-texts.json, the same
files the build uses.
"""

import json
import pathlib
import re
import sys
import tarfile
import zipfile

HERE = pathlib.Path(__file__).resolve().parent
RULES = json.loads((HERE / "rules.json").read_text("utf-8"))
KEEP = {key for keys in RULES["keep"].values() for key in keys}
KEEP_FIRST = {key for keys in RULES["keepFirst"].values() for key in keys}
OWN_TEXTS = json.loads((HERE / "own-texts.json").read_text("utf-8"))

CLOUD_IN_TEXT = re.compile(
    r"Nabu[ \u00a0-]?Casa|Home[ \u00a0-]Assistant[ \u00a0-](?:Link|Cloud)", re.I
)
# Bundles may break a sentence over lines, or write a space as an escape.
_GAP = r"(?:\s|\\n|\\xa0|\\u00a0|&nbsp;)+"
CLOUD_IN_CODE = re.compile(
    rf"Home{_GAP}Assistant{_GAP}(?:Link|Cloud)|Nabu{_GAP}Casa", re.I
)
NAME_IN_CODE = re.compile(rf"Home{_GAP}Assistant")
NAME_IN_TEXT = re.compile(
    r"Home[ \u00a0-]Assis\w*|home[ \u00a0][Aa]ssis\w*|\bHomeassistant\b"
)
PRODUCT = re.compile(
    rf"Home[ \u00a0-]Assistant[ \u00a0-](?:{RULES['productNames']})", re.A
)
# "d'Home Assistant" can not become "d'Power Pilot". The build makes "de" of it,
# but Italian says "di", and "l'" becomes something else in every language.
WRONG_WORD = re.compile(r"\w['’]+Power[ \u00a0-]Pilot")
WRONG_WORD_ITALIAN = re.compile(r"\bde Power[ \u00a0-]Pilot", re.I)
OWN_CLOUD = re.compile(r"Power[ \u00a0-]Pilot[ \u00a0-](?:Link|Cloud)\b", re.I)
KEY_REFERENCE = re.compile(r"\[%key:([^%]+)%\]")
BUILT_TRANSLATION = re.compile(
    r"static/translations/(?:.+/)?([A-Za-z0-9-]+)-[0-9a-f]{32}\.json"
)
REMOVED_LOGOS = re.compile(
    r"static/(?:icons/(?:logo_)?ohf\.svg"
    r"|images/(?:logo_nabu_casa|ohf-badge|open-home-foundation))"
)
# Home Assistant's blue: its palette, and the places where it is written out. Not
# blue: a value that only counts without a theme, and the light blue that a user
# can pick.
BLUE = re.compile(
    r"(?<!--light-blue-color:)(?<!--light-blue-color: )"
    r"(?P<fallback>var\(--[\w-]+,\s*|[\"']--[\w-]+[\"'],\s*\[?[\"']?)?"
    r"(?:#(?:001721|002e3e|004156|006787|009ac7|18bcf2|37c8fd|7bd4fb|b9e6fc|dff3fc"
    r"|eff9fe|0288d1|016194|b3e5fc|44739e|00afff|03a9f4)(?:[0-9a-f]{2})?\b"
    r"|\b(?:0,\s?154,\s?199|3,\s?16[89],\s?244)\b)",
    re.I,
)
# The QR codes of the official phone app, with its logo
BLUE_IMAGES = re.compile(r"static/images/qr-(?:app|play)store\.svg")


def flatten(tree, prefix=""):
    """Yield (key, text) for every text in a nested translation file."""
    for key, value in tree.items():
        if isinstance(value, dict):
            yield from flatten(value, f"{prefix}{key}.")
        else:
            yield prefix + key, value


ENGLISH = dict(
    flatten(json.loads((HERE / "../src/translations/en.json").read_text("utf-8")))
)
ENGLISH = {
    key: KEY_REFERENCE.sub(lambda m: ENGLISH[m[1].replace("::", ".")], text)
    for key, text in ENGLISH.items()
}
# A text is about the cloud service when its English source says so. Looking at
# the translation is not enough: Turkish translates the name of the service.
CLOUD_KEYS = {k for k, v in ENGLISH.items() if CLOUD_IN_TEXT.search(v)} - KEEP


class Check:
    """Collects the errors of one file."""

    def __init__(self, title, files):
        self.title = title
        self.files = files
        self.errors = []

    def need(self, ok, message):
        """Remember the message when the check fails."""
        if not ok:
            self.errors.append(message)

    def translations(self, prefix=""):
        """Check every text of every language and return them per language."""
        languages = {}
        wrong = {}
        for name, data in self.files.items():
            if not (match := BUILT_TRANSLATION.fullmatch(name)):
                continue
            language = match[1]
            texts = json.loads(data)
            languages.setdefault(language, {}).update(texts)
            for key, text in texts.items():
                if problem := text_problem(prefix + key, text, language):
                    wrong.setdefault(problem, []).append(f"{language} {key}")
        for problem, places in wrong.items():
            self.need(False, f"{len(places)} texts: {problem}, e.g. {places[:3]}")
        self.need(len(languages) >= 60, f"only {len(languages)} languages")
        english = languages.get("en", {})
        expected = {
            key[len(prefix) :]
            for key in ENGLISH
            if key.startswith(prefix)
            and (prefix or not key.startswith("landing-page."))
        }
        missing = expected - english.keys()
        self.need(not missing, f"{len(missing)} texts missing: {sorted(missing)[:3]}")
        for language in ("nl", "fr", "de"):
            texts = languages.get(language, {})
            same = sum(texts.get(key) == text for key, text in english.items())
            share = same / max(len(english), 1)
            self.need(texts and share < 0.5, f"{language} is {share:.0%} English")

    def code(self):
        """Look for names that are written in the code instead of translated."""
        found = {}
        scanned = 0
        for name, data in self.files.items():
            if not name.endswith((".js", ".html")):
                continue
            scanned += 1
            code = data.decode("utf-8", "replace")
            for pattern, exceptions in (
                (CLOUD_IN_CODE, RULES["hardwareManufacturerInCode"]),
                (NAME_IN_CODE, RULES["nameInCode"]),
            ):
                allowed = [
                    match.span()
                    for exception in exceptions
                    for match in re.finditer(exception, code)
                ]
                for match in pattern.finditer(code):
                    start, end = match.span()
                    if not any(a <= start and end <= b for a, b in allowed):
                        context = " ".join(code[max(0, start - 40) : end + 40].split())
                        found.setdefault(context, set()).add(name)
        self.need(scanned > 0, "no code found")
        for context, names in sorted(found.items()):
            self.need(False, f"name in code: {context!r} in {sorted(names)[:2]}")
        self.need(
            not found,
            "What to do with a name in code: our own product? Use PRODUCT_NAME from "
            "src/util/brand.ts. The cloud service? Remove it. A name that must stay? "
            "Add it to nameInCode in brand/rules.json",
        )

    def colors(self):
        """Look for the blue of Home Assistant in the code and the drawings."""
        found = {}
        for name, data in self.files.items():
            if name.endswith((".js", ".html", ".css", ".svg")) and not (
                BLUE_IMAGES.fullmatch(name)
            ):
                for match in BLUE.finditer(data.decode("utf-8", "replace")):
                    if not match["fallback"]:
                        found.setdefault(match[0].lower(), set()).add(name)
        for color, names in sorted(found.items()):
            self.need(
                False,
                f"{color} is the blue of Home Assistant, in {sorted(names)[:2]}. In the "
                "palette: src/resources/theme/color/. In a drawing: brand/assets.mjs. In "
                "other code: use a color of the theme, such as var(--primary-color)",
            )

    def pages(self, pages):
        """Check the HTML pages."""
        for page in pages:
            html = self.files.get(page, b"").decode("utf-8")
            self.need("<title>Power Pilot</title>" in html, f"{page}: wrong title")
            for text in ("Open Home Foundation", "apple-itunes-app"):
                self.need(text not in html, f"{page}: still has {text}")

    def images(self, public):
        """Check that our images are in the build, and that our code uses them."""
        ours = HERE.parent / public / "static/power-pilot"
        names = [p.relative_to(ours).as_posix() for p in ours.rglob("*") if p.is_file()]
        self.need(names, f"no images in {ours}")
        for name in sorted(names):
            for address in (f"static/power-pilot/{name}", f"static/{name}"):
                self.need(
                    self.files.get(address) == (ours / name).read_bytes(),
                    f"{address} is not ours",
                )
        # A browser that was used with Home Assistant has the old image there
        old = re.compile(f"static/({'|'.join(map(re.escape, names))})")
        found = {}
        for name, data in self.files.items():
            if name.endswith((".js", ".html", ".xml")):
                for match in old.finditer(data.decode("utf-8", "replace")):
                    found.setdefault(match[0], set()).add(name)
        for address, places in sorted(found.items()):
            self.need(
                False,
                f"{address} can still be the image of Home Assistant in a browser, "
                f"use static/power-pilot/ in the code: {sorted(places)[:2]}",
            )
        hidden = [name for name in self.files if "/._" in f"/{name}"]
        self.need(not hidden, f"{len(hidden)} files that macOS added")
        logos = [name for name in self.files if REMOVED_LOGOS.match(name)]
        self.need(not logos, f"logos that must be gone: {logos}")

    def report(self):
        """Print the result."""
        for error in self.errors:
            print(f"ERROR {self.title}: {error}")
        if not self.errors:
            print(f"OK {self.title}: {len(self.files)} files")
        return not self.errors


def text_problem(key, text, language):
    """Return what is wrong with one text, or None."""
    own = OWN_TEXTS.get(key, {})
    base = language.split("-", maxsplit=1)[0]
    if expected := own.get(language) or own.get(base) or own.get("en"):
        return None if text == expected else "not our own text"
    if key in KEEP:
        return None
    if key in CLOUD_KEYS:
        return "names the cloud service" if text else None
    if CLOUD_IN_TEXT.search(text) or OWN_CLOUD.search(text):
        return "names the cloud service"
    names = len(NAME_IN_TEXT.findall(PRODUCT.sub("", text)))
    if names > (key in KEEP_FIRST and not PRODUCT.search(text)):
        return "still has the old name"
    if WRONG_WORD.search(text) or (base == "it" and WRONG_WORD_ITALIAN.search(text)):
        return "wrong word before the name, write the text in brand/own-texts.json"
    if not text and language == "en":
        return "empty"
    return None


def check_wheel(path):
    """Check the wheel with the app."""
    with zipfile.ZipFile(path) as wheel:
        contents = {name: wheel.read(name) for name in wheel.namelist()}
    package = "hass_frontend/"
    check = Check(
        path.name,
        {n[len(package) :]: d for n, d in contents.items() if n.startswith(package)},
    )
    match = re.fullmatch(
        r"home_assistant_frontend-(\d{8}\.\d+\+pp\d+)-py3-none-any\.whl", path.name
    )
    check.need(match, "wrong file name, Core needs home-assistant-frontend with +ppN")
    if match:
        metadata = contents.get(
            f"home_assistant_frontend-{match[1]}.dist-info/METADATA", b""
        ).decode()
        check.need("\nName: home-assistant-frontend\n" in metadata, "wrong name")
        check.need(f"\nVersion: {match[1]}\n" in metadata, "wrong version")
    size = path.stat().st_size
    check.need(size > 80_000_000, f"only {size} bytes")
    for name in (
        "__init__.py",
        "sw-modern.js",
        "sw-legacy.js",
        "frontend_latest/manifest.json",
        "frontend_es5/manifest.json",
        "static/third-party-licenses.txt",
    ):
        check.need(name in check.files, f"{name} is missing")
    check.translations()
    check.code()
    check.colors()
    check.pages(("index.html", "authorize.html", "onboarding.html"))
    check.images("public")
    return check.report()


def check_landing_page(path):
    """Check the tarball with the first start page."""
    with tarfile.open(path) as tar:
        files = {
            member.name.removeprefix("./"): tar.extractfile(member).read()
            for member in tar.getmembers()
            if member.isfile()
        }
    check = Check(path.name, files)
    check.translations("landing-page.")
    check.code()
    check.colors()
    check.pages(("index.html",))
    check.images("landing-page/public")
    return check.report()


def main():
    """Check all files given on the command line."""
    paths = [pathlib.Path(arg) for arg in sys.argv[1:]]
    wheels = [path for path in paths if path.suffix == ".whl"]
    tarballs = [path for path in paths if path.name.endswith(".tar.gz")]
    if len(wheels) != 1 or len(tarballs) != 1 or len(paths) != 2:
        sys.exit("Give exactly one wheel and one landing page tarball")
    results = [check_wheel(wheels[0]), check_landing_page(tarballs[0])]
    sys.exit(not all(results))


if __name__ == "__main__":
    main()
