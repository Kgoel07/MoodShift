import concurrent.futures
from pathlib import Path
import os
import socket
import subprocess
import sys
import time
def binary(name):
    path = os.getenv('MOODSHIFT_REDIS_BIN')
    return str(Path(path) / name) if path else name
with socket.socket() as reserve:
    reserve.bind(('127.0.0.1', 0))
    port = str(reserve.getsockname()[1])
cli = [binary('redis-cli'), '-h', '127.0.0.1', '-p', port]
server = subprocess.Popen([binary('redis-server'), '--bind', '127.0.0.1', '--port', port, '--save', '', '--appendonly', 'no'],
                          stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
lua = sys.argv[1]
def redis(*args):
    return subprocess.check_output([*cli, *map(str,args)], text=True, stderr=subprocess.DEVNULL).strip()
try:
    for _ in range(40):
        if server.poll() is not None:
            raise RuntimeError(server.stderr.read().decode())
        try:
            if redis('PING') == 'PONG': break
        except subprocess.CalledProcessError:
            time.sleep(.08)
    else: raise RuntimeError('Redis startup timed out')
    def hit(scope, limits, ttl=2500):
        keys = [f'{scope}:{kind}' for kind in ('global','minute','installation','ip')]
        now = int(time.time()*1000)
        return int(redis('--eval',lua,*keys,',',*limits,now+ttl,now+ttl,now+ttl,now+ttl,now))
    for i, scope in enumerate(('global','minute','installation','ip')):
        limits=[100]*4
        limits[i]=1
        assert hit(scope, limits)==0
        assert hit(scope, limits)>0
        assert [redis('GET',f'{scope}:{kind}') for kind in ('global','minute','installation','ip')]==['1']*4
        assert 0 < int(redis('PTTL',scope+':global')) <= 2500
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        values=list(pool.map(lambda _: hit('concurrent',[5,100,100,100]), range(40)))
    assert values.count(0)==5 and redis('GET','concurrent:global')=='5'
    assert hit('developer',[1]*4)==0 and hit('public',[1]*4)==0
    assert hit('expiry',[1]*4,150)==0 and hit('expiry',[1]*4,150)>0
    time.sleep(.19)
    assert hit('expiry',[1]*4,150)==0
    print('Redis 6 ran the production Lua: all four limits, 5/40 concurrent admits, independent namespaces and expiry passed.')
finally:
    server.terminate()
    server.wait(timeout=5)
