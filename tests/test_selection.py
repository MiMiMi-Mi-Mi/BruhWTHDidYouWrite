"""Selection integration tests. Run with python3 tests/test_selection.py."""
from pathlib import Path
import unittest

from playwright.sync_api import sync_playwright


class SelectionTest(unittest.TestCase):
    def test_private_interior_and_early_copy_only(self):
        for tag in ['span data-private', 'span data-sensitive', 'span hidden', 'span id="otp"']:
            for edit in ['contenteditable', '']:
                self.setup_page(f'<div id="editor" {edit}>first<b>bold</b><{tag}>private</span>last</div>')
                self.assertTrue(self.page.evaluate("""() => {
                  getSelection().selectAllChildren(editor);
                  return QuillSelection.capture()===null;
                }"""))

    def test_new_private_boundary_invalidates_apply(self):
        self.setup_page('<div id="editor" contenteditable>one<span>two</span>three</div>')
        self.assertFalse(self.page.evaluate("""() => {
          getSelection().selectAllChildren(editor);
          const session=QuillSelection.capture();
          editor.querySelector('span').dataset.private='';
          return session.apply('changed');
        }"""))
        self.assertEqual(self.page.locator('#editor').text_content(),'onetwothree')

    @classmethod
    def setUpClass(cls):
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.firefox.launch()
        cls.page = cls.browser.new_page()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()

    def setup_page(self, markup):
        self.page.set_content(markup + '<button id="panel">Panel</button>')
        self.page.add_script_tag(path=str(Path(__file__).resolve().parents[1] / "extension/selection.js"))

    def field(self, markup):
        self.setup_page(markup)
        return self.page.evaluate("""() => {
          editor.focus(); editor.setSelectionRange(4,7);
          window.saved = QuillSelection.capture();
          panel.focus(); return saved?.text;
        }""")

    def rich(self, markup):
        self.setup_page(markup)
        return self.page.evaluate("""() => {
          editor.focus();
          getSelection().setBaseAndExtent(editor.firstChild,4,editor.lastChild,7);
          window.saved=QuillSelection.capture();
          panel.focus(); return saved.text;
        }""")

    def test_selected_slice_only(self):
        for markup in ['<textarea id="editor">foo teh end</textarea>', '<input id="editor" value="foo teh end">']:
            self.assertEqual(self.field(markup), 'teh')
            self.assertTrue(self.page.evaluate("saved.apply('the')"))
            self.assertFalse(self.page.evaluate("saved.apply('two')"))
            self.assertEqual(self.page.locator("#editor").input_value(), 'foo the end')
            self.assertEqual(self.page.evaluate("editor.selectionStart"), 7)

    def test_guards(self):
        for attr in ['type="password"', 'autocomplete="one-time-code"', 'autocomplete="cc-number"',
                     'name="cardNumber"', 'aria-label="Security code"', 'name="password"', 'name="otp"']:
            self.assertIsNone(self.field(f'<input id="editor" {attr} value="foo teh end">'))
        self.field('<input id="editor" readonly value="foo teh end">')
        self.assertFalse(self.page.evaluate('saved.canApply'))
        self.assertFalse(self.page.evaluate("saved.apply('the')"))
        self.page.evaluate("editor.focus(); editor.setSelectionRange(2,2)")
        self.assertIsNone(self.page.evaluate("QuillSelection.capture()"))

    def test_stale(self):
        for mutation in ["editor.value='new text'", "editor.setSelectionRange(2,4)", "editor.remove()",
                         "editor.addEventListener('beforeinput',e=>e.preventDefault())",
                         "editor.addEventListener('beforeinput',()=>editor.value='changed')",
                         "editor.dispatchEvent(new Event('input'))", "saved.cleanup()"]:
            self.field('<input id="editor" value="foo teh end">')
            self.page.evaluate(mutation)
            self.assertFalse(self.page.evaluate("saved.apply('the')"), mutation)

    def test_contenteditable(self):
        markup = '<div id="editor" contenteditable>foo teh end</div>'
        self.assertEqual(self.rich(markup), 'teh')
        self.assertTrue(self.page.evaluate("saved.apply('the')"))
        self.assertEqual(self.page.locator('#editor').text_content(), "foo the end")
        self.rich(markup)
        self.page.evaluate("editor.textContent='Updated text'")
        self.assertFalse(self.page.evaluate("saved.apply('the')"))
        self.rich('<div id="editor" contenteditable>foo teh <b>bar</b> another</div>')
        self.assertFalse(self.page.evaluate('saved.canApply'))
        self.rich('<div id="editor" class="CodeMirror" contenteditable>foo teh end</div>')
        self.assertFalse(self.page.evaluate('saved.canApply'))
        self.rich('<div id="editor">foo teh end</div>')
        self.assertFalse(self.page.evaluate('saved.canApply'))

    def test_restore_and_limits(self):
        self.field('<input id="editor" maxlength="11" value="foo teh end">')
        self.assertFalse(self.page.evaluate("saved.apply('longer')"))
        self.assertTrue(self.page.evaluate("saved.restore()"))
        self.assertTrue(self.page.evaluate("document.activeElement===editor && editor.selectionEnd===7"))
        self.assertFalse(self.page.evaluate("saved.apply('a\\nb')"))

    def test_move_selection_and_focus_shadow_host(self):
        markup = '<div id="editor" contenteditable>foo teh end</div>'
        self.rich(markup)
        self.page.evaluate("""() => {
          editor.focus(); getSelection().setBaseAndExtent(editor.firstChild,0,editor.firstChild,3);
          panel.focus();
        }""")
        self.assertFalse(self.page.evaluate("saved.apply('the')"))
        self.rich(markup)
        self.page.evaluate("""() => {
          const root = document.body.appendChild(document.createElement('div')).attachShadow({mode:'closed'});
          root.appendChild(document.createElement('button')).focus();
        }""")
        self.assertTrue(self.page.evaluate("saved.apply('the')"))


    def test_partial_multiline_preserves_neighbors(self):
        for middle,separator in [("</p><p><br></p><p>","\n\n"),("<br>","\n"),("<br><br>","\n\n"),("\n","\n")]:
            self.setup_page('<div id="editor" contenteditable><p>Before bad'+middle+'txt after</p></div>')
            selected=self.page.evaluate("""() => {
              editor.focus();
              let a=editor.firstChild.firstChild,b=editor.lastChild.lastChild;
              getSelection().setBaseAndExtent(a,7,b,b.length-6);
              window.saved=QuillSelection.capture();
              return saved.text;
            }""")
            self.assertEqual(selected,'bad'+separator+'txt')
            self.assertFalse(self.page.evaluate("saved.apply('merged lines')"))
            self.assertTrue(self.page.evaluate("value=>saved.apply(value)",'Good'+separator+'text'))
            self.assertEqual(self.page.locator('#editor').inner_html(),'<p>Before Good'+middle+'text after</p>')

    def test_multiline_edit_during_review(self):
        self.setup_page('<div id="editor" contenteditable><p>first</p><p>second</p></div>')
        self.page.evaluate("""() => {editor.focus();getSelection().selectAllChildren(editor);
            window.saved=QuillSelection.capture();editor.lastChild.textContent='new draft';}""")
        self.assertFalse(self.page.evaluate("s=>saved.apply(s)",'First\nSecond'))
        self.assertEqual(self.page.locator('#editor').inner_html(),'<p>first</p><p>new draft</p>')

if __name__ == '__main__':
    unittest.main()
