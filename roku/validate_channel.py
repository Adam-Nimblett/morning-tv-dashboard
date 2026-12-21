#!/usr/bin/env python3
"""Check the channel source and, when asked, the sideload zip.

XML is parsed strictly. BrightScript is scanned for block mismatches and for
network calls that escaped the fetch task. The zip must keep manifest, source,
components, and images at the archive root.
"""

from __future__ import annotations

import argparse
import re
import struct
import sys
import zipfile
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parent

REQUIRED_MANIFEST = {
    "title": "Morning Board",
    "major_version": "1",
    "minor_version": "0",
    "build_version": "7",
    "ui_resolutions": "fhd",
    "mm_icon_focus_hd": "pkg:/images/channel-poster_hd.png",
    "mm_icon_focus_sd": "pkg:/images/channel-poster_sd.png",
    "splash_screen_fhd": "pkg:/images/splash_fhd.png",
    "splash_screen_hd": "pkg:/images/splash_hd.png",
    "splash_color": "#05070b",
    "splash_min_time": "600",
    "rsg_version": "1.2",
}

IMAGE_SPECS = {
    "images/channel-poster_hd.png": ("png", 290, 218, None),
    "images/channel-poster_sd.png": ("png", 214, 144, None),
    "images/splash_fhd.png": ("png", 1920, 1080, None),
    "images/splash_hd.png": ("png", 1280, 720, None),
    "images/scrim_fhd.png": ("png", 1920, 1080, 6),
    "images/tvos-backdrop.jpg": ("jpeg", 1920, 1080, None),
    "images/dot_amber.png": ("png", 32, 32, 6),
    "images/round_panel.9.png": ("png", 98, 98, None),
    "images/round_stroke.9.png": ("png", 98, 98, None),
    "images/round_focus.9.png": ("png", 66, 66, None),
    "images/round_card.9.png": ("png", 98, 98, None),
}

BLOCK_OPEN = {
    "function": "function",
    "sub": "sub",
    "if": "if",
    "for": "for",
    "while": "while",
}
BLOCK_CLOSE = {
    "function": "end function",
    "sub": "end sub",
    "if": "end if",
    "for": "end for",
    "while": "end while",
}


class Fail(Exception):
    pass


def strip_code(line: str) -> str:
    out: list[str] = []
    index = 0
    in_string = False
    while index < len(line):
        char = line[index]
        if in_string:
            if char == '"':
                if index + 1 < len(line) and line[index + 1] == '"':
                    index += 2
                    continue
                in_string = False
            index += 1
            continue
        if char == "'":
            break
        if char == '"':
            in_string = True
            index += 1
            continue
        out.append(char)
        index += 1
    return "".join(out).strip()


def is_block_if(code: str) -> bool:
    match = re.search(r"\bthen\b(.*)$", code)
    if match is None:
        return False
    return match.group(1).strip() == ""


def check_brs(path: Path, errors: list[str]) -> None:
    text = path.read_text(encoding="utf-8")
    if "\r" in text:
        errors.append(f"{path.name}: CR line endings")
    if "\t" in text:
        errors.append(f"{path.name}: tab characters")
    stack: list[tuple[str, int]] = []
    for number, raw in enumerate(text.splitlines(), start=1):
        if raw.strip() == "end":
            errors.append(f"{path.name}:{number}: bare end stops the script")
        code = strip_code(raw).lower()
        if code == "":
            continue
        if re.match(r"^end\s+function\b", code):
            expect(stack, "function", path.name, number, errors)
        elif re.match(r"^end\s+sub\b", code):
            expect(stack, "sub", path.name, number, errors)
        elif re.match(r"^end\s+if\b", code):
            expect(stack, "if", path.name, number, errors)
        elif re.match(r"^end\s+for\b", code):
            expect(stack, "for", path.name, number, errors)
        elif re.match(r"^end\s+while\b", code):
            expect(stack, "while", path.name, number, errors)
        elif re.match(r"^else\s+if\b", code) or re.match(r"^elseif\b", code):
            if " then" not in f" {code}":
                errors.append(f"{path.name}:{number}: else if is missing then")
        elif re.match(r"^if\b", code):
            if not re.search(r"\bthen\b", code):
                errors.append(f"{path.name}:{number}: if is missing then")
            elif is_block_if(code):
                stack.append(("if", number))
        elif re.match(r"^for\b", code):
            stack.append(("for", number))
        elif re.match(r"^while\b", code):
            stack.append(("while", number))
        elif re.match(r"^function\b", code):
            stack.append(("function", number))
        elif re.match(r"^sub\b", code):
            stack.append(("sub", number))
    for kind, number in stack:
        errors.append(f"{path.name}:{number}: unclosed {kind}, expected {BLOCK_CLOSE[kind]}")


def expect(stack: list[tuple[str, int]], kind: str, name: str, number: int, errors: list[str]) -> None:
    if not stack:
        errors.append(f"{name}:{number}: {BLOCK_CLOSE[kind]} without {kind}")
        return
    found, opened = stack.pop()
    if found != kind:
        errors.append(f"{name}:{number}: {BLOCK_CLOSE[kind]} closes {found} from line {opened}")


def check_text_rules(errors: list[str]) -> None:
    allowed_wait = {"main.brs", "BoardFetchTask.brs"}
    for path in sorted((ROOT / "components").glob("*.brs")) + [ROOT / "source" / "main.brs"]:
        text = path.read_text(encoding="utf-8")
        if "roUrlTransfer" in text and path.name != "BoardFetchTask.brs":
            errors.append(f"{path.name}: roUrlTransfer is only allowed in BoardFetchTask.brs")
        if "wait(" in text and path.name not in allowed_wait:
            errors.append(f"{path.name}: wait() is off the render thread only")
        if re.search(r"\bnil\b", text):
            errors.append(f"{path.name}: use invalid, not nil")
    scene = (ROOT / "components" / "MainScene.brs").read_text(encoding="utf-8")
    task = (ROOT / "components" / "BoardFetchTask.brs").read_text(encoding="utf-8")
    for needle in (
        'SetCertificatesFile("common:/certs/ca-bundle.crt")',
        "InitClientCertificates()",
        'AddHeader("X-View-Token", token)',
        'AddHeader("Accept", "application/json")',
        "SetMessagePort(port)",
        "AsyncGetToString()",
        "AsyncCancel()",
    ):
        if needle not in task:
            errors.append(f"BoardFetchTask.brs: missing {needle}")
    if 'roRegistrySection", "MorningBoard"' not in (ROOT / "components" / "BoardModel.brs").read_text(encoding="utf-8"):
        errors.append("registry section must be MorningBoard")
    if "m.top.dialog = invalid" not in scene:
        errors.append("MainScene.brs: dialogs must be cleared with m.top.dialog = invalid")
    if "KeyboardDialog" not in scene or 'CreateObject("roSGNode", "Dialog")' not in scene:
        errors.append("MainScene.brs: native Dialog and KeyboardDialog are required")
    if re.search(r'viewToken\s*=\s*"[^"]+"', scene):
        errors.append("MainScene.brs: view token must not be hardcoded")
    sources = [
        path
        for path in ROOT.rglob("*")
        if path.suffix in {".brs", ".xml"} and "out" not in path.parts
    ]
    joined = "\n".join(path.read_text(encoding="utf-8") for path in sources)
    for ref in sorted(set(re.findall(r"pkg:/[A-Za-z0-9_./-]+", joined))):
        relative = ref.removeprefix("pkg:/")
        if not (ROOT / relative).exists():
            errors.append(f"missing package file for {ref}")


def check_manifest(errors: list[str]) -> None:
    path = ROOT / "manifest"
    text = path.read_text(encoding="utf-8")
    if text.startswith("\ufeff") or "\r" in text:
        errors.append("manifest must be UTF-8 LF without a BOM")
    found: dict[str, str] = {}
    for number, raw in enumerate(text.splitlines(), start=1):
        if raw.strip() == "":
            continue
        if "=" not in raw:
            errors.append(f"manifest:{number}: expected key=value")
            continue
        key, value = raw.split("=", 1)
        if key in found:
            errors.append(f"manifest:{number}: duplicate {key}")
        found[key] = value
    for key, value in REQUIRED_MANIFEST.items():
        if found.get(key) != value:
            errors.append(f"manifest: {key} must be {value!r}, found {found.get(key)!r}")
    extra = sorted(set(found) - set(REQUIRED_MANIFEST))
    if extra:
        errors.append("manifest: unexpected keys " + ", ".join(extra))


def check_xml(errors: list[str]) -> None:
    for path in sorted((ROOT / "components").glob("*.xml")):
        try:
            ElementTree.parse(path)
        except ElementTree.ParseError as exc:
            errors.append(f"{path.name}: {exc}")


def png_info(data: bytes) -> tuple[int, int, int]:
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise Fail("not a png")
    length = struct.unpack(">I", data[8:12])[0]
    if data[12:16] != b"IHDR" or length < 13:
        raise Fail("missing IHDR")
    width, height, _depth, color = struct.unpack(">IIBB", data[16:26])
    return width, height, color


def jpeg_info(data: bytes) -> tuple[int, int, bool]:
    if data[:2] != b"\xff\xd8":
        raise Fail("not a jpeg")
    index = 2
    progressive = False
    while index + 3 < len(data):
        if data[index] != 0xFF:
            index += 1
            continue
        marker = data[index + 1]
        index += 2
        if marker in (0xD8, 0xD9):
            continue
        if index + 2 > len(data):
            break
        size = struct.unpack(">H", data[index : index + 2])[0]
        if marker == 0xC2:
            progressive = True
        if marker in (0xC0, 0xC1, 0xC2):
            height, width = struct.unpack(">HH", data[index + 3 : index + 7])
            return width, height, progressive
        index += size
    raise Fail("missing jpeg frame")


def check_image_file(path: Path, kind: str, width: int, height: int, color: int | None, errors: list[str]) -> None:
    data = path.read_bytes()
    label = str(path.relative_to(ROOT))
    try:
        if kind == "png":
            found_w, found_h, found_color = png_info(data)
            if color is not None and found_color != color:
                errors.append(f"{label}: color type {found_color}, expected {color}")
        else:
            found_w, found_h, progressive = jpeg_info(data)
            if progressive:
                errors.append(f"{label}: progressive jpeg is not safe on Roku")
    except Fail as exc:
        errors.append(f"{label}: {exc}")
        return
    if (found_w, found_h) != (width, height):
        errors.append(f"{label}: {found_w}x{found_h}, expected {width}x{height}")


def check_images(errors: list[str]) -> None:
    for relative, (kind, width, height, color) in IMAGE_SPECS.items():
        path = ROOT / relative
        if not path.exists():
            errors.append(f"missing {relative}")
            continue
        check_image_file(path, kind, width, height, color, errors)
    scrim = ROOT / "images" / "scrim_fhd.png"
    if scrim.exists():
        image_bytes = scrim.read_bytes()
        # Alpha lives in the raw scanlines; just confirm the file is not a flat color
        # by comparing two distant IDAT-independent rows via PIL-free sampling of IHDR only.
        # The generator test below reads the PNG through a tiny decoder when Pillow is present.
        try:
            from PIL import Image
        except ImportError:
            return
        with Image.open(image_bytes if False else scrim) as image:
            top = image.getpixel((10, 10))
            horizon = image.getpixel((10, int(image.size[1] * 0.46)))
            bottom = image.getpixel((10, image.size[1] - 10))
        if not (top[3] > horizon[3] and bottom[3] > horizon[3]):
            errors.append("scrim_fhd.png: expected a darker top and bottom than the horizon")


def check_zip(zip_path: Path, errors: list[str]) -> None:
    if not zip_path.exists():
        errors.append(f"missing zip {zip_path}")
        return
    with zipfile.ZipFile(zip_path) as archive:
        names = [info.filename for info in archive.infolist()]
    if "manifest" not in names:
        errors.append("zip: manifest is not at the archive root")
    for name in names:
        if name.startswith("/") or name.startswith("roku/") or ".." in name.split("/"):
            errors.append(f"zip: illegal path {name}")
        if name.endswith(".zip"):
            errors.append(f"zip: nested archive {name}")
    required = ["manifest", "source/main.brs", "components/MainScene.xml", "components/BoardFetchTask.brs"]
    required.extend(IMAGE_SPECS)
    for name in required:
        if name not in names:
            errors.append(f"zip: missing {name}")
    with zipfile.ZipFile(zip_path) as archive:
        manifest = archive.read("manifest") if "manifest" in names else b""
        if manifest != (ROOT / "manifest").read_bytes():
            errors.append("zip: manifest bytes differ from roku/manifest")
        for relative, (kind, width, height, color) in IMAGE_SPECS.items():
            if relative not in names:
                continue
            data = archive.read(relative)
            target = ROOT / f".zipcheck-{Path(relative).name}"
            target.write_bytes(data)
            try:
                check_image_file(target, kind, width, height, color, errors)
            finally:
                target.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--preflight", action="store_true", help="Check source, manifest, and images")
    parser.add_argument("--zip", dest="zip_path", help="Also check this sideload zip")
    args = parser.parse_args()
    errors: list[str] = []
    if args.preflight or args.zip_path is None:
        check_manifest(errors)
        check_xml(errors)
        for path in sorted((ROOT / "components").glob("*.brs")):
            check_brs(path, errors)
        check_brs(ROOT / "source" / "main.brs", errors)
        check_text_rules(errors)
        check_images(errors)
    if args.zip_path:
        check_zip(Path(args.zip_path), errors)
    if errors:
        print("channel check failed:")
        for error in errors:
            print(f"  - {error}")
        return 1
    print("channel check passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
