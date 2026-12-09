import os, pathlib
os.environ["LD_LIBRARY_PATH"]="/workspace/pwlibs"
from playwright.sync_api import sync_playwright
OUT=pathlib.Path("/workspace/deliverables/claude-batch8-egroup-20261209/shots")
with sync_playwright() as p:
    b=p.chromium.launch(args=["--disable-gpu","--disable-dev-shm-usage"])
    for name,url in (("typhoon","https://changgi.github.io/typhoon-desk/"),("briefcheck","https://changgi.github.io/briefcheck/")):
        pg=b.new_page(viewport={"width":1440,"height":900})
        pg.goto(url,wait_until="load"); pg.wait_for_timeout(2500)
        pg.screenshot(path=f".build/final-{name}.png", full_page=True)
        pg.close()
    b.close()
print("ok")
