"""Firefox preferences and backup regression tests using a disposable storage adapter."""
from pathlib import Path
import json
import unittest
from playwright.sync_api import sync_playwright

class Settings(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pw=sync_playwright().start()
        cls.browser=cls.pw.firefox.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.p=self.browser.new_page()
        self.addCleanup(self.p.close)
        self.p.set_default_timeout(4000)
        self.p.add_init_script("""window.saved={language:'de',instructions:'Keep acronyms.',
          dictionary:[{word:'Example',rule:'protect',replacement:''}]};
          window.key='Ctrl+Shift+K';
          window.browser={storage:{local:{get:async d=>({...d,...saved}),set:async d=>Object.assign(saved,d)},
            onChanged:{addListener(){}}},commands:{getAll:async()=>[{name:'check-selection',shortcut:key}],
            update:async c=>{window.key=c.shortcut}}};""")
        self.p.goto((Path(__file__).resolve().parents[1]/'extension/options.html').as_uri())
        self.p.wait_for_function("document.querySelector('#language').value==='de'")

    def backup(self):
        with self.p.expect_download() as download:
            self.p.locator('#backup').click()
        return json.loads(download.value.path().read_text())

    def restore(self, data):
        self.p.locator('#backupFile').set_input_files(
            dict(name='backup.json',mimeType='application/json',buffer=json.dumps(data).encode()))
        self.p.locator('#feedback').wait_for()

    def test_roundtrip(self):
        data=self.backup()
        self.p.evaluate("window.saved={}; window.key=''")
        self.p.once('dialog',lambda dialog:dialog.accept())
        self.restore(data)
        self.assertEqual(self.p.evaluate('window.saved'),data['settings'])
        self.assertEqual(self.p.evaluate('window.key'),'Ctrl+Shift+K')

    def test_import_previous_brand_skips_connections(self):
        data=self.backup()
        self.assertEqual(data['format'],'BruhWTHDidYouWrite/1')
        data['format']='PreviousName/1'
        data['settings']['ai']={'active':'deepseek'}
        self.p.evaluate('window.saved={}')
        self.p.once('dialog',lambda dialog:dialog.accept())
        self.restore(data)
        self.assertEqual(self.p.evaluate('window.saved.dictionary'),data['settings']['dictionary'])
        self.assertNotIn('ai', self.p.evaluate('window.saved'))

    def test_reject_invalid_backup(self):
        old=self.p.evaluate('window.saved')
        data=self.backup()
        data['settings']['dictionary'][0]['rule']='invalid'
        self.restore(data)
        self.assertEqual(self.p.evaluate('window.saved'),old)
        self.assertIn('failed',self.p.locator('#feedback').inner_text())

    def test_last_check_stays_enabled(self):
        self.p.locator('#punctuation').uncheck()
        self.p.locator('#capitalization').uncheck()
        self.p.locator('#grammar').uncheck()
        self.p.locator('#spelling').click()
        self.assertTrue(self.p.locator('#spelling').is_checked())
        self.assertFalse(self.p.evaluate('window.saved.grammar'))

    def prepare_cloud(self):
        self.p.evaluate("""()=>{
          window.requests=[];
          browser.permissions={request:async()=>true};
          browser.runtime={sendMessage:async msg=>{
            requests.push([msg.action,msg.provider,Boolean(msg.key)]);
            if(msg.key==='invalid-example')return {error:'API key rejected.'};
            const ai=structuredClone(saved.ai || {active:'local',entries:{}});
            if(msg.action==='connect'){
              ai.active=msg.provider;
              ai.entries[msg.provider]={model:'standard',models:['standard','fast']};
            }else if(msg.action==='disconnect'){
              delete ai.entries[msg.provider];ai.active='local';
            }else if(msg.action==='model')ai.entries[msg.provider].model=msg.model;
            else ai.active=msg.provider;
            saved.ai=ai;
            return {ok:true,ai};
          }};
        }""")
        self.p.locator('a[href="#model"]').click()
        self.p.select_option('#provider','deepseek')

    def test_connections_and_private_export(self):
        self.prepare_cloud()
        for provider,name in [('deepseek','DeepSeek'),('openai','OpenAI'),('gemini','Gemini'),('claude','Claude')]:
            self.p.select_option('#provider',provider)
            self.assertIn(name,self.p.inner_text('#warningText'))
            self.p.fill('#apiKey','example-only-value')
            self.p.get_by_role('button',name='Connect',exact=True).click()
            self.p.locator('#disconnect').wait_for()
            self.assertEqual(self.p.inner_text('#connectedTo'),'Connected to '+name)
            self.assertEqual(self.p.locator('#apiKey').count(),0)
            self.assertNotIn('example-only-value',self.p.content())
        self.p.select_option('#modelId','fast')
        self.p.select_option('#provider','deepseek')
        self.p.click('#activate')
        self.assertIn('DeepSeek',self.p.inner_text('#activeProvider'))
        self.p.click('#disconnect')
        self.p.locator('#apiKey').wait_for()
        self.assertEqual(self.p.input_value('#apiKey'),'')
        self.assertEqual(self.p.evaluate('saved.ai.active'),'local')
        self.assertNotIn('deepseek',self.p.evaluate('saved.ai.entries'))
        self.p.select_option('#provider','claude')
        self.assertEqual(self.p.input_value('#modelId'),'fast')
        self.p.locator('a[href="#writing"]').click()
        data=self.backup()
        self.assertNotIn('ai',data['settings'])
        self.assertNotIn('example-only-value',json.dumps(data))

    def test_failed_connection_clears_input(self):
        self.prepare_cloud()
        self.p.fill('#apiKey','invalid-example')
        self.p.press('#apiKey','Enter')
        self.p.wait_for_function("document.querySelector('#providerResult').textContent.includes('rejected')")
        self.assertEqual(self.p.input_value('#apiKey'),'')
        self.assertNotIn('ai',self.p.evaluate('saved'))
        self.p.evaluate("browser.permissions.request=async()=>false")
        self.p.fill('#apiKey','example-only-value')
        self.p.press('#apiKey','Enter')
        self.p.wait_for_function("document.querySelector('#providerResult').textContent.includes('declined')")
        self.assertEqual(self.p.evaluate('requests.length'),1)
        self.assertEqual(self.p.input_value('#apiKey'),'')
