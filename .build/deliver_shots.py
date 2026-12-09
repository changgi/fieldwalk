import os, pathlib
os.environ["LD_LIBRARY_PATH"]="/workspace/pwlibs"
from playwright.sync_api import sync_playwright
OUT=pathlib.Path("/workspace/deliverables/claude-batch8-egroup-20261209/shots")
BASE="https://changgi.github.io/briefcheck/"
with sync_playwright() as p:
    b=p.chromium.launch(args=["--disable-gpu","--disable-dev-shm-usage"])
    pg=b.new_page(viewport={"width":1920,"height":1080})
    pg.goto(BASE,wait_until="load"); pg.wait_for_timeout(2500)
    pg.screenshot(path=str(OUT/"briefcheck-01-hero-1920.png"))
    pg.locator("#diagnosis").screenshot(path=str(OUT/"briefcheck-02-score-1920.png"))
    pg.locator("#axis-bars").screenshot(path=str(OUT/"briefcheck-03-axes-1920.png"))
    pg.locator("#draft").screenshot(path=str(OUT/"briefcheck-04-skeleton-1920.png"))
    pg.locator("#report").screenshot(path=str(OUT/"briefcheck-05-report-1920.png"))
    pg2=b.new_page(viewport={"width":1920,"height":1080})
    pg2.goto(BASE+"?lang=en",wait_until="load"); pg2.wait_for_timeout(2200)
    pg2.screenshot(path=str(OUT/"briefcheck-06-en-1920.png"))
    m=b.new_page(viewport={"width":390,"height":844}, is_mobile=True, has_touch=True)
    m.goto(BASE,wait_until="load"); m.wait_for_timeout(2200)
    m.screenshot(path=str(OUT/"briefcheck-07-hero-390.png"))
    m.locator("#diagnosis").screenshot(path=str(OUT/"briefcheck-08-score-390.png"))
    b.close()
print("ok", len(list(OUT.glob("briefcheck-*.png"))))
