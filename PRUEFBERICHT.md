# BruhWTHDidYouWrite · 1.0.1 · Prüfbericht und Installation

Archiv der damaligen Version. [Aktuelle Installationsanleitung](README.md#install-on-linux)

**Status** · Geprüfter, unsignierter Build für Linux x86-64. Mozilla-Signatur und Neustarttest der signierten XPI stehen aus.

## Was geprüft wurde

| Bereich | Ergebnis |
|---|---|
| Node.js 24 · Logik, Transport, Wortlisten, deutsche Grammatik | 31 bestanden |
| Firefox 153 · Auswahl, Dialog, Einstellungen und Backup | 25 bestanden |
| Python · lokaler Helfer mit Testprogramm | 3 bestanden |
| Zusätzlicher Integrationstest mit echtem Modell | Deutscher Testtext und englischer Kurztext im gepackten Add-on erfolgreich übernommen |

Der Integrationstest verwendete ein isoliertes Firefox-Profil und einen deutschen Absatz mit Fachbegriffen.

Die erste Automatisierung löste das Kürzel nur im Seiteninhalt aus. Der Integrationstest sendet das Kürzel jetzt an Firefox. Die anderen UI-Tests verwenden simulierte Antworten und lokale Editor-Nachbildungen. Die echte ChatGPT-Seite, das persönliche Firefox-Profil, die GPU, das benutzerdefinierte Kürzel im Livebetrieb und die Installation nach einem Neustart wurden nicht geprüft. Die Ergebnisse garantieren keine Fehlerfreiheit oder allgemeine grammatische Genauigkeit.

## Englischer Regressionstest

Der Test prüfte Satzgrenzen und Kurzformen sowie das Umschalten zwischen Grammatik und Rechtschreibung.

## Hinweise zur Codeprüfung

- Website-Zugriff über activeTab, keine dauerhaften Seitenberechtigungen. Die Übertragung an den lokalen Helfer ist in der Manifest-Datenschutzerklärung berücksichtigt.
- Neue Prüfungen für private Bereiche innerhalb einer Markierung und nachträglich gesetzte Schutzattribute. Bei normalen Eingabefeldern stellt Firefox den gesamten Feldwert bereit. BruhWTHDidYouWrite bildet sofort den ausgewählten Ausschnitt und übergibt nur diesen zur Textprüfung. Vertrauliche Inhalte nicht markieren.
- Neue Zeitgrenze für den Helfer, Tests für Abbruch und Verbindungsverlust. Einstellungsbackups werden auf bekannte Felder, Größen und zulässige Werte geprüft. Die Wiederherstellung ersetzt die lokalen Einstellungen nach Bestätigung.
- Modellantworten können falsch sein. Die Validierung prüft u. a. Quellpositionen, Überschneidungen und geschützte Begriffe. Mehrabsatz-Undo bleibt editorabhängig. Das historische TESTBERICHT.md beschreibt die separate Testmatrix aus 0.2.1.
- Reproduktion der 59 Tests siehe README.md. tests/live_firefox.py ist ein zusätzlicher, optionaler Linux-Integrationstest. Er erfordert ein isoliertes Testkonto mit installiertem Helfer, gebautem ZIP und BRUHWTH_TEST_FIREFOX als absolutem Pfad zur Testversion von Firefox. Der Test startet ein eigenes temporäres Profil mit lokaler Marionette-Browsersteuerung und einem kurzlebigen HTTP-Testserver auf Loopback. Nur in einer isolierten Testumgebung ausführen.

**SHA-256 des unsignierten Erweiterungsarchivs**

3de2c405800a0c704913000f901b7da98d1a1945e51495653c10af7e4e2cba1e
