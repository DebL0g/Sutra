"""Generates crisp SUTRA book + vermilion seal RGBA PNG and ICO icons using pure Python stdlib."""

from pathlib import Path
import struct
import zlib

OUT_DIR = Path(__file__).resolve().parent.parent / "apps" / "desktop" / "src-tauri" / "icons"


def make_png(width: int, height: int, rgba_rows: list[bytes]) -> bytes:
    def chunk(chunk_type: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + chunk_type + data + struct.pack(">I", crc)

    raw = b"".join(b"\x00" + row for row in rgba_rows)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(raw, level=9))
        + chunk(b"IEND", b"")
    )


def render_sutra_icon(size: int) -> bytes:
    rows: list[bytes] = []
    for y in range(size):
        row = bytearray()
        ny = y / size
        for x in range(size):
            nx = x / size
            # Transparent margins outside the book silhouette
            if nx < 0.14 or nx > 0.86 or ny < 0.08 or ny > 0.92:
                r, g, b, a = 0, 0, 0, 0
            # Silk-bound spine on the left
            elif nx < 0.26:
                r, g, b, a = 24, 20, 18, 255
                # Four gold silk stab-binding stitches
                for sy in (0.24, 0.41, 0.59, 0.76):
                    if abs(ny - sy) < 0.018 and 0.17 < nx < 0.25:
                        r, g, b, a = 194, 155, 89, 255
            # Cover body (dark sumi cloth)
            else:
                r, g, b, a = 42, 36, 32, 255
                # Subtle gold border line
                if (
                    abs(nx - 0.26) < 0.012
                    or nx > 0.845
                    or ny < 0.095
                    or ny > 0.905
                ):
                    r, g, b, a = 194, 155, 89, 220
                # Washi title plaque in center-top
                elif 0.36 < nx < 0.74 and 0.20 < ny < 0.52:
                    r, g, b, a = 244, 236, 224, 255
                    # Inner ink lines on plaque
                    if 0.43 < nx < 0.67 and (abs(ny - 0.31) < 0.02 or abs(ny - 0.41) < 0.016):
                        r, g, b, a = 30, 26, 23, 255
                # Vermilion Hanko seal in lower right
                elif 0.58 < nx < 0.76 and 0.64 < ny < 0.82:
                    if 0.61 < nx < 0.73 and 0.67 < ny < 0.79 and (
                        abs(nx - 0.67) < 0.018 or abs(ny - 0.73) < 0.018
                    ):
                        r, g, b, a = 244, 236, 224, 255
                    else:
                        r, g, b, a = 181, 50, 42, 255
            row.extend((r, g, b, a))
        rows.append(bytes(row))
    return make_png(size, size, rows)


def make_ico(png_entries: list[tuple[int, bytes]]) -> bytes:
    header = struct.pack("<HHH", 0, 1, len(png_entries))
    offset = 6 + 16 * len(png_entries)
    directory = bytearray()
    payload = bytearray()
    for size, data in png_entries:
        dim = 0 if size >= 256 else size
        directory.extend(struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(data), offset))
        payload.extend(data)
        offset += len(data)
    return header + bytes(directory) + bytes(payload)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    png32 = render_sutra_icon(32)
    png128 = render_sutra_icon(128)
    png256 = render_sutra_icon(256)

    (OUT_DIR / "32x32.png").write_bytes(png32)
    (OUT_DIR / "128x128.png").write_bytes(png128)
    (OUT_DIR / "128x128@2x.png").write_bytes(png256)
    (OUT_DIR / "icon.png").write_bytes(png256)
    (OUT_DIR / "icon.ico").write_bytes(make_ico([(32, png32), (128, png128), (256, png256)]))
    print(f"Generated SUTRA icons in {OUT_DIR}")


if __name__ == "__main__":
    main()
