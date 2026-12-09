import functools, http.server, socketserver, threading, pathlib, os
os.environ["LD_LIBRARY_PATH"]="/workspace/pwlibs"
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(".").resolve()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
h=socketserver.ThreadingTCPServer(("127.0.0.1",0),functools.partial(Q,directory=str(ROOT)));h.allow_reuse_address=True
threading.Thread(target=h.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{h.server_address[1]}/index.html"
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=["--disable-gpu","--disable-dev-shm-usage"])
    pg=b.new_page(viewport={"width":1440,"height":1000})
    pg.on("console", lambda m: errs.append(m.text) if m.type=="error" else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(url,wait_until="load"); pg.wait_for_timeout(1800)
    print("status", pg.inner_text("#input-status"))
    print("score", pg.inner_text("#score"), pg.inner_text("#grade"), "|", pg.inner_text("#gate"))
    print("findings", pg.locator("#findings li").count(), "axes", pg.locator(".axis").count(), "rows", pg.locator("#axis-table tbody tr").count())
    print("report", pg.locator("#report-body li").count())
    print("errors", errs[:3])
    pg.screenshot(path=".build/shot-ko.png", full_page=True)
    pg.screenshot(path=".build/v-hero.png")
    b.close()
