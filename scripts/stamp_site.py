"""Stamp the site's own script and style URLs with the release.

GitHub Pages lets a browser keep each file for up to 10 minutes. Right after a release, a visitor could
load the new main.js next to an older cached module and the page would stop at "Loading Tradomania".
Adding ?v=<release> to every relative module import, the worker URL and the two links in index.html
makes each release a separate set of URLs, so files from two releases are never mixed. Engine runs that
publish the same commit keep the same stamp, so caching still works between them.

Runs in the workflow on the copy that becomes the Pages artifact, never on the repository copy:
    python3 scripts/stamp_site.py site <release>
"""
import os
import re
import sys

# import ... from './x.js', export ... from '../x.js', import './x.js', import('./x.js')
SPEC = re.compile(r"""((?:\bfrom|\bimport)\s*\(?\s*)(['"])(\.{1,2}/[^'"?#\s]+\.js)\2""")
# new URL('../workers/x.js', import.meta.url)
WORKER = re.compile(r"""(new URL\(\s*)(['"])(\.{1,2}/[^'"?#\s]+\.js)\2(\s*,\s*import\.meta\.url)""")
# src="js/main.js", href="css/app.css" in index.html
HTML = re.compile(r"""((?:src|href)=)(["'])((?:js|css)/[^"'?#\s]+\.(?:js|css))\2""")
VERSION = re.compile(r"^[A-Za-z0-9._-]{1,40}$")


def stamp_text(text, version, html=False):
    """Returns (new_text, count)."""
    q = "?v=" + version
    n = 0

    def add(m):
        nonlocal n
        n += 1
        return m.group(1) + m.group(2) + m.group(3) + q + m.group(2) + (m.group(4) if m.lastindex >= 4 else "")

    if html:
        return HTML.subn(lambda m: (m.group(1) + m.group(2) + m.group(3) + q + m.group(2)), text)
    text = WORKER.sub(add, text)
    text = SPEC.sub(add, text)
    return text, n


def stamp(root, version):
    if not VERSION.match(version):
        raise ValueError("release must be 1 to 40 letters, digits, dots, dashes or underscores: %r" % version)
    total = 0
    for base, _dirs, files in os.walk(os.path.join(root, "js")):
        for f in files:
            if not f.endswith(".js"):
                continue
            p = os.path.join(base, f)
            with open(p, encoding="utf-8") as fh:
                text = fh.read()
            new, n = stamp_text(text, version)
            if n:
                with open(p, "w", encoding="utf-8") as fh:
                    fh.write(new)
                total += n
    p = os.path.join(root, "index.html")
    with open(p, encoding="utf-8") as fh:
        text = fh.read()
    new, n = stamp_text(text, version, html=True)
    with open(p, "w", encoding="utf-8") as fh:
        fh.write(new)
    return total + n


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: stamp_site.py <site folder> <release>")
    n = stamp(sys.argv[1], sys.argv[2])
    print("Stamped %d URLs with release %s" % (n, sys.argv[2]))
