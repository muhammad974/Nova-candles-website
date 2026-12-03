#!/usr/bin/env python3
"""Replace the www.example.com placeholder with your real domain in every page, sitemap.xml and robots.txt.
Usage:  python3 set-domain.py https://www.yourdomain.com
"""
import sys, glob, re
if len(sys.argv) != 2 or not re.match(r"^https://[a-z0-9.-]+\.[a-z]{2,}/?$", sys.argv[1]):
    sys.exit("Usage: python3 set-domain.py https://www.yourdomain.com")
d = sys.argv[1].rstrip("/")
n = 0
for f in glob.glob("*.html") + ["sitemap.xml", "robots.txt"]:
    s = open(f, encoding="utf-8").read()
    t = s.replace("https://www.example.com", d)
    if t != s:
        open(f, "w", encoding="utf-8").write(t); n += 1; print("updated", f)
print("done,", n, "files updated")
