#!/usr/bin/env python3
"""Patch the pinned Capacitor Android template, reproducibly and idempotently."""
import os
from pathlib import Path
import re
import shutil
import xml.etree.ElementTree as ET

root = Path(__file__).resolve().parents[1]
android = root / 'android'
manifest = android / 'app/src/main/AndroidManifest.xml'
ns = 'http://schemas.android.com/apk/res/android'
ET.register_namespace('android', ns)
a = lambda name: f'{{{ns}}}{name}'
tree = ET.parse(manifest)
app = tree.find('application')
assert app is not None
activity = next(el for el in app.findall('activity') if el.get(a('name')) == '.MainActivity')
activity.set(a('screenOrientation'), 'sensorLandscape')
app.set(a('allowBackup'), 'false')
app.set(a('icon'), '@drawable/mechanicus_icon')
app.set(a('roundIcon'), '@drawable/mechanicus_icon')
# Haptics via navigator.vibrate; this normal permission needs no runtime prompt.
if not any(el.get(a('name')) == 'android.permission.VIBRATE' for el in tree.getroot().findall('uses-permission')):
    ET.SubElement(tree.getroot(), 'uses-permission', {a('name'): 'android.permission.VIBRATE'})
tree.write(manifest, encoding='utf-8', xml_declaration=True)
activity_path = android / 'app/src/main/java/com/mechanicus/systemic/MainActivity.java'
shutil.copyfile(root / 'android-support/MainActivity.java', activity_path)
icon_path = android / 'app/src/main/res/drawable/mechanicus_icon.xml'
icon_path.parent.mkdir(parents=True, exist_ok=True)
shutil.copyfile(root / 'android-support/mechanicus_icon.xml', icon_path)
gradle = android / 'app/build.gradle'
source = gradle.read_text()
version_code = int(os.environ.get('GITHUB_RUN_NUMBER', '1'))
assert 1 <= version_code <= 2100000000
source, n1 = re.subn(r'versionCode\s+\d+', f'versionCode {version_code}', source, count=1)
source, n2 = re.subn(r'versionName\s+"[^"]+"', 'versionName "0.2.1-mobile-fix"', source, count=1)
assert n1 == n2 == 1
gradle.write_text(source)
print(f'Android: landscape, immersive Activity, versionCode={version_code}')
