# BruhWTHDidYouWrite · 1.0.1 · Prüfbericht und Installation

Archiv der damaligen QuilleX-Version. [Aktuelle Installationsanleitung](README.md#install-on-linux)

**Status** · Geprüfter, unsignierter Build für Linux x86-64. Mozilla-Signatur und Neustarttest der signierten XPI stehen aus.

## Wechsel zur dauerhaften Installation

1. Sichere in der bisherigen Version das persönliche Wörterbuch unter **Dictionary → Export**. Behalte das alte ZIP als Rückfalloption.
2. Optional für alle Einstellungen inklusive Shortcut: Ersetze die bisher temporär geladene ZIP am gleichen Pfad durch eine Kopie des neuen Erweiterungsarchivs und klicke in about:debugging#/runtime/this-firefox auf **Neu laden**. Bei einer per Manifest geladenen Version aktualisiere den Ordner extension. Prüfe, ob deine Einstellungen noch vorhanden sind. Wähle **Writing → Back up**. Das Backup enthält persönliche Anweisungen und Wörterbuch. Bewahre es privat auf.
3. Melde dich auf [Mozilla Add-ons](https://addons.mozilla.org/developers/addon/submit/distribution) mit einem Mozilla-Konto an. Wähle **On your own** für die nicht öffentliche Verteilung. Lade nur **QuilleX-1.0.1-unsigned.zip** hoch. Die Datei ist bytegleich mit QuilleX-unsigned.zip im Quellpaket. Keine Backups, kein Modell und kein vollständiges Projekt hochladen. Der JavaScript-Code ist direkt lesbar und unminifiziert. Der lokale Helfer ist separat. Falls Mozilla weitere Unterlagen anfordert, prüfe die Anfrage vor dem Teilen. Bei bereits registrierter ID verwende die zugehörige Add-on-Verwaltung.
4. Sobald Mozilla die Version signiert hat, lade die **signierte XPI** herunter. Entferne nach der Sicherung die temporäre Version. Öffne in Firefox about:addons, dann das Zahnrad und **Add-on aus Datei installieren**. Wähle die XPI. Die Datenschutzabfrage bezieht sich auf die Übergabe ausgewählter Inhalte an das lokale Programm. Das Modell und der Helfer aus 0.2.1 bleiben unverändert.
5. Prüfe **Writing → Restore**, das Kürzel und **Local AI → Test connection**. Ohne vollständiges Backup kannst du die Wörterbuchdatei über **Dictionary → Import** einlesen und Strg+Umschalt+C neu setzen. Firefox oder andere Programme können dieses Kürzel belegen.
6. Firefox ganz beenden, neu öffnen und die Aktivierung in about:addons prüfen. Einen Testtext markieren und prüfen, ob Kürzel, Wörterbuch und Einstellungen erhalten sind. Spätere private Updates benötigen eine höhere Versionsnummer und eine neue Mozilla-Signatur.

[Mozilla zur Signierung](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/) · [Einreichung](https://extensionworkshop.com/documentation/publish/submitting-an-add-on/)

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

- Die ID quillex@local.invalid und die Registrierung des Helfers sind unverändert. Website-Zugriff über activeTab, keine dauerhaften Seitenberechtigungen. Die Übertragung an den lokalen Helfer ist in der Manifest-Datenschutzerklärung berücksichtigt.
- Neue Prüfungen für private Bereiche innerhalb einer Markierung und nachträglich gesetzte Schutzattribute. Bei normalen Eingabefeldern stellt Firefox den gesamten Feldwert bereit. QuilleX bildet sofort den ausgewählten Ausschnitt und übergibt nur diesen zur Textprüfung. Vertrauliche Inhalte nicht markieren.
- Neue Zeitgrenze für den Helfer, Tests für Abbruch und Verbindungsverlust. Einstellungsbackups werden auf bekannte Felder, Größen und zulässige Werte geprüft. Die Wiederherstellung ersetzt die lokalen Einstellungen nach Bestätigung.
- Modellantworten können falsch sein. Die Validierung prüft u. a. Quellpositionen, Überschneidungen und geschützte Begriffe. Mehrabsatz-Undo bleibt editorabhängig. Das historische TESTBERICHT.md beschreibt die separate Testmatrix aus 0.2.1.
- Reproduktion der 59 Tests siehe README.md. tests/live_firefox.py ist ein zusätzlicher, optionaler Linux-Integrationstest. Er erfordert ein isoliertes Testkonto mit installiertem Helfer, gebautem ZIP und QUILLEX_TEST_FIREFOX als absolutem Pfad zur Testversion von Firefox. Der Test startet ein eigenes temporäres Profil mit lokaler Marionette-Browsersteuerung und einem kurzlebigen HTTP-Testserver auf Loopback. Nur in einer isolierten Testumgebung ausführen.

**SHA-256 des unsignierten Erweiterungsarchivs**

3de2c405800a0c704913000f901b7da98d1a1945e51495653c10af7e4e2cba1e
