import functools, http.server, socketserver, threading, pathlib, os
os.environ["LD_LIBRARY_PATH"]="/workspace/pwlibs"
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(".").resolve()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
h=socketserver.ThreadingTCPServer(("127.0.0.1",0),functools.partial(Q,directory=str(ROOT)));h.allow_reuse_address=True
threading.Thread(target=h.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{h.server_address[1]}/index.html"
with sync_playwright() as p:
    b=p.chromium.launch(args=["--disable-gpu","--disable-dev-shm-usage"])
    pg=b.new_page()
    pg.on("console", lambda m: print("CONSOLE", m.type, m.text))
    pg.on("pageerror", lambda e: print("PAGEERROR", e))
    pg.on("requestfailed", lambda r: print("REQFAIL", r.url, r.failure))
    pg.goto(url,wait_until="load"); pg.wait_for_timeout(1500)
    print("title", pg.title())
    print("has grade", pg.evaluate("!!document.querySelector('#grade')"))
    print("body len", pg.evaluate("document.body.innerText.length"))
    print(pg.evaluate("document.body.innerText.slice(0,400)"))
    b.close()
