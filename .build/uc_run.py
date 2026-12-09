import functools, http.server, socketserver, threading, pathlib, subprocess, sys, os
ROOT=pathlib.Path(".").resolve()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
h=socketserver.ThreadingTCPServer(("127.0.0.1",0),functools.partial(Q,directory=str(ROOT)));h.allow_reuse_address=True
threading.Thread(target=h.serve_forever,daemon=True).start()
base=f"http://127.0.0.1:{h.server_address[1]}/index.html"
env=dict(os.environ); env["LD_LIBRARY_PATH"]="/workspace/pwlibs:"+env.get("LD_LIBRARY_PATH","")
for tag,url in (("ko",base),("en",base+"?lang=en")):
    print("==",tag)
    r=subprocess.run([sys.executable,"/workspace/ui-craft-harness/tests/verify_ui_craft.py","--url",url,"--strict","--gate","--json",f"reports/ui-craft-{tag}.json"],env=env)
    print("exit",r.returncode)
print("== i18n")
r=subprocess.run([sys.executable,"scripts/check_i18n.py",base,"--json","reports/i18n.json","--strict"],env=env)
print("exit",r.returncode)
