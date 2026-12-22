"""Une los fotogramas en WebP animados de una sola reproducción. Uso: pack.py <fotogramas> <salida> (requiere Pillow)."""
import sys
from pathlib import Path

from PIL import Image

frames_dir, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
for folder in sorted(p for p in frames_dir.iterdir() if p.is_dir()):
    frames = [Image.open(f).convert("RGBA").resize((420, 420), Image.LANCZOS) for f in sorted(folder.glob("*.png"))]
    target = out / f"{folder.name}.webp"
    frames[0].save(target, save_all=True, append_images=frames[1:], duration=40, loop=1, quality=82, method=4)
    print(target.name, target.stat().st_size // 1024, "KB")
