#!/bin/sh
set -e
rm -rf owa
mkdir owa
cp -R css script lib img audio favicon.ico LICENSE.md owa/
rm -f owa/script/events/marketing.js
mkdir owa/lang
cp lang/langs.js lang/main.css owa/lang/
for d in lang/*/; do
  n=$(basename "$d")
  mkdir "owa/lang/$n"
  cp "$d"strings.js "owa/lang/$n/"
  if [ -f "$d"main.css ]; then cp "$d"main.css "owa/lang/$n/"; fi
done
python3 - <<'PY'
import re
s = open("index.html").read()
s = re.sub(r'<script src="https://ajax\.googleapis\.com[^>]*></script>\s*<script>\s*if\(!window\.jQuery\) \{.*?\}\s*</script>', '<script src="lib/jquery.min.js"></script>', s, flags=re.S)
s = re.sub(r'<!-- Google tag \(gtag\.js\) -->.*?gtag\(\'config\'[^\n]*\n\s*</script>', '', s, flags=re.S)
open("owa/index.html", "w").write(s)
PY
