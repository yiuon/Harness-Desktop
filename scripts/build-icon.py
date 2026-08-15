from pathlib import Path

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "resources" / "icon-source.png"
PNG_OUTPUT = ROOT / "resources" / "icon.png"
ICO_OUTPUT = ROOT / "resources" / "icon.ico"

CANVAS_SIZE = 1024
SUBJECT_SIZE = 920
ICO_SIZES = (16, 20, 24, 32, 40, 48, 64, 96, 128, 256)


def build_icon() -> None:
    source = Image.open(SOURCE).convert("RGBA")
    alpha = source.getchannel("A")
    visible_mask = alpha.point(lambda value: 255 if value > 8 else 0)
    bounding_box = visible_mask.getbbox()
    if not bounding_box:
        raise RuntimeError(f"No visible pixels found in {SOURCE}")

    subject = source.crop(bounding_box)
    scale = min(SUBJECT_SIZE / subject.width, SUBJECT_SIZE / subject.height)
    resized = subject.resize(
        (round(subject.width * scale), round(subject.height * scale)),
        Image.Resampling.LANCZOS,
    )

    canvas = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE), (0, 0, 0, 0))
    offset = (
        (CANVAS_SIZE - resized.width) // 2,
        (CANVAS_SIZE - resized.height) // 2,
    )
    canvas.alpha_composite(resized, offset)
    canvas.save(PNG_OUTPUT, optimize=True)
    canvas.save(
        ICO_OUTPUT,
        format="ICO",
        sizes=[(size, size) for size in ICO_SIZES],
    )

    print(f"Created {PNG_OUTPUT}")
    print(f"Created {ICO_OUTPUT} with sizes: {', '.join(map(str, ICO_SIZES))}")


if __name__ == "__main__":
    build_icon()
