import functools, http.server, socketserver, threading, pathlib, os, re
os.environ["LD_LIBRARY_PATH"]="/workspace/pwlibs"
from playwright.sync_api import sync_playwright
ROOT=pathlib.Path(".").resolve()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
h=socketserver.ThreadingTCPServer(("127.0.0.1",0),functools.partial(Q,directory=str(ROOT)));h.allow_reuse_address=True
threading.Thread(target=h.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{h.server_address[1]}/index.html?lang=en"
with sync_playwright() as p:
    b=p.chromium.launch(args=["--disable-gpu","--disable-dev-shm-usage"])
    pg=b.new_page(viewport={"width":1280,"height":900})
    pg.goto(url,wait_until="load"); pg.wait_for_timeout(2000)
    res=pg.evaluate("""() => {
      const H=[...document.body.innerText].filter(c=>c>='가'&&c<='힣');
      const hits=[];
      document.querySelectorAll('body *').forEach(el=>{
        if(!el.children.length && /[가-힣]/.test(el.textContent||'')) hits.push(el.tagName+'.'+el.className+' :: '+el.textContent.trim().slice(0,80));
      });
      return {count:H.length, sample:H.slice(0,40).join(''), hits:hits.slice(0,20)};
    }""")
    print(res["count"], res["sample"])
    for h_ in res["hits"]: print("-", h_)
    b.close()
