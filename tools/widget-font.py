# Recto. Copyright (C) 2026 Oussamalxrd. SPDX-License-Identifier: AGPL-3.0-only
# The serif of Home for the title in the widget: Android can't read the web's woff2, so this makes one bold TTF of it.
#   pip install fonttools brotli, then: python tools/widget-font.py
# Only needed again when the font of Home changes. The licence reserves the name "Source", so the copy is called Recto Display.
import os, tempfile
from fontTools.merge import Merger
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
parts = []
with tempfile.TemporaryDirectory() as tmp:
    for part in 'latin', 'latin-ext':
        f = TTFont(os.path.join(root, 'web/fonts', f'source-serif-4-{part}-opsz-normal.woff2'))
        f = instantiateVariableFont(f, {'wght': 700, 'opsz': 20})  # the size it is drawn at, about
        f.flavor = None
        parts.append(os.path.join(tmp, part + '.ttf'))
        f.save(parts[-1])
    font = Merger().merge(parts)
for r in list(font['name'].names):
    if r.nameID in (1, 3, 4, 16): font['name'].setName('Recto Display', r.nameID, r.platformID, r.platEncID, r.langID)
    elif r.nameID == 6: font['name'].setName('RectoDisplay-Bold', 6, r.platformID, r.platEncID, r.langID)
    elif r.nameID in (2, 17): font['name'].setName('Bold', r.nameID, r.platformID, r.platEncID, r.langID)
    elif r.nameID == 25: font['name'].removeNames(nameID=25)
out = os.path.join(root, 'android/app/src/main/res/font/recto_display.ttf')
font.save(out)
print(os.path.getsize(out) // 1024, 'kB,', len(font.getBestCmap()), 'characters')
