"""One-shot integration test on Linux. Use a disposable HOME with BruhWTHDidYouWrite installed."""
import http.server, json, os, socket, subprocess, tempfile, threading, time
from pathlib import Path


draft='gestern wurde erklärt wie man ein neues plugin entwickelt in java und eine neue datei erstellt der browsr den wir nutzten ist Firefox Browser'
expected='Gestern wurde erklärt, wie man ein neues Plugin in Java entwickelt und eine neue Datei erstellt. Der Browser, den wir nutzten, ist Firefox Browser.'

if os.environ.get('BRUHWTH_TEST_LANGUAGE')=='en':
    draft="The ferry leaves the port meanwhile hes already waiting at the gate."
    expected="The ferry leaves the port. Meanwhile, he's already waiting at the gate."

if os.environ.get('BRUHWTH_TEST_LANGUAGE')=='mixed':
    draft="Meine Schwester sind sehr mude. Please check the logs. Ich habe den Bug gefixt. She have two cats."
    expected="Meine Schwester ist sehr müde. Please check the logs. Ich habe den Bug gefixt. She has two cats."

class Fixture(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-Type','text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(('<textarea id="draft" autofocus>Prefix. '+draft+' End.</textarea>').encode())

def main():
    binary=os.environ['BRUHWTH_TEST_FIREFOX']
    if not Path(binary).is_absolute():
        raise ValueError('Provide an absolute path to the test Firefox executable.')
    with tempfile.TemporaryDirectory() as profile:
        server=http.server.HTTPServer(('127.0.0.1',0),Fixture)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        with socket.socket() as test:
            test.bind(('127.0.0.1',0))
            port=test.getsockname()[1]
        Path(profile,'user.js').write_text(f'user_pref("marionette.port", {port});\nuser_pref("browser.shell.checkDefaultBrowser",false);')
        ff=subprocess.Popen([binary,'--headless','--marionette','--remote-allow-system-access','--no-remote','--profile',profile,'about:blank'],stdout=subprocess.DEVNULL)
        try:
            for _ in range(150):
                try:
                    sock=socket.create_connection(('127.0.0.1',port),timeout=30)
                    break
                except ConnectionRefusedError: time.sleep(.1)
            else: raise TimeoutError('No test browser')
            with sock, sock.makefile('rb') as stream:
                def read():
                    size=b''
                    while (c:=stream.read(1))!=b':':
                        if not c: raise EOFError
                        size+=c
                    return json.loads(stream.read(int(size)))
                read()
                def call(name,**args):
                    raw=json.dumps([0,1,name,args]).encode()
                    sock.sendall(str(len(raw)).encode()+b':'+raw)
                    _,_,error,result=read()
                    if error: raise RuntimeError(error)
                    return result
                def js(script):
                    return call('WebDriver:ExecuteScript',script=script,args=[],newSandbox=True)['value']
                def press(*keys):
                    actions=[{'type':'keyDown','value':x} for x in keys]+[{'type':'keyUp','value':x} for x in reversed(keys)]
                    call('WebDriver:PerformActions',actions=[{'type':'key','id':'keys','actions':actions}])
                print(call('WebDriver:NewSession',capabilities={'alwaysMatch':{}})['capabilities']['browserVersion'])
                print(call('Addon:Install',path=str(Path('BruhWTHDidYouWrite-unsigned.zip').resolve()),temporary=True))
                call('WebDriver:Navigate',url=f'http://127.0.0.1:{server.server_port}/')
                js("const t=document.querySelector('textarea');t.focus();t.setSelectionRange(8,t.value.length-5)")
                time.sleep(1)
                call("Marionette:SetContext",value="chrome")
                # The shortcut must be sent to the browser, not the content frame.
                press('\ue009','\ue008',' ')
                call("Marionette:SetContext",value="content")
                time.sleep(1)
                print(js("return [...document.documentElement.children].map(c=>c.tagName)"),flush=True)
                assert js("return !!document.documentElement.querySelector(':scope > div')")
                for _ in range(75):
                    time.sleep(2)
                    press('\ue009','\ue007')
                    result=js("return document.querySelector('textarea').value")
                    if result!='Prefix. '+draft+' End.':break
                print(result)
                assert result=='Prefix. '+expected+' End.'
        finally:
            ff.terminate()
            ff.wait(timeout=15)
            server.shutdown()
            server.server_close()
if __name__=='__main__':main()
