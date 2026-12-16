# BruhWTHDidYouWrite · 0.2.1 · Deutscher Praxistest

Archiv der damaligen QuilleX-Version. [Aktuelle Installationsanleitung](README.md#install-on-linux)

Der historische Test prüfte Großschreibung, Kommas, Satzgrenzen und Wortstellung in einem deutschen Fachtext. Die automatische Korrektur blieb je nach Modell und Modus unvollständig. Die aktuellen Tests verwenden synthetische Beispiele.

## Testverfahren und Grenzen

Das lokale Modell Qwen3 4B Instruct 2507 Q4_K_M lief über den unveränderten nativen Helfer auf der CPU der Testumgebung. Bei identischen Modellanfragen wurden aufgezeichnete Antworten wiederverwendet. Firefox erhielt die Antworten über eine simulierte Erweiterungsschnittstelle. Im lokalen ProseMirror-Testfeld wurden die tatsächlich übernommenen Texte ausgelesen und alle 22 Änderungen rückgängig gemacht. Die Tests verteilten sich auf Apply und Strg+Enter. Die echte ChatGPT-Seite und der persönliche Firefox wurden nicht getestet.

Zusätzlich bestanden 22 JavaScript-Tests, 18 Firefox-Tests und 3 Tests des nativen Helfers. Das Beispiel prüft deutsche Texte bei Auto und Deutsch. Englisch als erzwungene Zielsprache war nicht Teil der Matrix. Die lokalen Regeln erkennen ausgewählte Satzmuster. Eine allgemeine Genauigkeitsquote lässt sich aus einem Beispiel nicht ableiten.

