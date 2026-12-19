"""Release stamping of the site's module URLs (scripts/stamp_site.py).

The workflow stamps the Pages copy so a browser never mixes cached modules from two releases. These
check that every relative import in the real site gets the stamp, that nothing else changes, and that
stamping twice changes nothing.
"""
import os
import re
import shutil
import tempfile
import unittest

from _load import ROOT, load

S = load("scripts", "stamp_site")
REL = re.compile(r"""(?:\bfrom|\bimport)\s*\(?\s*(['"])(\.{1,2}/[^'"]+)\1""")


class StampText(unittest.TestCase):
    def test_every_kind_of_relative_specifier(self):
        src = ("import {a} from './a.js';\nexport {b} from \"../b.js\";\nimport './c.js';\n"
               "const m = () => import('./pages/d.js');\nnew Worker(new URL('../workers/w.js', import.meta.url), {type: 'module'});\n")
        out, n = S.stamp_text(src, "abc123")
        self.assertEqual(n, 5)
        for f in ("./a.js", "../b.js", "./c.js", "./pages/d.js", "../workers/w.js"):
            self.assertIn(f + "?v=abc123", out)

    def test_leaves_other_text_alone(self):
        src = ("const url = 'https://cdn.example.com/x.js';\nconst s = \"see ./notes.js in the docs\";\n"
               "const BASE = new URL('../../', import.meta.url).href;\nimport.meta.url;\n")
        out, n = S.stamp_text(src, "abc123")
        self.assertEqual((out, n), (src, 0))

    def test_twice_is_the_same_as_once(self):
        src = "import {a} from './a.js';\nimport('./b.js');\n"
        once, _ = S.stamp_text(src, "r1")
        twice, n = S.stamp_text(once, "r1")
        self.assertEqual((twice, n), (once, 0))

    def test_index_links(self):
        html = '<link rel="stylesheet" href="css/app.css">\n<link rel="modulepreload" href="js/main.js">\n<script src="config.js"></script>\n<script type="module" src="js/main.js"></script>'
        out, n = S.stamp_text(html, "r1", html=True)
        self.assertEqual(n, 3)
        self.assertIn('href="css/app.css?v=r1"', out)
        self.assertEqual(out.count('js/main.js?v=r1'), 2)
        self.assertIn('src="config.js"', out)   # the deploy-time config is left as it is

    def test_refuses_an_odd_release(self):
        with self.assertRaises(ValueError):
            S.stamp(os.path.join(ROOT, "site"), "a b")


class StampSite(unittest.TestCase):
    def test_real_site_has_no_unstamped_relative_import(self):
        tmp = tempfile.mkdtemp()
        try:
            dst = os.path.join(tmp, "site")
            shutil.copytree(os.path.join(ROOT, "site"), dst, ignore=shutil.ignore_patterns("data", "legacy"))
            n = S.stamp(dst, "test1")
            self.assertGreater(n, 50)
            left = []
            for base, _d, files in os.walk(os.path.join(dst, "js")):
                for f in files:
                    if f.endswith(".js"):
                        with open(os.path.join(base, f), encoding="utf-8") as fh:
                            text = fh.read()
                        left += ["%s: %s" % (f, m.group(2)) for m in REL.finditer(text) if not m.group(2).endswith("?v=test1")]
            self.assertEqual(left, [])
            with open(os.path.join(dst, "index.html"), encoding="utf-8") as fh:
                html = fh.read()
            self.assertIn('src="js/main.js?v=test1"', html)
            self.assertIn('href="css/app.css?v=test1"', html)
            # the repository copy is never touched
            with open(os.path.join(ROOT, "site", "js", "main.js"), encoding="utf-8") as fh:
                self.assertNotIn("?v=", fh.read())
        finally:
            shutil.rmtree(tmp)


if __name__ == "__main__":
    unittest.main()
