#!/usr/bin/python3.12
"""What an iPhone does and a test browser does not: a page that takes too much memory is killed, and the same tab loads it again by itself. So does this little browser
(Safari's engine on Linux), and it says what the game knows about it each time it comes up. Proof for src/core/guard.ts.
   tools/reload.py <build> [--limit 1000] [--lives 5] [--kill 30] [--query '?full&phone'] [--drive 40] [--hide] [--shots folder] [--calm]
   --limit    MB for the whole browser, as in tools/phone.mjs     --lives   how many times the page may start
   --kill     so many seconds after PLAY the page is killed, whatever it uses, the way iOS does it. Without it the page has to run into the limit by itself
   --drive    lets the robot play so many seconds first, in quick time, so that there is something to lose
   --hide     puts the browser into the background before that: such a death says nothing about the game, and the run is still paid
   --calm     does not tap PLAY: a page that dies must do it on its own
Needs once: apt-get install webkit2gtk-driver xvfb python3-gi gir1.2-webkit2-4.1, root, and memory cgroups (v1)."""
import argparse, functools, http.server, json, os, random, subprocess, sys, threading, time
A = argparse.ArgumentParser(usage=__doc__); A.add_argument('build'); A.add_argument('--limit', type=int, default=1000); A.add_argument('--lives', type=int, default=5); A.add_argument('--kill', type=float, default=0); A.add_argument('--query', default='?full&phone'); A.add_argument('--shots', default=''); A.add_argument('--calm', action='store_true'); A.add_argument('--hide', action='store_true'); A.add_argument('--drive', type=int, default=0); A = A.parse_args()
screen = random.randint(3200, 5200); X = subprocess.Popen(['Xvfb', f':{screen}', '-screen', '0', '2200x2200x24', '-nolisten', 'tcp'], stderr=subprocess.DEVNULL); time.sleep(.8)
box = f'/sys/fs/cgroup/memory/tlc/r{os.getpid()}'; os.makedirs(box, exist_ok=True)
def put(f, v): open(f'{box}/{f}', 'w').write(str(v))
def used(): return round(int(open(f'{box}/memory.usage_in_bytes').read()) / 1048576)
put('memory.limit_in_bytes', A.limit << 20); put('cgroup.procs', os.getpid())
for k in [k for k in os.environ if k.lower().endswith('_proxy')]: del os.environ[k]
os.environ.update(DISPLAY=f':{screen}', LIBGL_ALWAYS_SOFTWARE='1', GDK_BACKEND='x11', GDK_SCALE='2', NO_AT_BRIDGE='1', WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS='1')
class Files(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
S = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Files, directory=os.path.abspath(A.build))); threading.Thread(target=S.serve_forever, daemon=True).start()
import gi; gi.require_version('Gtk', '3.0'); gi.require_version('WebKit2', '4.1'); from gi.repository import GLib, Gtk, WebKit2
t0 = time.time(); life, up, done, tried, ready_at, played_at = 1, False, False, False, 0., 0.
def say(*a): print(f'{time.time() - t0:5.0f} s', *a, flush=True)
win = Gtk.Window(); win.set_default_size(844, 390); view = WebKit2.WebView(); s = view.get_settings(); s.set_enable_webgl(True); s.set_hardware_acceleration_policy(WebKit2.HardwareAccelerationPolicy.ALWAYS); win.add(view); win.show_all()
STATE = '''(()=>{const S=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return e.name}},G=window.__wl?.g,B=S('wreckline.guard')??{},t=q=>document.querySelector(q)?.innerText||undefined;
return JSON.stringify({ready:!!window.__ready,bar:document.getElementById('msg')?.textContent||undefined,screen:G?.ui?.screen,playing:G?.playing,line:t('#ti-guard'),plain:t('#plain')?.slice(0,120),lost:t('#lostpic'),light:B.light,row:B.row,good:B.good,kills:B.kills?.map(k=>k.doing),mark:S('wreckline.mark')?.doing,run:S('wreckline.run')?.score,scrap:G?.save.d.scrap,runs:G?.save.d.stats.runs})})()'''
def end(): X.kill(); S.shutdown(); os._exit(0)
def died(v, why):
    global life, up, done, played_at
    say(f'KILLED ({why.value_nick})'); life += 1; up = done = False; played_at = 0
    if life > A.lives: say('enough'); return end()
    win.show_all(); GLib.timeout_add(700, lambda: (say(f'-- life {life}: the browser loads it again'), v.reload()) and False)
def shot(name):
    if A.shots: subprocess.run(['import', '-window', 'root', '-display', f':{screen}', '-crop', '1688x780+0+0', f'{A.shots}/{name}.png'], stderr=subprocess.DEVNULL)
def click(css): say('tap', css); view.evaluate_javascript(f'document.querySelector({json.dumps(css)})?.click()', -1, None, None, None, None)
def look():
    def got(v, r):
        global up, done, ready_at, played_at, tried
        try: q = json.loads(v.evaluate_javascript_finish(r).to_string())
        except Exception: return
        if q.get('ready') and not up: up = True; ready_at = time.time(); say(used(), 'MB, up:', {k: x for k, x in q.items() if x is not None})
        if up and not done and time.time() - ready_at > 6:
            done = True; shot(f'life{life}')
            if q.get('plain') and tried: say('PLAIN PAGE again: it stays there'); GLib.timeout_add_seconds(20, lambda: (say('nothing has loaded itself again'), end()))
            elif q.get('plain'): say('PLAIN PAGE, no game:', q['plain'].replace('\n', ' ')); tried = True; up = done = False; click('#plain button')
            elif not A.calm:
                click('#ui .s-title .play'); played_at = time.time()
                if A.drive: GLib.timeout_add(1500, lambda: view.evaluate_javascript(f'(()=>{{const W=__wl,g=W.g;W.bot(true);g.manual=true;for(let i=0;i<{A.drive * 60};i++)g.frame(1/60,false);g.manual=false}})()', -1, None, None, None, None) and False)
        if played_at and not A.kill and time.time() - played_at > 25: say(used(), 'MB, ALIVE:', q); end()
        if played_at and A.kill and time.time() - played_at > A.kill:
            played_at = 0; say(used(), 'MB, playing:', q)
            if A.hide: win.hide(); say('in the background now'); GLib.timeout_add(9000, lambda: view.evaluate_javascript('document.visibilityState+", mark "+localStorage.getItem("wreckline.mark")', -1, None, None, None, lambda v, r: say('the page says:', v.evaluate_javascript_finish(r).to_string())) and False)
            GLib.timeout_add(15000 if A.hide else 0, lambda: subprocess.run(['pkill', '-9', '-P', str(os.getpid()), '-f', 'WebKitWebProcess']) and False)
    view.evaluate_javascript(STATE, -1, None, None, None, got); return True
view.connect('web-process-terminated', died); GLib.timeout_add(1000, look); GLib.timeout_add_seconds(900, end)
say(f'-- life 1, {A.limit} MB'); view.load_uri(f'http://127.0.0.1:{S.server_address[1]}/{A.query}'); Gtk.main()
