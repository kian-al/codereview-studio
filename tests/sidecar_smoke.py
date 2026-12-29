from pathlib import Path
import tempfile,hashlib,subprocess,platform,json,concurrent.futures,sqlite3,sys,os
host=Path(sys.argv[1]).resolve()
if not __debug__ or not host.is_file(): raise RuntimeError('Smoke checks require assertions and an executable')
print('OS',platform.platform(),'binary',host.name,hashlib.sha256(host.read_bytes()).hexdigest())
print('workflow source', os.environ.get('GITHUB_SHA', 'local, see build record'))
with tempfile.TemporaryDirectory(prefix='crs-smoke-') as folder, concurrent.futures.ThreadPoolExecutor(1) as pool:
    for attempt in (1,2,3):
        proc=subprocess.Popen([str(host),'--data-dir',folder],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
        try:
            def send(id,method,**params):
                proc.stdin.write((json.dumps(dict(jsonrpc="2.0",id=id,method=method,params=params))+'\n').encode())
                proc.stdin.flush()
            def read():
                line=pool.submit(proc.stdout.readline).result(20)
                assert line.endswith(b'\n') and b'\r' not in line
                reply=json.loads(line)
                assert reply['jsonrpc']=='2.0' and set(reply)=={'id','result','jsonrpc'}
                return reply['id'],reply['result']
            send(1,'system.initialize',protocolVersion='1.0',clientVersion='smoke',maxFrameBytes=4096)
            key,hello=read()
            assert key==1 and hello['protocolVersion']=='1.0'
            send(2,'storage.status')
            send(3,'system.health')
            both=dict([read(),read()])
            assert both[2]['launchCount']==both[3]['launchCount']==attempt and both[3]['ok']
            if attempt==2:
                proc.kill()
                assert proc.wait(10) != 0
            else:
                send(4,'system.shutdown',timeoutMs=3000)
                key,ack=read()
                assert key==4 and ack['walCheckpointed'] and ack['ok']
                assert proc.wait(10)==0
            print('launch',attempt,'correlated',list(both),'sqlite',both[2]['sqliteVersion'],'forced',attempt==2,'exit',proc.returncode)
        finally:
            if proc.poll() is None:proc.kill();proc.wait(10)
            proc.stdin.close();proc.stdout.close()
    db=sqlite3.connect((Path(folder)/'verification.sqlite').as_uri()+'?mode=ro',uri=True)
    try:
        assert db.execute('pragma integrity_check').fetchall()==[('ok',)]
        assert db.execute('select launches from startup').fetchall()==[(3,)]
        print('SQLite integrity ok, persisted launches 3')
    finally: db.close()
