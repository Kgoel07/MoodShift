from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

assets = Path(__file__).resolve().parent.parent
screenshots = sorted((assets / 'screenshots').glob('*.png'))
expected = [(p, (1280, 800)) for p in screenshots] + [
    (assets / 'promotional/small-tile.png', (440, 280)),
    (assets / 'promotional/marquee-banner.png', (1400, 560)),
    (assets / 'icon-128.png', (128, 128)),
]
assert len(screenshots) == 5
for path, size in expected:
    with Image.open(path) as image:
        assert image.size == size, (path, image.size)
        rgb = image.convert('RGB') if image.mode != 'RGB' else None
    if rgb is not None:
        rgb.save(path, optimize=True)

sheet = Image.new('RGB', (1440, 1210), '#111111')
draw = ImageDraw.Draw(sheet)
try:
    title = ImageFont.truetype('segoeuib.ttf', 34)
    label = ImageFont.truetype('segoeui.ttf', 19)
except OSError:
    title = ImageFont.load_default(size=34)
    label = ImageFont.load_default(size=19)
draw.text((30, 20), 'musicmonkey · Chrome Web Store artwork', font=title, fill='#f6ebda')

def panel(path, xy, size, caption):
    with Image.open(path) as image:
        image.thumbnail(size, Image.Resampling.LANCZOS)
        sheet.paste(image, xy)
    draw.text((xy[0], xy[1] + size[1] + 8), caption, font=label, fill='#c8b6a2')

for idx, path in enumerate(screenshots):
    x = 30 + (idx % 3) * 470
    y = 84 + (idx // 3) * 325
    panel(path, (x, y), (440, 275), path.stem.replace('-', ' ').title())
panel(assets/'promotional/small-tile.png', (970, 409), (440, 280), 'Small tile · 440 × 280')
panel(assets/'promotional/marquee-banner.png', (30, 744), (1000, 400), 'Marquee · 1400 × 560')
panel(assets/'icon-128.png', (1120, 819), (128, 128), 'Store icon · 128 × 128')
sheet.save(assets/'contact-sheet.png', optimize=True)
