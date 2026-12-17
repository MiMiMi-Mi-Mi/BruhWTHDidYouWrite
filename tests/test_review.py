"""Exercise the UI in Firefox with a deterministic native response."""
from pathlib import Path
import unittest
from playwright.sync_api import sync_playwright

EXT = Path(__file__).resolve().parents[1] / "extension"

class Review(unittest.TestCase):
    def test_mixed_suggestion_switches_without_second_inference(self):
        for spelling_only in (True,False):
            self.p.set_content('<textarea>It realy work.</textarea>')
            self.p.evaluate("""()=>{window.saved={}; window.sent=[];
              browser.runtime.sendMessage=async msg=>{
                sent.push(msg);
                return {edits:[{before:'realy work',after:'really works',kind:'spelling',why:'Mixed edit.'}]};
              }}""")
            box=self.p.locator('textarea')
            box.focus()
            self.p.keyboard.press('Control+a')
            self.p.add_script_tag(path=str(EXT/'review.js'))
            self.click('Corrected')
            preview=self.p.locator('.body .text')
            self.assertEqual(preview.text_content(),'It really works.')
            self.click('Grammar')
            self.assertEqual(preview.text_content(),'It really work.')
            self.click('Grammar')
            self.click('Spelling')
            self.assertEqual(preview.text_content(),'It realy works.')
            if spelling_only:
                self.click('Spelling')
                self.click('Grammar')
            self.assertEqual(self.p.evaluate('sent.length'),1)
            self.p.keyboard.press('Control+Enter')
            self.assertEqual(box.input_value(),'It really work.' if spelling_only else 'It realy works.')

    def test_english_run_on_and_mislabeled_contraction(self):
        original="The ferry leaves the port meanwhile hes already waiting at the gate."
        expected="The ferry leaves the port. Meanwhile, he's already waiting at the gate."
        box=self.p.locator('textarea')
        box.fill(original)
        self.p.keyboard.press('Control+a')
        self.p.evaluate("""()=>{browser.runtime.sendMessage=async msg=>{
          sent.push(msg);
          return {edits:[{before:'hes',after:"he's",kind:'spelling',why:'Contraction.'}]};
        }}""")
        self.p.add_script_tag(path=str(EXT/'review.js'))
        self.click('Corrected')
        preview=self.p.locator('.body .text')
        self.assertEqual(preview.text_content(),expected)
        self.click('Grammar')
        self.assertEqual(preview.text_content(),original)
        self.assertTrue(self.p.get_by_role('button',name='Apply (Ctrl+Enter)').is_disabled())
        self.click('Grammar')
        self.assertEqual(self.p.evaluate('sent.length'),1)
        self.click('Apply (Ctrl+Enter)')
        self.assertEqual(box.input_value(),expected)

    def test_german_selection_modes(self):
        draft='gestern wurde erklärt wie man ein neues plugin entwickelt in java und eine neue datei erstellt der browsr den wir nutzten ist Firefox Browser'
        expected='Gestern wurde erklärt, wie man ein neues Plugin in Java entwickelt und eine neue Datei erstellt. Der Browser, den wir nutzten, ist Firefox Browser.'
        self.p.evaluate("""()=>{browser.runtime.sendMessage=async msg=>{
          sent.push(msg);
          return {edits:[{before:'browsr',after:'Browser',kind:'spelling',why:'Missing letter.'}]};
        }}""")
        box=self.p.locator('textarea')
        box.fill(draft)
        self.p.keyboard.press('Control+a')
        self.p.add_script_tag(path=str(EXT/'review.js'))
        self.click('Corrected')
        dialog=self.p.get_by_role('dialog')
        self.assertIn(expected,dialog.inner_text())
        self.click('Grammar')
        self.assertIn('Plugin entwickelt in Java und',dialog.inner_text())
        self.click('Grammar')
        self.click('Spelling')
        self.assertIn('plugin in java entwickelt und',dialog.inner_text())
        self.click('Spelling')
        self.assertEqual(self.p.evaluate('sent.length'),1)
        self.p.keyboard.press('Control+Enter')
        self.assertEqual(box.input_value(),expected)

    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.firefox.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setUp(self):
        self.p = self.browser.new_page()
        self.addCleanup(self.p.close)
        self.p.set_content('<textarea>Prefix. It realy work. End.</textarea>')
        self.p.evaluate("""() => {
          window.saved={}; window.sent=[];
          window.browser={storage:{local:{get:async defaults=>({...defaults,...saved}),
            set:async part=>Object.assign(saved,part)}},runtime:{sendMessage: async msg=>{
             sent.push(msg);
             if(msg.type!=='check')return;
             return msg.request.mode==='rewrite'?{rewrite:'It really works!',why:'Emphasis.'}:
               {edits:[{before:'realy',after:'really',kind:'spelling',why:'Double L.'},
                       {before:'work',after:'works',kind:'grammar',why:'Third person.'}]};
          }}};
          const attach = Element.prototype.attachShadow;
          Element.prototype.attachShadow=function(){return attach.call(this,{mode:'open'})};
        }""")
        for file in ['selection','edits','proof','panel']:
            self.p.add_script_tag(path=str(EXT/(file+'.js')))

    def invoke(self):
        self.p.locator('textarea').evaluate('t=>{t.focus();t.setSelectionRange(8,22)}')
        self.p.add_script_tag(path=str(EXT/'review.js'))
        self.p.get_by_role('dialog').wait_for()

    def click(self,name):
        self.p.get_by_role('button',name=name,exact=True).click(timeout=2500)

    def test_local_checks_and_explicit_rewrite(self):
        box=self.p.locator("textarea")
        box.fill("ich habe gesten ein guten film gesehen weil ich zeit hatte")
        self.p.keyboard.press("Control+a")
        self.p.evaluate("""()=>{
          window.saved={mode:'rewrite',ai:{active:'deepseek',entries:{deepseek:{}}}};
          browser.runtime.sendMessage=async msg=>{
            sent.push(msg);
            return msg.request.mode==='rewrite' ? {rewrite:'Test.',why:'Test'} : {edits:[],proof:{}};
          };
        }""")
        self.p.add_script_tag(path=str(EXT/'review.js'))
        self.click("Corrected")
        preview=self.p.locator(".body .text")
        self.assertEqual(preview.text_content(),"Ich habe gestern einen guten Film gesehen, weil ich Zeit hatte.")
        self.assertEqual(self.p.evaluate("sent[0].provider"),"local")
        self.assertEqual(self.p.evaluate("sent[0].request.mode"),"proofread")
        self.click("Grammar")
        self.click("Capitalization")
        self.click("Punctuation")
        self.assertEqual(preview.text_content(),"ich habe gestern ein guten film gesehen weil ich zeit hatte")
        self.click("Grammar")
        self.click("Spelling")
        self.assertEqual(preview.text_content(),"ich habe gesten einen guten film gesehen weil ich zeit hatte")
        self.click("Punctuation")
        self.click("Grammar")
        self.assertEqual(preview.text_content(),"ich habe gesten ein guten film gesehen, weil ich zeit hatte.")
        self.click("Capitalization")
        self.click("Punctuation")
        self.assertEqual(preview.text_content(),"Ich habe gesten ein guten Film gesehen weil ich Zeit hatte")
        self.assertEqual(self.p.evaluate("sent.length"),1)
        self.click("Rewrite")
        self.assertEqual(self.p.evaluate("sent[1].provider"),"deepseek")
        self.assertEqual(self.p.evaluate("sent[1].request.mode"),"rewrite")

    def test_punctuation_switch(self):
        box=self.p.locator("textarea")
        box.fill("Ich hoffe dass du kommst")
        self.p.keyboard.press("Control+a")
        self.p.evaluate("()=>{browser.runtime.sendMessage=async msg=>{sent.push(msg);return {edits:[]}}}")
        self.p.add_script_tag(path=str(EXT/"review.js"))
        self.click("Corrected")
        preview=self.p.locator(".body .text")
        self.assertEqual(preview.text_content(),"Ich hoffe, dass du kommst.")
        self.click("Punctuation")
        self.assertEqual(preview.text_content(),"Ich hoffe dass du kommst")
        self.click("Punctuation")
        self.assertEqual(self.p.evaluate("sent.length"),1)
        self.p.keyboard.press("Control+Enter")
        self.assertEqual(box.input_value(),"Ich hoffe, dass du kommst.")

    def test_selective_apply(self):
        self.invoke()
        self.assertEqual(self.p.evaluate("sent[0].request.text"),'It realy work.')
        self.click("Learn")
        self.click("Grammar")
        self.assertEqual(self.p.evaluate("sent.length"),1)
        self.p.keyboard.press("Control+Enter")
        self.assertEqual(self.p.locator('textarea').input_value(),'Prefix. It really work. End.')
        self.assertEqual(self.p.get_by_role('dialog').count(),0)
        self.assertEqual(self.p.evaluate('saved'),dict(grammar=False,view='learn',mode='proofread'))

    def test_dictionary_and_cache(self):
        self.invoke()
        self.click("Always ignore")
        self.assertEqual(self.p.evaluate("saved.dictionary[0].word"),"realy")
        self.p.keyboard.press("Escape")
        self.invoke()
        self.assertEqual(self.p.evaluate("sent[1].request.protected"),['realy'])
        self.p.keyboard.press('Control+Enter')
        self.assertEqual(self.p.locator("textarea").input_value(),'Prefix. It realy works. End.')

    def test_rewrite_and_stale(self):
        self.invoke()
        self.click('Rewrite')
        self.click('Rewrite')
        self.assertEqual(self.p.evaluate("sent.length"),2)
        self.p.locator('textarea').evaluate("t=>t.value='A new draft'")
        self.p.keyboard.press('Control+Enter')
        self.assertEqual(self.p.locator("textarea").input_value(),'A new draft')
        self.p.keyboard.press('Escape')
        self.assertEqual(self.p.get_by_role('dialog').count(),0)

    def test_composer_shortcut_button_and_undo(self):
        for shortcut in [True,False]:
            self.p.set_content('<div class="ProseMirror" id="prompt-textarea" contenteditable="true"><p>It realy work.</p></div>')
            box = self.p.locator('#prompt-textarea')
            box.focus()
            self.p.keyboard.press("Control+a")
            self.p.add_script_tag(path=str(EXT/'review.js'))
            self.p.get_by_role('dialog').wait_for(timeout=2000)
            if shortcut:
                self.p.keyboard.press('Control+Enter')
            else:
                self.click('Apply (Ctrl+Enter)')
            self.assertEqual(box.text_content(), 'It really works.')
            self.p.keyboard.press('Control+z')
            self.assertEqual(box.text_content(), 'It realy work.')

    def test_composer_changed_or_multiline(self):
        for multiline in [True,False]:
            self.p.set_content('<div class="ProseMirror" contenteditable="true"><p>It realy work.</p>'+
                               ('<p>Next paragraph</p>' if multiline else '')+'</div>')
            box = self.p.locator('.ProseMirror')
            box.focus()
            self.p.keyboard.press("Control+a")
            self.p.add_script_tag(path=str(EXT/'review.js'))
            self.p.get_by_role('dialog').wait_for(timeout=2000)
            if not multiline:
                box.evaluate("el=>el.textContent='Updated text'")
            self.p.keyboard.press("Control+Enter")
            if multiline:
                self.assertEqual(self.p.evaluate("sent.at(-1).request.text"),'It realy work.\nNext paragraph')
                self.assertEqual(box.inner_html(),'<p>It really works.</p><p>Next paragraph</p>')
            else:
                self.assertTrue(self.p.get_by_role('button',name='Apply (Ctrl+Enter)').is_disabled())
                self.assertEqual(box.text_content(),'Updated text')
            self.p.keyboard.press('Escape')

    def test_composer_without_prosemirror_class(self):
        for attrs in ['role="textbox"', 'data-lexical-editor="true"', 'data-gramm_editor="true"', 'data-slate-editor="true"']:
            self.p.set_content(f'<div id="prompt-textarea" contenteditable="true" {attrs}><p><span>It rea</span><span>ly work.</span><br></p></div>')
            box = self.p.locator('#prompt-textarea')
            box.focus()
            self.p.keyboard.press("Control+a")
            self.p.add_script_tag(path=str(EXT/'review.js'))
            self.p.get_by_role('dialog').wait_for(timeout=2000)
            self.assertTrue(self.p.get_by_role('button',name='Apply (Ctrl+Enter)').is_enabled())
            self.p.keyboard.press("Control+Enter")
            self.assertEqual(box.text_content(), 'It really works.')

    def test_wrapped_partial_and_readonly(self):
        for readonly in ['false','true']:
            self.p.set_content(f'<div role="textbox" contenteditable="true" aria-readonly="{readonly}"><p>Prefix. <span>It realy work.</span> End.</p></div>')
            box=self.p.locator('[role=textbox]')
            box.evaluate("e=>{e.focus(); const r=document.createRange(); r.selectNodeContents(e.querySelector('span'));getSelection().removeAllRanges();getSelection().addRange(r)}")
            self.p.add_script_tag(path=str(EXT/'review.js'))
            self.p.get_by_role('dialog').wait_for(timeout=2000)
            self.assertEqual(self.p.evaluate("sent.at(-1).request.text"),'It realy work.')
            self.p.keyboard.press("Control+Enter")
            self.assertEqual(box.text_content(), 'Prefix. It really works. End.' if readonly=='false' else 'Prefix. It realy work. End.')
            self.p.keyboard.press('Escape')

    def test_entire_draft_one_request(self):
        lines=[
            'i press crtl + shift + k when i use the toolbar and tables.',
            'The chart shows water usage could be clearer.',
            'The graph is red i know it doesnt match the legend.'
        ]
        self.p.set_content('<div id="prompt-textarea" contenteditable="true">'+''.join('<p>'+line+'</p>' for line in lines)+'</div>')
        self.p.evaluate("""() => {browser.runtime.sendMessage=async msg=>{
          sent.push(msg);
          return {edits:[{before:'usage could',after:'usage. It could',kind:'grammar',why:'Start a new sentence.'},
                         {before:'red i know',after:'red. I know',kind:'grammar',why:'Separate two independent clauses.'}]};
        }}""")
        box=self.p.locator('#prompt-textarea')
        box.focus()
        self.p.keyboard.press("Control+a")
        self.p.add_script_tag(path=str(EXT/'review.js'))
        self.p.get_by_role('dialog').wait_for(timeout=2000)
        self.assertEqual(self.p.evaluate("sent.length"),1)
        self.assertEqual(self.p.evaluate("sent[0].request.text"),'\n'.join(lines))
        self.assertIn('whole draft',self.p.evaluate("sent[0].request.instructions"))
        self.click('Apply (Ctrl+Enter)')
        paragraphs=box.locator('p').all_text_contents()
        self.assertEqual(len(paragraphs),3)
        self.assertIn('I press Ctrl+Shift+K when I use',paragraphs[0])
        self.assertIn('usage. It could',paragraphs[1])
        self.assertEqual(paragraphs[2],"The graph is red. I know it doesn't match the legend.")

    def test_dictionary_fallback_and_combined_toggle(self):
        for error in [False, True]:
            self.p.set_content('<textarea>A difefrent colors.</textarea>')
            self.p.evaluate("""fail=>{browser.runtime.sendMessage=async msg=>{
              sent.push(msg);
              const spell=[{before:'difefrent',after:'different',why:'Swap letters.',start:2,end:11}];
              return fail?{error:'Model unavailable',spell}:{spell,edits:[
                {before:'A difefrent colors',after:'A difefrent color',kind:'grammar',why:'Agreement.'}]}
            }}""",error)
            box=self.p.locator('textarea')
            box.focus()
            self.p.keyboard.press("Control+a")
            self.p.add_script_tag(path=str(EXT/'review.js'))
            self.p.get_by_role('dialog').wait_for(timeout=2000)
            if error:
                self.assertIn('Local rules only',self.p.get_by_role('dialog').inner_text())
            else:
                self.click("Corrected")
                self.assertIn('A different color.',self.p.get_by_role('dialog').inner_text())
                self.click("Spelling")
                self.assertIn('A difefrent color.',self.p.get_by_role('dialog').inner_text())
                self.click("Spelling")
                self.click("Grammar")
            self.click('Apply (Ctrl+Enter)')
            self.assertEqual(box.input_value(),'A different colors.')

if __name__ == '__main__':
    unittest.main()
