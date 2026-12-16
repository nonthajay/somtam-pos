#!/bin/sh
# สร้างโฟลเดอร์ docs/ สำหรับขึ้นเว็บ (GitHub Pages) และติดตั้งเป็นแอปได้
set -e
cd "$(dirname "$0")"
BUILD=$(date +%Y%m%d%H%M%S)
SWREG='<script>if("serviceWorker" in navigator){navigator.serviceWorker.register("sw.js")}</script>'
mkdir -p docs/icons
for f in index.html owner.html; do sed "s#</body>#$SWREG\n</body>#" $f > docs/$f; done
sed "s/__BUILD__/$BUILD/" sw.js > docs/sw.js
cp core.js style.css supabase-config.js manifest.webmanifest manifest-owner.webmanifest docs/
cp icons/*.png docs/icons/
echo "built docs/ ($BUILD)"
