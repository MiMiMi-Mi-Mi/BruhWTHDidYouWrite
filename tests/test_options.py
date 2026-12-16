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
          dictionary:[{word:'QuilleX',rule:'protect',replacement:''}]};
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

    def test_reject_invalid_backup(self):
        old=self.p.evaluate('window.saved')
        data=self.backup()
        data['settings']['dictionary'][0]['rule']='invalid'
        self.restore(data)
        self.assertEqual(self.p.evaluate('window.saved'),old)
        self.assertIn('failed',self.p.locator('#feedback').inner_text())

    def test_last_check_stays_enabled(self):
        self.p.locator('#grammar').uncheck()
        self.p.locator('#spelling').click()
        self.assertTrue(self.p.locator('#spelling').is_checked())
        self.assertFalse(self.p.evaluate('window.saved.grammar'))
