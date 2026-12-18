"""Test the actual FastAPI application using only IPv4 loopback and a temporary db."""
import http.client,json,os,socket,sys,threading,time,subprocess as sp,tempfile
from pathlib import Path as P
import uvicorn
root=P(__file__).resolve().parents[1]
agent=root.parent/'agent'
out=P(sys.argv[1]).resolve()
local=P(sys.argv[2]).resolve()
out.mkdir(exist_ok=True,parents=True)
os.chdir(agent)
os.environ.update(MODEL_BACKEND='mock',OPENAI_API_KEY='',DATABASE_URL='sqlite:///:memory:',PYTEST_DISABLE_PLUGIN_AUTOLOAD='1',PYTHONDONTWRITEBYTECODE='1')
sys.path.insert(0,str(agent))
from app.main import app
with socket.socket() as s:
    s.bind(('127.0.0.1',0))
    port=s.getsockname()[1]
    server=uvicorn.Server(uvicorn.Config(app,host='127.0.0.1',port=port,loop='asyncio',http='h11',ws='none',log_level='error',proxy_headers=False))
    th=threading.Thread(target=server.run,kwargs={'sockets':[s]},daemon=True)
    th.start()
    try:
        for _ in range(200):
            if server.started:break
            time.sleep(.05)
        assert server.started
        log=[]
        for method,url,status in [('GET','/',200),('GET','/health',200),('GET','/demo/walkthrough',200),('GET','/reconcile',200),('POST','/reconcile',405)]:
            conn=http.client.HTTPConnection('127.0.0.1',port,timeout=6)
            conn.request(method,url)
            r=conn.getresponse();body=r.read()
            assert r.status==status and body,(url,r.status)
            if url=='/health':assert json.loads(body)['model_backend']=='mock'
            if url=='/reconcile' and method=='GET':
                assert body==(root.parent/'agent/app/static/O2C-Check.html').read_bytes()
                assert "connect-src 'none'" in r.getheader('Content-Security-Policy')
            if url=='/':assert b'href="/reconcile"' in body
            conn.close()
            log.append([method,url,r.status])
        (out/'http.json').write_text(json.dumps(log,indent=2))
        print(log,flush=True)
        sp.run(['node',str(root/'tools/browser.cjs'),'served',str(out)],env=dict(os.environ,URL_BASE=f'http://127.0.0.1:{port}'),check=True,timeout=120)
        for n in ('A-i.csv','A-p.csv','channels.csv'):
            assert (out/n).read_bytes()==(local/n).read_bytes(),n
        print('PASS offline and HTTP exports identical')
    finally:
        server.should_exit=True;th.join(4)
r=sp.run([sys.executable,'-m','pytest','-q','-p','no:cacheprovider','tests'],capture_output=True,text=True,timeout=120)
(out/'pytest.txt').write_text(r.stdout+r.stderr)
print(r.stdout[-500:]);assert r.returncode==0 and 'passed' in r.stdout
