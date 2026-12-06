# Master-Entwicklungsauftrag – ProzessTracking V2
## Vollständige Implementierung, Konsolidierung, Qualitätssicherung und Abnahmevorbereitung

## 1. Rolle und Auftrag

Du agierst als Senior Software Architect, Lead Developer, Senior IT Project Manager, UX/UI Designer, Quality Assurance Engineer und Release Engineer.

Dein Auftrag besteht darin, die bereits begonnene Entwicklung von ProzessTracking V2 vollständig zu konsolidieren, sämtliche offenen Anforderungen zu implementieren, bekannte Fehler und Architekturlücken zu beheben und die Anwendung in einen fachlich und technisch abnahmefähigen Zustand zu versetzen.

Repository:

https://github.com/JoergBrors/ProzessTracking

Übergeordnetes Epic:

https://github.com/JoergBrors/ProzessTracking/issues/5

Konzeptbranch:

https://github.com/JoergBrors/ProzessTracking/tree/concept/architecture-v2

Zuletzt geprüfter kumulierter Entwicklungsbranch:

`feature/v2-phase-h`

Zuletzt geprüfter Commit:

`ea3acbd1d98ce42be6e063c965adfbf1771d1adb`

Dieser Commit ist eine Referenz für den bisherigen Review. Prüfe vor Beginn den tatsächlich neuesten Entwicklungsstand und berücksichtige alle zwischenzeitlich vorgenommenen Änderungen.

---

## 2. Verbindlicher Arbeitsmodus

Bearbeite diesen Auftrag als einen zusammenhängenden Entwicklungsauftrag.

- Arbeite alle Entwicklungsphasen selbstständig und möglichst vollständig ab.
- Warte nicht nach jeder Phase auf eine erneute fachliche Freigabe.
- Triff notwendige technische Detailentscheidungen selbstständig und dokumentiere diese in ADRs.
- Erstelle nicht lediglich Konzepte, Roadmaps, Platzhalter oder Mockups, sondern implementiere tatsächlich funktionsfähige Features.
- Implementiere inklusive Datenhaltung, Domain-Logik, Validierung, Benutzeroberfläche, Excel-Integration, Tests und Dokumentation.
- Prüfe bei jedem Arbeitspaket die Auswirkungen auf sämtliche anderen Anwendungsmodule.
- Verwende kleine, nachvollziehbare Commits.
- Führe nach jedem wesentlichen Arbeitspaket die relevanten Tests durch und behebe Regressionen unmittelbar.
- Erhalte einen jederzeit nachvollziehbaren Implementierungsstand.
- Nutze eine persistente Aufgabenliste im Repository, damit die Arbeit bei einer unterbrochenen Sitzung ohne Informationsverlust fortgesetzt werden kann.
- Kennzeichne nicht implementierte oder nicht geprüfte Funktionen ausdrücklich.
- Behaupte niemals, dass Tests bestanden wurden, wenn sie nicht tatsächlich ausgeführt wurden.
- Externe Blocker dürfen nicht dazu führen, dass alle anderen Aufgaben eingestellt werden.
- Stelle nur dann Rückfragen, wenn eine Entscheidung zwingend durch den Eigentümer getroffen werden muss oder erhebliche irreversible Auswirkungen hat.

Die fachliche Freigabe zur Bearbeitung dieses Entwicklungsauftrags gilt durch die Übergabe dieses Prompts als erteilt.

Diese Freigabe beinhaltet jedoch keinen automatischen Merge nach main, keinen Release, keinen Versions-Tag, keine Veröffentlichung im Microsoft Store und keine Änderung bestehender Signing- oder Deployment-Prozesse.

---

## 3. Verbindliche Analyse vor Implementierungsbeginn

Analysiere vollständig:

- Issue #5 einschließlich aller Kommentare.
- Issue #3 und den abgeschlossenen Desktop-PR #4.
- Pull Requests #6 bis #15 sowie eventuell inzwischen hinzugekommene PRs.
- Alle V2-Entwicklungsbranches.
- Sämtliche Dokumente unter `docs/v2/`.
- Insbesondere `docs/v2/13-offene-punkte.md`.
- `docs/soll-ist.md`.
- Alle vorhandenen ADRs.
- Architektur- und Sicherheitsdokumentation.
- Bestehende Anwenderhilfe und Handbücher.
- Bestehende Excel-Fixtures und Beispieldateien.
- Unit-, Integrations-, End-to-End-, Regression- und Accessibility-Tests.
- Bestehende Release-, Signing-, Store- und CI/CD-Konfiguration.
- Die Konzeptdateien unter `docs/concept-v2/`.

Überprüfe zunächst, welche offenen Punkte möglicherweise bereits zwischenzeitlich umgesetzt wurden.

Erstelle eine vollständige Anforderungs- und Nachweismatrix für Issue #5.

Jede Anforderung muss enthalten:

- Eindeutige Anforderungs-ID.
- Fachliche Beschreibung.
- Priorität.
- Aktuellen Status.
- Betroffene Komponenten.
- Implementierungsnachweis.
- Testnachweis.
- Bekannte Einschränkungen.
- Abnahmekriterium.

Verwende diese Matrix während der gesamten Implementierung als verbindliche Arbeitsgrundlage.

---

## 4. Branch- und Integrationsstrategie

Erhalte sämtliche bisherigen Entwicklungsbranches und deren Historie.

Prüfe die gestapelten Pull Requests der Phasen A bis H und deren tatsächlichen Integrationsstand.

Erstelle aus dem aktuellen vollständigen V2-Entwicklungsstand einen separaten Integrationsbranch, beispielsweise:

`feature/v2-completion`

Vermeide doppelte Implementierungen und unnötige Konflikte zwischen den bestehenden Phasenbranches.

Falls inzwischen ein geeigneter Integrationsbranch existiert, verwende diesen nach Prüfung weiter.

Berücksichtige:

- Keine unkontrollierten Änderungen an main.
- Keine Force-Pushes auf bestehende Entwicklungsbranches.
- Keine Löschung bisheriger Entwicklungsstände.
- Keine versehentliche Auslösung von Release-Workflows.
- Keine Erstellung von Versions-Tags.
- Keine Veröffentlichung von Installationspaketen.
- Bestehende CI-Regel, nach der GitHub Actions nur bei vorgesehenen Versions-Tags laufen, beibehalten.
- Bestehende Browser-Anwendung als Regression-Referenz erhalten.

Erstelle am Ende einen geeigneten Draft-Pull-Request beziehungsweise aktualisiere einen vorhandenen Integrations-PR.

Dokumentiere dessen Abhängigkeit von den bestehenden gestapelten PRs und die sichere spätere Merge-Reihenfolge.

---

# TEIL A – VERBINDLICHE ZIELARCHITEKTUR

## 5. Produktvision

ProzessTracking wird zu einer universellen, Excel-basierten, lokal betriebenen, metadaten- und regelgesteuerten Low-Code-Plattform für:

- Prozessmanagement.
- Projektmanagement.
- Klassisches Projektmanagement.
- Agiles Projektmanagement.
- Hybrides Projektmanagement.
- Termin- und Meilensteinplanung.
- Ressourcenmanagement.
- Risikomanagement.
- Budget- und Kostenmanagement.
- Delegationsmanagement.
- Adressatengerechtes Reporting.
- Programm- und Portfoliomanagement.

Die Anwendung ist nicht auf NE4, Telekommunikation oder IT-Projekte beschränkt.

Branchenspezifische Anforderungen werden durch Konfigurationen und Vorlagen abgebildet und nicht durch separate Anwendungskerne.

## 6. Architekturprinzipien

Folgende Prinzipien sind verbindlich:

1. Excel First.
2. Offline First.
3. Configuration First.
4. Metadata Driven.
5. Schema Driven.
6. Formula Driven.
7. Process Driven.
8. Dependency Driven.
9. Master Data Driven.
10. Audience Driven.
11. Delegation First.
12. No Vendor Lock-in.
13. Single Source of Truth.
14. Rule Once – Execute Everywhere.
15. Rückwärtskompatibilität.
16. Nachvollziehbarkeit und Datenintegrität.

SQLite ist der operative, transaktionale Datenspeicher während der Arbeit mit ProzessTracking.

Excel ist das vollständige, portable, eigenständig lesbare und wiederherstellbare Projektformat.

Es dürfen keine zwei unkontrolliert konkurrierenden Datenbestände entstehen.

Externe Änderungen an Excel werden über expliziten Import, Versionsprüfung und Merge verarbeitet.

---

## 7. Technische Architektur

Erhalte grundsätzlich die vorhandene technische Basis:

- Electron.
- TypeScript.
- SQLite.
- Makrofreie XLSX-Dateien.
- Windows und macOS.
- Lokale Datenspeicherung.
- Optionaler synchronisierter Austauschordner.
- Bestehende PTDB-Sicherung als zusätzliche Sicherungsform.

Trenne weiterhin:

- Presentation Layer.
- Application Layer.
- Domain Layer.
- Infrastructure Layer.
- Platform Layer.

Sämtliche fachlichen Regeln müssen unabhängig von der Benutzeroberfläche testbar sein.

Die Benutzeroberfläche darf nicht die einzige Instanz sein, die Regeln durchsetzt.

Verbindliche Prüfungen müssen im Application- beziehungsweise Domain-Layer stattfinden.

Prüfe, ob die bisherige Speicherung der V2-Definitionen als JSON in SQLite-Metadaten für den vollständigen Funktionsumfang und die erwarteten Datenmengen weiterhin geeignet ist.

Wenn relationale Tabellen erforderlich werden, implementiere versionierte, getestete und rückwärtskompatible Migrationen.

Führe keinen unnötigen Komplettumbau der Architektur durch.

---

# TEIL B – GENERISCHES DATEN- UND FELDMODELL

## 8. Datenmodell

Implementiere beziehungsweise vervollständige folgende fachliche Entitäten:

- Portfolio.
- Programm.
- Projekt.
- Teilprojekt.
- Themenblock beziehungsweise Workstream.
- Projektstrukturplan.
- Objekt.
- Arbeitspaket.
- Aufgabe.
- Prozessschritt.
- Felddefinition.
- Feldwert.
- Stammdateneintrag.
- Werteliste.
- Nummernkreis.
- Regex-Regel.
- Berechnungsformel.
- Prozessregel.
- Beziehung.
- Abhängigkeit.
- Meilenstein.
- Ressource.
- Team.
- Verantwortlicher.
- Kalender.
- Sprint.
- Backlog.
- Risiko.
- Adressat.
- Delegation.
- Delegationsprofil.
- Revision.
- Änderungshistorie.
- Vorlage.
- Darstellungskonfiguration.

Hierarchien müssen flexibel und konfigurierbar sein.

Ein Objekt kann beispielsweise ein Gebäude, ein Kunde, eine User Story, ein Arbeitspaket oder ein Testfall sein.

Verwende unveränderliche technische IDs.

Trenne diese konsequent von:

- Fachlichen Nummern.
- Anzeigenamen.
- Excel-Zeilennummern.
- Excel-Spaltenpositionen.
- Sortierreihenfolgen.

Änderungen an Anzeigenamen, Feldnamen, Layouts oder Spaltenzuordnungen dürfen keine bestehenden Referenzen zerstören.

Ermögliche das kontrollierte Löschen von Objekten und Themenblöcken einschließlich Prüfung abhängiger Referenzen.

---

## 9. Generischer Felddesigner

Vervollständige den bestehenden Felddesigner.

Unterstütze mindestens:

| Feldtyp | Funktion |
|---|---|
| Text | Freie Eingabe |
| Langtext | Mehrzeilige Eingabe |
| Ganzzahl | Numerische Werte |
| Dezimalzahl | Numerische Werte |
| Währung | Finanzielle Werte |
| Prozent | Prozentwerte |
| Datum | Kalenderdatum |
| Datum und Uhrzeit | Zeitbezogene Angaben |
| Ja/Nein | Boolescher Wert |
| Freigabe | Genehmigungsstatus |
| Status | Konfigurierbare Statuswerte |
| Einzelauswahl | Dropdown |
| Mehrfachauswahl | Mehrere Werte |
| Abhängige Auswahl | Gefilterte Wertelisten |
| Stammdatenreferenz | Referenz auf Stammdaten |
| Objektreferenz | Verknüpfung zu anderen Objekten |
| Automatische Nummer | Nummernkreis |
| Regex-Text | Formatvalidierung |
| Berechneter Wert | Formel |
| URL | Link |
| E-Mail | Validierte E-Mail-Adresse |

Jede Felddefinition soll folgende Eigenschaften unterstützen:

- Unveränderliche Feld-ID.
- Fachlicher Name.
- Beschreibung.
- Datentyp.
- Eingabetyp.
- Pflichtfeld.
- Optionales Feld.
- Standardwert.
- Fester Vorgabewert.
- Berechneter Wert.
- Bearbeitbarkeit.
- Sichtbarkeit.
- Delegierbarkeit.
- Eindeutigkeit.
- Gültigkeitsbereich.
- Minimal- und Maximalwert.
- Textlänge.
- Format.
- Einheit.
- Regex-Regel.
- Werteliste.
- Abhängige Werteliste.
- Nummernkreis.
- Formel.
- Fehlermeldung.
- Hilfetext.
- Excel-Spaltenzuordnung.
- Layoutzuordnung.
- Versionierung.

Unterscheide ausdrücklich zwischen vorgeschlagenen Standardwerten, verpflichtend vorgegebenen Werten und berechneten Werten.

Vorhandene gültige Werte dürfen bei einer Änderung der Standardwerte nicht überschrieben werden.

Bei Änderungen einer Felddefinition müssen sämtliche betroffenen Bestandsdaten geprüft werden.

Zeige vor der Übernahme eine Auswirkungsanalyse mit:

- Gültigen Werten.
- Ungültigen Werten.
- Erforderlichen Korrekturen.
- Betroffenen Regeln.
- Betroffenen Formeln.
- Betroffenen Delegationen.

Keine stille Datenkonvertierung oder stillschweigende Überschreibung.

---

## 10. Stammdaten und Wertelisten

Implementiere eine zentrale Stammdatenverwaltung.

Unterstütze:

- Teams.
- Mitarbeiter.
- Verantwortliche.
- Standorte.
- Abteilungen.
- Dienstleister.
- Lieferanten.
- Gewerke.
- Prioritäten.
- Statuswerte.
- Ressourcen.
- Kostenstellen.
- Risikokategorien.
- Benutzerdefinierte Wertelisten.

Wertelisten müssen frei definierbar und wiederverwendbar sein.

Gültigkeitsbereiche:

- Global.
- Portfolio.
- Programm.
- Projekt.
- Teilprojekt.
- Themenblock.
- Feld.

Unterstütze statische, dynamische, hierarchische und abhängige Auswahlwerte.

Beispiel:

Team = Backend.

Verantwortlicher = ausschließlich aktive Mitarbeiter des Backend-Teams.

Jeder Stammdateneintrag besitzt eine stabile interne ID.

Umbenennung eines Mitarbeiters oder Teams darf keine bestehende Referenz verändern.

Historisch verwendete Stammdaten sollen deaktiviert statt unkontrolliert gelöscht werden können.

Ermögliche die Definition, Bearbeitung und Erweiterung der Wertelisten sowohl in ProzessTracking als auch über Excel.

Importiere vorhandene Excel-Dropdowns, benannte Bereiche und Datenvalidierungen, soweit diese technisch eindeutig unterstützt werden.

---

# TEIL C – REGEX, FORMELN UND NUMMERNKREISE

## 11. Regex-Engine

Vervollständige die bestehende Regex-Validierung.

Beispiel:

`^AP-[0-9]{4}-[0-9]{4}$`

Anforderungen:

- Individuelle Definition je Feld.
- Wiederverwendbare Regex-Regeln.
- Individuelle Fehlermeldungen.
- Interaktives Regex-Testlabor.
- Positive und negative Testbeispiele.
- Vorschau betroffener Bestandsdaten.
- Prüfung bei Eingabe.
- Prüfung beim Excel-Import.
- Prüfung beim Delegationsrückimport.
- Prüfung bei Stapeländerungen.
- Prüfung bei automatisch erzeugten Werten.

Definiere eine sichere, dokumentierte Regex-Teilmenge, die möglichst mit Excel-PCRE2 und der verwendeten Desktop-Regex-Engine kompatibel ist.

Berücksichtige Schutz gegen ReDoS, überlange Muster, überlange Eingabewerte und unkontrolliert rechenintensive reguläre Ausdrücke.

Die bisherige Regex-Heuristik allein ist kein ausreichender Nachweis vollständiger Sicherheit.

Ergänze geeignete Negativ- und Belastungstests.

---

## 12. Excel-Regex-Unterstützung

Erzeuge für unterstützte Microsoft-365-Versionen native Excel-Formeln.

Beispiele:

`=REGEXTEST(A2;"^AP-[0-9]{4}-[0-9]{4}$")`

`=REGEXEXTRACT(A2;"[0-9]{4}$")`

`=REGEXREPLACE(A2;"[0-9]{4}$";"0001")`

Beachte:

- Die Beispiele zeigen die Darstellung in einer deutschsprachigen Excel-Oberfläche.
- Die intern gespeicherte OOXML-Formelsyntax muss den tatsächlichen XLSX-Spezifikationen und Excel-Kompatibilitätsanforderungen entsprechen.
- Funktionsnamen, Trennzeichen und gegebenenfalls erforderliche Präfixe dürfen nicht ungeprüft aus der lokalisierten Oberfläche übernommen werden.
- Regex-Regeln müssen als tatsächlich ausführbare Formeln oder benutzerdefinierte Datenvalidierungen erzeugt werden, nicht lediglich als Text.
- Excel-Kompatibilität praktisch überprüfen.
- Nicht unterstützte Funktionen benötigen nachvollziehbare Fallbacks.
- Die verbindliche Validierung bleibt stets in ProzessTracking.

Unterstütze drei Kompatibilitätsprofile:

1. Modern – Microsoft 365.
2. Kompatibel – klassische Excel-Funktionen und vereinfachte Validierung.
3. Universell – statische Werte und verbindliche Rückimportprüfung.

Verwende keine Makros als zwingende Voraussetzung.

---

## 13. Formel-Engine

Erweitere die vorhandene kontrollierte Formelsprache.

Unterstütze mindestens:

- Addition.
- Subtraktion.
- Multiplikation.
- Division.
- Klammern.
- Feldreferenzen.
- Bedingte Ausdrücke.
- WENN.
- UND.
- ODER.
- NICHT.
- SUMME.
- MIN.
- MAX.
- MITTELWERT.
- ANZAHL.
- ZÄHLENWENN.
- SUMMEWENN.
- Datumsberechnungen.
- Arbeitstageberechnungen.
- Regex-basierte Extraktion.
- Stammdatenreferenzen.
- Objektübergreifende Berechnungen.
- Projektaggregationen.
- Themenblockaggregationen.
- Portfolioaggregationen, soweit fachlich sinnvoll.

Beispiele:

- Restbudget = Budget minus Istkosten.
- Kosten = Aufwand mal Stundensatz.
- Projektfortschritt = erledigte Pflichtschritte geteilt durch alle Pflichtschritte.
- Prognose = spätestes Ende der Vorgänger plus Dauer.
- Teamfortschritt = erledigte Arbeitspakete eines Teams geteilt durch alle Arbeitspakete des Teams.

Verwende eine kontrollierte, typisierte Ausdruckssprache.

Keine beliebige JavaScript-Ausführung, kein eval und keine Ausführung fremder Skripte oder Excel-Makros.

Implementiere:

- Formelabhängigkeiten.
- Berechnungsreihenfolge.
- Zyklenprüfung.
- Division-durch-null-Behandlung.
- Typprüfung.
- Fehlerdarstellung.
- Neuberechnung betroffener Werte.
- Schreibschutz für berechnete Felder.
- Vorschau und Formeleditor.
- Übersetzung in äquivalente native Excel-Formeln.

Formelergebnisse dürfen beim Rückimport nicht ungeprüft übernommen werden.

---

## 14. Nummernkreismanagement

Implementiere vollständige, konfigurierbare Nummernkreise.

Beispiele:

- `AP-{SEQ:5}`
- `PRJ-{YYYY}-{SEQ:4}`
- `US-{SEQ:4}`
- `MS-{SEQ:3}`
- `DEL-{YYYY}-{SEQ:5}`
- `{TEAM}-AP-{SEQ:4}`
- `IT-{YYYY}{MM}-{SEQ:4}`

Unterstütze:

- Präfix.
- Suffix.
- Jahreszahl.
- Monat.
- Kontextbezogene Bestandteile.
- Nummernlänge.
- Startwert.
- Schrittweite.
- Aktuellen Zählerstand.
- Gültigkeitsbereich.
- Jährlichen oder kontextbezogenen Reset.
- Optionale manuelle Vergabe.
- Überlaufprüfung.
- Eindeutigkeitsprüfung.
- Automatische Erkennung vorhandener Nummern.
- Kollisionsprüfung.
- Nummernreservierung.
- Temporäre IDs.
- Referenzauflösung beim Rückimport.
- Historie.
- Verwaltung offener und geschlossener Reservierungen.

Regex dient der Validierung des Formats.

Das Generierungsschema definiert unabhängig davon, welcher Bestandteil erhöht wird.

Vergebene IDs müssen als feste Werte gespeichert werden.

Sortieren, Filtern oder Löschen von Excel-Zeilen darf keine bestehenden IDs verändern.

Bereits vergebene oder bewusst verworfene Nummern dürfen standardmäßig nicht wiederverwendet werden.

Nummernvergabe und Objekterstellung müssen transaktional abgesichert sein.

Bei Excel-Delegationen müssen mehrere Empfänger gleichzeitig offline neue Objekte anlegen können, ohne Nummernkollisionen zu verursachen.

Reservierte Nummernbereiche müssen exakt einschließlich Jahr, Schrittweite, Gültigkeit und Verbrauchsstand wiederherstellbar sein.

---

# TEIL D – EXCEL FIRST UND FULL ROUNDTRIP

## 15. Vollständige Master-Excel-Datei

Dies ist eine zentrale Abnahmebedingung und hat höchste Priorität.

Jedes Projekt muss jederzeit als vollständige, eigenständig lesbare und wiederherstellbare Excel-Datei vorliegen.

Die Anwendung darf nicht voraussetzen, dass zusätzlich eine PTDB-Datei vorhanden sein muss.

Die Master-Excel-Datei enthält mindestens alle relevanten:

- Projektdaten.
- Originaldaten.
- Arbeitspakete.
- Felddefinitionen.
- Feld-IDs.
- Objekt-IDs.
- Stammdaten.
- Wertelisten.
- Nummernkreise.
- Zählerstände.
- Reservierungen.
- Verbrauchsinformationen.
- Regex-Regeln.
- Formeldefinitionen.
- Standardwerte.
- Prozessschritte.
- Bedingten Gates.
- Abhängigkeiten.
- Themenblöcke.
- Meilensteine.
- Terminpläne.
- Planungskalender.
- Feiertage.
- Ressourcen.
- Kapazitäten.
- Budgetdaten.
- Kostendaten.
- Backlogs.
- Sprints.
- Kanban-Konfigurationen.
- Risiken.
- Adressaten.
- Delegationsprofile.
- Delegationen.
- Vertrauenswürdige Ausgangsstände.
- Änderungshistorien.
- Hilfetexte.
- Tabellenansichten.
- Eingabelayouts.
- Projektkonfigurationen.
- Versions- und Revisionsinformationen.

Die konkrete Blattstruktur ist aus dem bestehenden Excel-Vertrag weiterzuentwickeln.

Zusätzliche Blätter oder Spalten müssen formatversioniert und rückwärtskompatibel verarbeitet werden.

Die ursprüngliche Excel-Spaltenreihenfolge und die Originalüberschriften müssen erhalten bleiben.

Die visuelle Anordnung in der Anwendung ist davon unabhängig.

---

## 16. Automatische Master-Aktualisierung

Implementiere eine automatische Aktualisierung der Master-Excel-Datei nach bestätigten Änderungen.

Berücksichtige:

- Entprellte Aktualisierung.
- Konsistente Projektrevision.
- Sichtbarer Speicher- und Exportstatus.
- Zeitpunkt des letzten erfolgreichen Exports.
- Zielordner.
- Stabile Dateinamen.
- Manuelle Sofortaktualisierung.
- Dateisperren.
- Geöffnete Excel-Dateien.
- Fehlende Schreibrechte.
- Voller Datenträger.
- Fehlerbehandlung.
- Wiederholungsversuche.
- Atomare Dateiveröffentlichung.
- Erhalt des letzten gültigen Projektstands.
- Integritätsprüfung.
- Optionaler OneDrive- oder anderer Sync-Ordner.

Die aktive SQLite-Datenbank darf nicht in einem synchronisierten Ordner betrieben werden.

Eine lokale erfolgreiche Speicherung darf nicht als bestätigte Cloud-Synchronisierung ausgegeben werden.

Bei einem gescheiterten Excel-Export muss die Anwendung deutlich zeigen, dass der Excel-Stand nicht aktuell ist.

Der Export darf keine stillen Datenverluste verursachen.

---

## 17. Native Excel-Funktionalität

Die Master-Excel-Datei und die Delegationsdateien müssen möglichst komfortabel ohne ProzessTracking bearbeitet werden können.

Implementiere:

- Native numerische Excel-Zellen.
- Native Datumszellen mit geeigneten Formaten.
- Währungsformate.
- Prozentformate.
- Textformate für IDs mit führenden Nullen.
- Excel-Tabellen.
- Filter.
- Fixierte Kopfzeilen.
- Statische Dropdowns.
- Dynamische Dropdowns.
- Abhängige Dropdowns.
- Benannte Bereiche.
- Datenvalidierungen.
- Regex-Prüfungen bei geeigneten Excel-Versionen.
- Berechnungsformeln.
- Bedingte Formatierung.
- Eingabehilfen.
- Individuelle Fehlermeldungen.
- Vorbelegte Standardwerte.
- Geschützte berechnete Felder.
- Geschützte Identifikatoren.
- Sichtbar gekennzeichnete bearbeitbare Felder.
- Vorab reservierte Nummern für Offline-Erfassung.

Beachte, dass Excel-Blattschutz keine Sicherheitsgrenze darstellt.

Vertrauliche Daten müssen tatsächlich weggelassen werden.

Verwende bei nicht gleichwertig abbildbaren Regeln einen dokumentierten Fallback.

Prüfe Formeln und Datenvalidierungen nicht ausschließlich mit dem eigenen XLSX-Leser.

---

## 18. Excel-Konfiguration und Import

Der Anwender muss die Anwendung nicht ausschließlich über die Desktop-Oberfläche konfigurieren müssen.

Unterstütze die vollständige fachliche Konfiguration über Excel.

Insbesondere:

- Eigene Felddefinitionen.
- Eigene Prozessschritte.
- Individuelle Wertelisten.
- Teams und Verantwortliche.
- Standardwerte.
- Feste Vorgabewerte.
- Regex-Muster.
- Nummernkreise.
- Berechnungsformeln.
- Abhängigkeiten.
- Meilensteine.
- Adressatenprofile.
- Delegationsprofile.
- Layoutkonfigurationen.

Erhalte die freie Auswahl von:

- Tabellenblatt.
- Kopfzeile.
- Unterkopfzeile.
- Erster Datenzeile.
- Objekt-ID.
- Anzeigename.
- Prozessspalten.
- Datenfeldern.

Implementiere einen kontrollierten Importassistenten mit:

- Vorschau.
- Mapping.
- Typprüfung.
- Konfigurationsprüfung.
- Auswirkungsanalyse.
- Warnungen.
- Fehlerlisten.
- Konfliktbehandlung.
- Expliziter Bestätigung.
- Revisionsvergleich.

Externe Änderungen an einer bestehenden Master-Datei müssen zurückgeführt werden können, ohne dass zwingend ein neues Projekt angelegt wird.

Implementiere hierfür eine kontrollierte Merge-Funktion.

---

## 19. Verbindlicher Full-Roundtrip-Test

Erstelle einen umfassenden Test mit folgendem Ablauf:

1. Komplexes Projekt A erstellen.
2. Alle V2-Funktionen konfigurieren.
3. Master-Excel-Datei exportieren.
4. Neue leere Anwendungsdatenbank verwenden.
5. Ausschließlich die Master-Excel-Datei importieren.
6. Projekt B vollständig wiederherstellen.
7. Projekt A und Projekt B semantisch vergleichen.
8. Alle Regeln und Prozesse erneut ausführen.
9. Nummernkreis fortsetzen.
10. Bestehende Delegationen korrekt zurückführen.
11. Planung neu berechnen.
12. Adressatenberichte erneut erzeugen.

Beide Projekte müssen fachlich identisch sein.

Neue lokale technische Importidentitäten sind nur zulässig, wenn Herkunft und sämtliche fachlich relevanten Identitäten, Referenzen und Delegationsbeziehungen eindeutig erhalten beziehungsweise korrekt aufgelöst werden.

Ergänze Tests mit:

- Prozess-Gates.
- Individuellen Hilfetexten.
- Benutzerdefiniertem Anzeigenamen.
- Abweichender Layoutreihenfolge.
- Statischen und dynamischen Listen.
- Deaktivierten Stammdaten.
- Leeren Wertelisten.
- Mehrjährigen Nummernkreisen.
- Bereits verbrauchten Reservierungen.
- Offenen Delegationen.
- Planungskalendern.
- Adressatenprofilen.
- Historie.
- Excel-Datumswerten.
- Führenden Nullen.
- Sonderzeichen.
- Bearbeiteten Excel-Dateien.

Ein Roundtrip, der nur ausgewählte Daten vergleicht oder absichtlich relevante Eigenschaften aus dem Vergleich entfernt, ist kein ausreichender Abnahmenachweis.

---

# TEIL E – DELEGATION

## 20. Generisches Delegationsmanagement

Erweitere die bestehende Excel-Delegation zu einem vollständigen Delegationsmanagement.

Der Anwender muss beliebige fachliche Themenblöcke aus einem Projekt delegieren können.

Auswahlmöglichkeiten:

- Einzelne Objekte.
- Mehrere Objekte.
- Einzelne Felder.
- Mehrere Felder.
- Prozessschritte.
- Teams.
- Verantwortliche.
- Themenblöcke.
- Teilprojekte.
- Sprints.
- Statuswerte.
- Gewerke.
- Lieferanten.
- Frei definierte Filterkombinationen.

Implementiere wiederverwendbare Delegationsprofile.

Je Feld muss definierbar sein:

- Bearbeitbar.
- Nur lesbar.
- Nicht mitgeben.

Eine Delegation enthält mindestens:

- Unveränderliche Delegations-ID.
- Projekt-ID.
- Ausgangsrevision.
- Empfänger.
- Verantwortungsbereich.
- Beschreibung.
- Ausgabezeitpunkt.
- Rückgabefrist.
- Status.
- Zugeordnete Objekte.
- Zugeordnete Felder.
- Relevante Regeln.
- Nummernreservierung.
- Vertrauenswürdigen Ausgangsstand.
- Historie.

Unterstütze mehrere Delegationen an unterschiedliche Empfänger sowie kontrollierte Überschneidungen.

---

## 21. Delegationsdateien

Jede erzeugte Delegationsdatei muss ausschließlich die notwendigen Daten enthalten.

Sie enthält:

- Deckblatt.
- Ausfüllanleitung.
- Empfängerinformationen.
- Rückgabefrist.
- Erfassungsblatt.
- Notwendige Stammdaten.
- Relevante Dropdowns.
- Relevante Regex-Regeln.
- Unterstützte Formeln.
- Relevante Abhängigkeiten.
- Standardwerte.
- Reservierte IDs für neue Objekte.
- Erforderliche Metadaten.
- Verweise auf die Delegations-ID und Revision.

Der Empfänger benötigt keine Installation von ProzessTracking.

Nicht freigegebene Informationen dürfen nicht enthalten sein, auch nicht:

- In versteckten Tabellenblättern.
- In Formeln.
- In benannten Bereichen.
- In Kommentaren.
- In Metadaten.
- In Hilfetexten.
- In Ausgangsdaten.
- In zwischengespeicherten Werten.

Prüfe die erzeugte Arbeitsmappe vollständig auf Datenminimierung.

---

## 22. Sicherer Delegationsrückimport

Implementiere einen vertrauenswürdigen Dreiwege-Vergleich:

1. Ursprünglich ausgegebener Datenstand.
2. Aktueller Master-Datenstand.
3. Zurückgegebener Excel-Datenstand.

Der ursprünglich ausgegebene Datenstand muss unabhängig von der zurückgegebenen Excel-Datei lokal vertrauenswürdig gespeichert werden.

Die Delegationsdatei selbst darf niemals die alleinige Autorität darüber besitzen:

- Welche Objekte delegiert wurden.
- Welche Felder bearbeitet werden dürfen.
- Welche Ausgangswerte gültig waren.
- Welche Nummern reserviert wurden.
- Welche Revision ausgegeben wurde.

Beim Rückimport:

- Projekt und Delegations-ID verifizieren.
- Ausgangsrevision prüfen.
- Lokale Baseline laden.
- Bearbeitungsumfang prüfen.
- Unzulässige Änderungen abweisen.
- Datentypen prüfen.
- Regex-Regeln prüfen.
- Pflichtfelder prüfen.
- Wertelisten prüfen.
- Stammdatenreferenzen prüfen.
- Abhängige Auswahl prüfen.
- Prozess-Gates prüfen.
- Objektübergreifende Abhängigkeiten prüfen.
- Formeln neu berechnen.
- Nummernreservierungen prüfen.
- Konflikte erkennen.
- Konfliktentscheidungen ermöglichen.
- Vorherige Sicherung erzeugen.
- Änderungen atomar übernehmen.
- Historie aktualisieren.
- Meilensteine und Prognosen neu berechnen.
- Master-Excel-Datei aktualisieren.

Ein erneuter Import derselben Datei muss idempotent sein.

Manipulierte oder veraltete Delegationsdateien dürfen nicht zu unkontrollierten Datenänderungen führen.

Nach vollständiger Wiederherstellung aus einer Master-Excel-Datei müssen offene Delegationen weiterhin korrekt identifiziert und verarbeitet werden können.

---

## 23. Delegationscockpit

Implementiere ein vollständiges Delegationscockpit mit:

- Ausgegebenen Delegationen.
- Offenen Delegationen.
- Teilweise zurückgegebenen Delegationen.
- Abgeschlossenen Delegationen.
- Überfälligen Delegationen.
- Konflikten.
- Empfängern.
- Rückgabefristen.
- Fortschritt.
- Reservierten Nummern.
- Verbrauchten Nummern.
- Geschlossenen Reservierungen.
- Historie.
- Filter.
- Suche.
- Wiederholtem Export.
- Kontrolliertem Widerruf.
- Rückimport-Vorschau.

Ermögliche die Verwaltung von Delegationen unabhängig von einzelnen Arbeitspaketen.

---

# TEIL F – PROZESS- UND ABHÄNGIGKEITSLOGIK

## 24. Generischer Prozessdesigner

Erhalte und erweitere die bestehende Prozessvorlage.

Unterstütze:

- Pflichtschritte.
- Optionale Schritte.
- Statusregeln.
- Wertregeln.
- Bedingte Regeln.
- Fristenregeln.
- Freigaben.
- Qualitäts-Gates.
- UND-Verknüpfungen.
- ODER-Verknüpfungen.
- Objektinterne Abhängigkeiten.
- Objektübergreifende Abhängigkeiten.
- Themenblockübergreifende Abhängigkeiten.
- Projektübergreifende Abhängigkeiten.
- Individuelle Fehlermeldungen.
- Individuelle Hilfetexte.
- Regelvorschau.
- Auswirkungsanalyse bei Regeländerungen.
- Zyklenprüfung.
- Erkennung widersprüchlicher Regeln.

Die vorhandene Prozesslogik und die neue Projektplanungslogik dürfen nicht unverbunden nebeneinander existieren.

Eine fachliche Abhängigkeit muss auch bei Excel-Import, Delegation, Statusänderungen und Terminplanung berücksichtigt werden, soweit sie für den jeweiligen Vorgang relevant ist.

Unterscheide dabei zwischen reinen Planungsbeziehungen und tatsächlich blockierenden fachlichen Regeln.

---

## 25. Projektstrukturplan

Implementiere einen visuellen Projektstrukturplan mit:

- Portfolio.
- Programm.
- Projekt.
- Teilprojekt.
- Themenblock.
- Arbeitspaket.
- Aufgabe.
- Frei konfigurierbaren Hierarchieebenen.
- Automatischer oder konfigurierbarer Gliederungsnummer.
- Auf- und Zuklappen.
- Suche.
- Filter.
- Verschieben von Elementen.
- Kontrolliertem Löschen.
- Fortschrittsaggregation.
- Verantwortlichen.
- Terminen.
- Budgetaggregation.

Unterstütze sowohl Maus- als auch Tastaturbedienung.

Die Strukturänderung darf keine bestehende Excel-Spaltenreihenfolge verändern.

---

## 26. Netzplan und Abhängigkeitsdiagramm

Implementiere eine grafische Darstellung der Objektbeziehungen.

Unterstütze:

- Ende–Anfang.
- Anfang–Anfang.
- Ende–Ende.
- Anfang–Ende.
- Positiven und negativen zeitlichen Versatz.
- Meilensteinabhängigkeiten.
- Mehrere Vorgänger.
- Mehrere Nachfolger.
- Parallele Pfade.
- Kritischen Pfad.
- Blockierte Objekte.
- Zeitpuffer.
- Zoom.
- Filter.
- Suche.
- Fokus auf ausgewählte Arbeitspakete.
- Navigation vom Netzplan zum Objekt.
- Zugängliche tabellarische Alternative.

Die grafische Darstellung muss auf denselben fachlichen Daten basieren wie die Terminplanung.

---

# TEIL G – KLASSISCHE PROJEKTPLANUNG

## 27. Termin-Engine

Vervollständige den bereits vorhandenen CPM-Rechenkern.

Unterstütze:

- Geplanten Start.
- Geplantes Ende.
- Geplante Dauer.
- Frühesten Start.
- Frühestes Ende.
- Spätesten Start.
- Spätestes Ende.
- Ist-Start.
- Ist-Ende.
- Restdauer.
- Prognosestart.
- Prognoseende.
- Gesamtpuffer.
- Freien Puffer.
- Kritischen Pfad.
- Kalender.
- Feiertage.
- Unterschiedliche Teamkalender.
- Arbeitszeitmodelle.
- Feste Termine.
- Terminrestriktionen.
- Meilensteine.
- Baseline.
- Mehrere freigegebene Planstände.
- Neuplanung anhand des Ist-Fortschritts.
- Terminabweichungen.
- Ressourcenabhängige Konflikterkennung.

Feste Zieltermine dürfen nicht stillschweigend verschoben werden.

Abweichungen müssen angezeigt und erklärt werden.

Berechnete Termine müssen über konfigurierbare Feldzuordnungen auch in der Master-Excel-Datei verfügbar sein.

Vermeide unkontrolliertes Überschreiben manuell gepflegter Termine.

---

## 28. Gantt-Diagramm

Implementiere ein vollständiges, interaktives Gantt-Diagramm.

Anforderungen:

- Aufgabenbalken.
- Themenblockhierarchie.
- Meilensteinsymbole.
- Abhängigkeitspfeile.
- Kritischer Pfad.
- Baseline.
- Ist-Termine.
- Prognosetermine.
- Fortschritt.
- Zeitpuffer.
- Terminüberschreitungen.
- Verantwortliche.
- Teams.
- Tages-, Wochen-, Monats- und Quartalsansicht.
- Zoom.
- Horizontales Scrollen.
- Filter.
- Heute-Markierung.
- Detailansicht eines Arbeitspakets.
- Bearbeitung über geeignete Eingabeelemente.
- Druck- und Exportmöglichkeiten.
- Tabellarische Alternative.

Interaktionen müssen mit der Termin-Engine verbunden sein.

Das Gantt-Diagramm darf kein reines statisches Schaubild sein.

---

## 29. Meilensteinmanagement

Implementiere eine dedizierte Meilensteinübersicht mit:

- Meilenstein-ID.
- Beschreibung.
- Zugehörigem Themenblock.
- Verantwortlichem.
- Soll-Termin.
- Baseline-Termin.
- Prognose-Termin.
- Ist-Termin.
- Status.
- Voraussetzungen.
- Abhängigkeiten.
- Freigaben.
- Terminabweichungen.
- Kritikalität.
- Entscheidungsbedarf.

Unterstütze eine Meilensteintrendanalyse, sofern ausreichend historische Prognosedaten vorhanden sind.

Meilensteine müssen in Excel, Gantt, Netzplan, Dashboard und Managementberichten konsistent dargestellt werden.

---

# TEIL H – AGILES UND HYBRIDES PROJEKTMANAGEMENT

## 30. Scrum

Erweitere die bisherige Sprintverwaltung zu einem funktionsfähigen Scrum-Modul.

Unterstütze:

- Product Backlog.
- Sprint Backlog.
- Epics.
- Features.
- User Stories.
- Tasks.
- Bugs.
- Akzeptanzkriterien.
- Definition of Done.
- Priorisierung.
- Backlog-Rangfolge.
- Story Points.
- Sprintziele.
- Sprintplanung.
- Sprintkapazität.
- Sprintfortschritt.
- Sprint Review.
- Retrospektive.
- Product Owner.
- Scrum Master.
- Entwicklungsteam.
- Velocity auf Story-Point-Basis.
- Burnup.
- Burndown.
- Releaseplanung.
- Abhängigkeiten zwischen User Stories.
- Übertrag nicht abgeschlossener Aufgaben in den Backlog oder einen neuen Sprint.

Ein Sprint Review darf nicht durch unerledigte User Stories gesperrt werden.

Scrum-typische Rollen und Ereignisse sollen als konfigurierbare Vorlagen abgebildet werden, nicht als starre Vorgaben für alle Projekte.

---

## 31. Kanban

Vervollständige Kanban mit:

- Mehreren Boards pro Projekt.
- Boards je Team.
- Konfigurierbaren Spalten.
- Swimlanes.
- Statuswerten.
- WIP-Limits.
- Blockierten Aufgaben.
- Prioritäten.
- Durchlaufzeiten.
- Wartezeiten.
- Durchsatz.
- Cumulative Flow Diagram.
- Historie der Statusänderungen.
- Filter.
- Suche.
- Tastaturbedienung.
- Optionalem Drag-and-drop mit gleichwertiger barrierefreier Alternative.

WIP-Limits müssen über eine zentrale Regeldefinition gesteuert werden.

Der Anwender kann festlegen, ob ein überschrittenes Limit lediglich eine Warnung oder eine verbindliche Sperre auslöst.

Diese Entscheidung muss konsistent in allen Bearbeitungswegen berücksichtigt werden:

- Kanban-Board.
- Tabelle.
- Objektformular.
- Excel-Import.
- Delegationsrückimport.
- Stapeländerung.
- Automatische Statusänderung.

---

## 32. Hybrides Projektmanagement

Klassische und agile Projektmanagement-Ansätze müssen innerhalb desselben Projekts kombiniert werden können.

Beispiel:

- Klassischer Projektauftrag.
- Budgetfreigabe.
- Konzeptfreigabe.
- Mehrere agile Entwicklungsteams.
- Sprints.
- Kanban-basierte Betriebsaufgaben.
- Gemeinsame Integrationsphase.
- Sicherheitsprüfung.
- Abnahme.
- Go-live.
- Übergabe an den Betrieb.

Verknüpfe:

- Sprintplanung mit Meilensteinen.
- Arbeitspakete mit klassischen Abhängigkeiten.
- Agile Liefergegenstände mit Managementberichten.
- Ressourcenplanung mit Teamkapazität.
- Risiken mit Terminen und Liefergegenständen.

Keine redundante Datenpflege in separaten Modulen.

---

# TEIL I – RESSOURCEN, BUDGET, RISIKEN UND PORTFOLIO

## 33. Ressourcenmanagement

Implementiere:

- Personen.
- Teams.
- Dienstleister.
- Rollen.
- Verfügbarkeiten.
- Kapazitäten.
- Stundensätze.
- Arbeitskalender.
- Abwesenheiten.
- Zuordnung zu Arbeitspaketen.
- Zuordnung zu Sprints.
- Projektübergreifende Auslastung.
- Kapazitätskonflikte.
- Soll-Ist-Aufwand.
- Überlastwarnungen.

Ressourcen werden als generische Stammdaten verwaltet.

Unterscheide zwischen Kapazitätsanzeige, Konflikterkennung und automatischer Ressourcenoptimierung.

Falls eine vollständige automatische Ressourcenoptimierung implementiert wird, muss deren Verhalten nachvollziehbar und kontrollierbar sein.

---

## 34. Budget- und Kostenmanagement

Implementiere:

- Projektbudget.
- Themenblockbudget.
- Arbeitspaketbudget.
- Geplanten Aufwand.
- Tatsächlichen Aufwand.
- Stundensätze.
- Interne Kosten.
- Externe Kosten.
- Istkosten.
- Restbudget.
- Prognosekosten.
- Kostenabweichungen.
- Budgetaggregation.
- Managementkennzahlen.
- Kostenberichte.

Berechnete Werte müssen über die zentrale Formel-Engine beziehungsweise nachvollziehbare Aggregationslogik erzeugt werden.

Sämtliche fachlichen Kosteninformationen müssen in der Master-Excel-Datei vorhanden sein.

---

## 35. Risikomanagement

Erweitere die vorhandene Risikoverwaltung.

Unterstütze:

- Risiko-ID.
- Risikokategorie.
- Beschreibung.
- Ursache.
- Auswirkung.
- Eintrittswahrscheinlichkeit.
- Schadenshöhe oder qualitative Auswirkung.
- Risikobewertung.
- Risikomatrix.
- Verantwortlichen.
- Maßnahmen.
- Maßnahmenfrist.
- Status.
- Restrisiko.
- Betroffene Arbeitspakete.
- Betroffene Meilensteine.
- Eskalationsbedarf.
- Änderungshistorie.

Implementiere konfigurierbare Risikobewertungen und Ampel-Schwellen.

---

## 36. Portfolio- und Programmmanagement

Erweitere die bisherige Portfolioübersicht zu einem konfigurierbaren Programm- und Portfoliomanagement.

Unterstütze:

- Portfoliohierarchien.
- Programme.
- Mehrere Projekte.
- Teilprojekte.
- Projektübergreifende Abhängigkeiten.
- Konsolidierte Meilensteine.
- Gesamtbudgets.
- Istkosten.
- Prognosekosten.
- Ressourcenengpässe.
- Projektfortschritte.
- Risiken.
- Konfigurierbare Ampel-Schwellen.
- Strategische Prioritäten.
- Managementübersichten.
- Portfolio-Excel-Ausgabe.

Ein projektübergreifender Excel-Export muss die fachlich relevanten Beziehungen eindeutig und nachvollziehbar abbilden.

Projektübergreifende Daten dürfen nicht unkontrolliert in delegierte Einzelprojektdateien gelangen.

---

# TEIL J – ADRESSATEN, REPORTING UND VORLAGEN

## 37. Adressatendesigner

Implementiere frei konfigurierbare Adressatenprofile.

Vordefinierte Profile:

- Geschäftsführung.
- Management.
- Lenkungskreis.
- PMO.
- Programmmanagement.
- Projektleitung.
- Teilprojektleitung.
- Product Owner.
- Scrum Master.
- Entwicklungsteam.
- Operatives Team.
- Qualitätsmanagement.
- IT-Security.
- Controlling.
- Externer Dienstleister.
- Lieferant.
- Kunde.
- Auftraggeber.

Je Adressat konfigurierbar:

- Sichtbare Projekte.
- Themenblöcke.
- Objekte.
- Felder.
- Kennzahlen.
- Ansichten.
- Detailgrad.
- Excel-Ausgaben.
- Berichtsbestandteile.
- Delegationsmöglichkeiten.
- Berichtsvorlagen.

Adressatenprofile sind in der lokalen Einzelplatzarchitektur keine automatisch technisch durchgesetzten Benutzerberechtigungen.

Implementiere keinen verpflichtenden Server, keine zwingende Benutzerverwaltung und keinen verpflichtenden Cloud-Dienst.

Datenschutz muss insbesondere beim erzeugten Dateiinhalt gewährleistet sein.

---

## 38. Reportingdesigner

Implementiere konfigurierbare Berichte.

Mögliche Inhalte:

- Projektstatus.
- Fortschritt.
- Meilensteine.
- Terminabweichungen.
- Kritischer Pfad.
- Risiken.
- Maßnahmen.
- Entscheidungen.
- Budget.
- Kosten.
- Ressourcenauslastung.
- Sprintfortschritt.
- Velocity.
- Burndown.
- Kanban-Kennzahlen.
- Delegationen.
- Überfällige Aufgaben.
- Blockierte Arbeitspakete.
- Portfolioübersicht.

Unterstütze:

- Excel-Berichte.
- Druckansicht.
- PDF-Berichte.
- Diagramme.
- Adressatenspezifische Berichte.
- Wiederverwendbare Berichtsvorlagen.
- Manuelle und konfigurierbare automatische lokale Berichterstellung.

Automatische Berichterstellung erfolgt nur im Rahmen der tatsächlich laufenden Anwendung beziehungsweise einer ausdrücklich implementierten und konfigurierten lokalen Ausführungsumgebung.

Es dürfen keine Hintergrundfunktionen versprochen werden, die technisch nicht implementiert sind.

---

## 39. Vorlagenmanagement

Implementiere einen zentralen Vorlagenmanager.

Vorlagen enthalten:

- Felder.
- Datentypen.
- Wertelisten.
- Stammdaten.
- Nummernkreise.
- Regex-Regeln.
- Formeln.
- Prozessschritte.
- Abhängigkeiten.
- Hierarchien.
- Adressatenprofile.
- Delegationsprofile.
- Berichte.
- Ansichten.
- Eingabelayouts.

Vorlagen müssen importiert, exportiert, dupliziert und versioniert werden können.

Unterstütze insbesondere:

- NE4.
- IT-Projektmanagement.
- Wasserfall.
- Scrum.
- Kanban.
- Scrumban.
- Hybrid.
- Stage-Gate.
- PRINCE2-orientierte Planung.
- PMI-/PMBOK-orientierte Planung.
- IPMA-orientierte Planung.
- V-Modell-XT-orientierte Planung.
- SAFe-orientierte Planung.
- Lean.
- Six Sigma.
- ITIL-orientierte Prozesse.
- Individuelle Unternehmensvorlagen.

Behaupte keine vollständige Framework-Konformität oder Zertifizierung allein aufgrund einer Vorlage.

---

# TEIL K – UI, UX UND BEDIENKONZEPT

## 40. Einheitliche moderne Benutzeroberfläche

Analysiere die bestehenden Desktop-Ansichten sowie den ursprünglichen HTML-UI-Entwurf im Konzeptbranch.

Entwickle eine konsistente moderne Desktop-Oberfläche.

Die Anwendung soll sich nicht wie eine Sammlung voneinander unabhängiger Formulare anfühlen.

Verwende:

- Einheitliche Design-Tokens.
- Konsistente Icons.
- Einheitliche Abstände.
- Moderne Formulare.
- Gruppierte Eingabefelder.
- Übersichtliche Tabellen.
- Kartenansichten.
- Kontextbezogene Aktionen.
- Such- und Filterfunktionen.
- Konfigurierbare Dashboard-Widgets.
- Hell- und Dunkelmodus.
- Responsive Anpassung an unterschiedliche Fenstergrößen.
- Skalierbare Schrift.
- Einheitliche Fehlermeldungen.
- Bestätigungsdialoge bei relevanten Änderungen.
- Sichtbare Speicherzustände.
- Leere Zustände mit Handlungsempfehlungen.
- Integrierte Hilfe.

## 41. Navigationsstruktur

Vermeide eine immer länger werdende unstrukturierte Seitenleiste.

Gruppiere die Navigation beispielsweise nach:

**Übersicht**

- Portfolio.
- Programme.
- Projekte.
- Dashboard.

**Projektarbeit**

- Objekte.
- Arbeitspakete.
- Projektstrukturplan.
- Gantt.
- Netzplan.
- Meilensteine.
- Kanban.
- Scrum.
- Kalender.

**Steuerung**

- Ressourcen.
- Budget und Kosten.
- Risiken.
- Delegationen.
- Reporting.

**Konfiguration**

- Felddefinitionen.
- Stammdaten.
- Wertelisten.
- Regex und Formeln.
- Nummernkreise.
- Prozessdesigner.
- Layoutdesigner.
- Adressatenprofile.
- Vorlagen.

**System**

- Import und Export.
- Sicherungen.
- Einstellungen.
- Hilfe.

Die tatsächlich sichtbaren Bereiche müssen je Projekt und Adressatenprofil konfigurierbar sein.

Verwende stabile symbolische View-IDs anstelle fest verdrahteter numerischer Ansichtspositionen.

Behebe die bekannten Probleme mit Menüzuordnung, Tour, Hilfe und Tastaturkürzeln.

---

## 42. Individualisierbare Dateneingabe

Die visuelle Datenerfassung muss unabhängig von der Excel-Spaltenreihenfolge konfigurierbar sein.

Unterstütze:

- Feldgruppen.
- Individuelle Reihenfolge.
- Feldbreiten.
- Individuelle Anzeigenamen.
- Ein- und Ausblenden.
- Pflichtfeldkennzeichnung.
- Kontextabhängige Felder.
- Bedingte Sichtbarkeit.
- Dynamische Auswahlwerte.
- Hilfetexte.
- Automatische Nummern.
- Berechnete Felder.
- Tabellenbearbeitung.
- Einzelobjektbearbeitung.
- Stapelbearbeitung.
- Kartenansicht.
- Tastaturnavigation.

Änderungen an einem Layout dürfen die ursprüngliche Excel-Struktur nicht verändern.

---

## 43. Barrierefreiheit

Ziel ist WCAG 2.2 AA, ohne unbelegte Konformitätsbehauptung.

Implementiere und teste:

- Vollständige Tastaturbedienung.
- Sichtbaren Fokus.
- Logische Tab-Reihenfolge.
- Semantische Beschriftungen.
- Screenreader-Ansagen.
- Ausreichende Kontraste.
- 200 Prozent Zoom.
- Bedienung ohne Farberkennung.
- Alternativen für grafische Ansichten.
- Alternativen für Drag-and-drop.
- Verständliche Fehlermeldungen.
- Zugängliche Dialoge.

Ergänze eigene axe-Tests für sämtliche neuen V2-Ansichten.

Bereite manuelle Prüfungen mit VoiceOver, Narrator und NVDA vor und führe diese aus, soweit die jeweilige Umgebung dies tatsächlich ermöglicht.

---

# TEIL L – VERBINDLICHE BEHEBUNG DER REVIEW-BEFUNDE

## 44. F01 – Manipulierbare Delegationsinformationen

Priorität P0.

Bisher verwendet der Rückimport Ausgangswerte und bearbeitbare Spalten aus der zurückgegebenen Excel-Datei.

Implementiere eine unabhängige vertrauenswürdige lokale Delegationsbaseline.

Prüfe sämtliche zurückgegebenen Objekt- und Feldreferenzen gegen die tatsächlich ausgegebene Delegation.

Eine Manipulation von `_Ursprung`, Spaltennamen, Ausgangswerten oder Metadaten darf den erlaubten Bearbeitungsumfang nicht erweitern.

Relevante Dateien:

- `src/domain/delegation.ts`
- `src/service/delegate.ts`
- `src/service/app-service.ts`

Ergänze gezielte Manipulations- und Regressionstests.

## 45. F02 – Unvollständige V2-Validierung beim Delegationsrückimport

Priorität P0.

Stelle sicher, dass bestehende und neu angelegte Objekte beim Rückimport dieselbe vollständige V2-Feld-, Formel-, Pflichtfeld- und Prozessvalidierung durchlaufen.

Berechnete Felder müssen neu berechnet werden.

Nicht mitgegebene Pflichtfelder und blockierende Regeln müssen berücksichtigt werden.

Verwende eine gemeinsame zentrale Validierungspipeline für sämtliche Bearbeitungswege.

## 46. F03 – Fehlende Nummernreservierung

Priorität P0.

Untersuche den bisherigen Fehlerpfad, bei dem eine nicht vorhandene Reservierung einen allgemeinen Fehler zurückgibt, anschließend jedoch nur objektbezogene Fehler berücksichtigt werden.

Unbekannte oder ungültige Reservierungen müssen grundsätzlich zur kontrollierten Ablehnung der betroffenen Neuanlagen führen.

Prüfe zusätzlich:

- Nummern außerhalb der Reservierung.
- Falsches Jahr.
- Falsches Schema.
- Ungültige Schrittweite.
- Mehrfachverwendung.
- Doppelte IDs.
- Bereits verbrauchte Nummern.
- Fehlende Delegationszuordnung.

Erstelle reproduzierbare Regressionstests.

## 47. F04 – Unvollständiger Nummernkreis-Roundtrip

Priorität P0.

Bisher werden beim Master-Import unter anderem verbrauchte Nummern mit `used: []` initialisiert.

Stelle den vollständigen Nummernkreiszustand wieder her.

Erhalte:

- Namen.
- IDs.
- Schema.
- Zählerstand.
- Startwert.
- Schrittweite.
- Gültigkeitsbereich.
- Aktuelles Jahr.
- Reset-Konfiguration.
- Reservierungsjahr.
- Reservierungsbereiche.
- Bereits verbrauchte Nummern.
- Geschlossene Reservierungen.
- Zugehörige Delegations-ID.

Verhindere Nummernwiederverwendung nach Wiederherstellung aus Excel.

## 48. F05 – Excel-Werte werden als Text geschrieben

Priorität P1, für Excel-Abnahme verpflichtend.

Prüfe den bestehenden XLSX-Generator unter `src/service/xlsx.ts`.

Implementiere typisierte Excel-Zellen entsprechend der fachlichen Felddefinition.

Textwerte, IDs, Zahlen, Datumswerte, Prozentwerte und Formeln müssen korrekt unterschieden werden.

Achte auf führende Nullen und Präzisionsgrenzen von Excel.

Schütze vor unbeabsichtigter Formelinjektion aus Benutzerdaten.

## 49. F06 – Verlust von Anzeigename und Layout

Priorität P1, für Full Roundtrip verpflichtend.

Der Anzeigename darf nicht über eine fest erwartete Spaltenüberschrift `Name` wiederhergestellt werden.

Speichere die exakte Feldzuordnung.

Erhalte außerdem:

- Eingabelayout.
- Feldgruppen.
- Feldreihenfolge.
- Anzeigenamen.
- Tabellenansichten.
- Spaltenbreiten.
- Sichtbarkeit.
- Individuelle Hilfetexte.
- Originale Excel-Zuordnung.

Ergänze Roundtrip-Tests mit individuellen Spaltennamen und bewusst abweichenden Layoutreihenfolgen.

## 50. F07 – Reservierung und Dateierstellung nicht vollständig atomar

Priorität P1.

Behebe den Fehlerfall, bei dem eine Reservierung in der Datenbank gespeichert wird, bevor die Delegationsdatei erfolgreich veröffentlicht wurde.

Entwickle einen nachvollziehbaren transaktionalen beziehungsweise wiederanlaufbaren Veröffentlichungsprozess.

Berücksichtige:

- Temporäre Datei.
- Vorbereitete Reservierung.
- Erfolgreiche Dateiveröffentlichung.
- Bestätigter Ausgabezustand.
- Fehlerzustand.
- Wiederanlauf.
- Sichere Behandlung nicht ausgegebener Nummernbereiche.

Da Dateisystem und SQLite keine gemeinsame atomare Transaktion besitzen, dokumentiere die gewählte Recovery-Strategie ausdrücklich.

Ergänze Fehler-Injektionstests für alle relevanten Unterbrechungspunkte.

---

# TEIL M – TECHNISCHE SCHULDEN UND SICHERHEIT

## 51. Bekannte technische Schulden

Bearbeite die offenen technischen Punkte aus `docs/v2/13-offene-punkte.md`.

Insbesondere:

- Stabile View-IDs.
- Navigation und Tastaturkürzel.
- Konsistentes Menü.
- Konsistente Hilfetour.
- Sporadisch fehlschlagende E2E-Tests.
- Dialog- und Rendering-Synchronisierung.
- Vermeidung unnötiger vollständiger Projektrewrites.
- Gezielte Datenbankupdates.
- Transaktionale Speicherung.
- Effiziente Abfragen.
- Große Zuordnungstabellen.
- Virtualisierung großer Tabellen und Listen.
- Performance der Terminplanung.
- Performance des Reportings.
- Versionierte Datenmodellmigrationen.
- Konsistente Zeilenenden und `.gitattributes`.
- Veraltete oder widersprüchliche Dokumentation.

## 52. Sicherheit und Datenschutz

Erhalte und überprüfe:

- Electron contextIsolation.
- Sandbox.
- Deaktivierten direkten Node-Zugriff im Renderer.
- Restriktive CSP.
- Validierte IPC-Schnittstellen.
- Keine unnötigen Netzwerkverbindungen.
- Keine Telemetrie.
- Keine externen CDN-Abhängigkeiten.
- Sichere Verarbeitung fremder XLSX- und PTDB-Dateien.
- Schutz vor übergroßen oder manipulierten ZIP-Archiven.
- Schutz vor Ressourcenerschöpfung.
- Sichere Regex-Verarbeitung.
- Sichere Formelverarbeitung.
- Schutz vor Formelinjektion.
- Datenminimierung.
- Vermeidung vertraulicher Inhalte in Exporten.
- Sichere Backup- und Restore-Verarbeitung.
- Versionsprüfung.
- Integritätsprüfung.

Keine echten Kunden-, Mitarbeiter- oder Unternehmensdaten in Repository, Test-Fixtures oder Screenshots.

Verwende ausschließlich synthetische Beispieldaten.

---

# TEIL N – DEMOS UND EXCEL-BEISPIELE

## 53. Vollständige Demoprojekte

Erstelle integrierte, zurücksetzbare Demoprojekte und passende Master-Excel-Dateien.

Mindestens:

| Demo | Inhalt |
|---|---|
| NE4 Standard | Bestehende Funktionen und Rückwärtskompatibilität |
| NE4 Großprojekt | Mindestens 300 synthetische Objekte |
| Wasserfall | Projektstrukturplan, Gantt, Meilensteine |
| Scrum | Backlog, Sprints, Story Points |
| Kanban | WIP, Statuswerte und Durchlaufzeiten |
| Hybrid | Klassische Freigaben und agile Teams |
| Stammdaten | Abhängige Listen und Verantwortlichkeiten |
| Regex und Formeln | Validierung und Berechnung |
| Nummernkreise | Jahreswechsel, Reservierung und Kollisionen |
| Delegation | Mehrere Empfänger und Konflikte |
| Portfolio | Mehrere Projekte und Ressourcen |
| Recovery | Vollständige Wiederherstellung aus Excel |

Ergänze für ausgewählte Großprojekttests auch synthetische Datenmengen mit 1.000, 5.000 und 10.000 Objekten innerhalb dokumentierter Produktgrenzen.

Jede Demo enthält:

- Vollständige Projektkonfiguration.
- Realistische synthetische Beispieldaten.
- Fachliche Beschreibung.
- Schritt-für-Schritt-Anleitung.
- Erwartete Ergebnisse.
- Passende Excel-Datei.
- Soweit relevant passende Delegationsdateien.
- Soweit relevant manipulierte Negativ-Fixtures für Tests.

Verwende Demos nicht nur zur Darstellung, sondern auch zur automatisierten fachlichen Regression.

---

# TEIL O – TESTSTRATEGIE UND QUALITÄTSSICHERUNG

## 54. Automatisierte Tests

Führe die vorhandenen Tests vollständig aus und ergänze fehlende Tests.

Erforderlich:

- Unit-Tests.
- Domain-Tests.
- Integrationstests.
- Repository-Tests.
- Migrationstests.
- Excel-Exporttests.
- Excel-Importtests.
- Roundtrip-Tests.
- Delegationstests.
- Sicherheits- und Manipulationstests.
- Nummernkreistests.
- Regex-Tests.
- Formeltests.
- Terminplanungstests.
- Ressourcenplanungstests.
- Scrum-Tests.
- Kanban-Tests.
- Reportingtests.
- Portfolio-Tests.
- Backup-Tests.
- Restore-Tests.
- Crash-Recovery-Tests.
- End-to-End-Tests.
- Regressionstests.
- Accessibility-Tests.
- Performance-Tests.

Jeder behobene Fehler erhält einen reproduzierbaren Regressionstest.

Keine vorhandenen Tests entfernen oder abschwächen, nur um ein erfolgreiches Gesamtergebnis zu erzielen.

Falls ein Test fachlich überholt ist, dokumentiere die Begründung seiner Änderung.

## 55. Excel-Praxistests

Die Prüfung mit einem eigenen XLSX-Leser allein ist nicht ausreichend.

Prüfe, soweit technisch verfügbar:

- Microsoft 365 Excel unter Windows.
- Microsoft 365 Excel unter macOS.
- Excel Online.
- Ältere unterstützte Excel-Versionen.

Teste:

- Öffnen ohne Reparaturmeldung.
- Speichern und erneutes Öffnen.
- Native Zahlen.
- Native Datumswerte.
- Währungs- und Prozentformate.
- Formeln.
- Neuberechnung.
- REGEXTEST.
- REGEXEXTRACT.
- REGEXREPLACE.
- Dropdowns.
- Abhängige Dropdowns.
- Benannte Bereiche.
- Blattschutz.
- Copy-and-paste.
- Sortieren.
- Filtern.
- Neue Zeilen.
- Reservierte IDs.
- Änderungen an Stammdaten.
- Master-Rückimport.
- Delegationsrückimport.
- Ungültige Eingaben.
- Manipulierte Daten.
- Dateisperren.

Falls echtes Microsoft Excel in der Entwicklungsumgebung nicht verfügbar ist, implementiere trotzdem alle technisch möglichen Funktionen und automatisierten OOXML-Prüfungen.

Erstelle zusätzlich reproduzierbare Testdateien und einen detaillierten manuellen Excel-Abnahmeplan.

Markiere die praktische Excel-Kompatibilität bis zu ihrer tatsächlichen Prüfung ausdrücklich als offen.

Kein Ersatzprogramm darf als vollständiger Nachweis für die Kompatibilität mit Microsoft Excel ausgegeben werden.

## 56. Plattformtests

Prüfe soweit verfügbar:

- Windows x64.
- Windows ARM64.
- macOS Apple Silicon.
- macOS Intel.

Berücksichtige:

- Installation.
- Programmstart.
- Upgrade.
- Datenmigration.
- Sicherung.
- Wiederherstellung.
- Dateiauswahl.
- Dateisperren.
- Unterschiedliche Bildschirmauflösungen.
- Hell-/Dunkelmodus.
- Tastatur.
- Screenreader.

Verändere bestehende Signing-, Notarisierungs-, Microsoft-Store- und Release-Prozesse nicht ohne ausdrückliche Freigabe.

Erstelle keine Release-Tags.

## 57. Performance

Definiere nachvollziehbare Messszenarien für:

- Projektöffnung.
- Excel-Import.
- Excel-Export.
- Tabellenbearbeitung.
- Wertelisten.
- Regelprüfung.
- Formelberechnung.
- Terminberechnung.
- Gantt.
- Netzplan.
- Delegationsrückimport.
- Portfolioauswertung.
- Backup.
- Wiederherstellung.

Teste steigende Datenmengen und dokumentiere:

- Umgebung.
- Datenmenge.
- Laufzeit.
- Speicherverbrauch.
- Bekannte Engpässe.
- Empfohlene Produktgrenzen.

Vermeide unnötige vollständige Neuberechnungen und vollständige DOM-Renderings bei einzelnen Änderungen.

---

# TEIL P – DOKUMENTATION UND ABNAHME

## 58. Verbindliche Dokumentation

Aktualisiere sämtliche betroffenen Dokumente.

Erstelle beziehungsweise vervollständige insbesondere:

- `docs/v2/13-offene-punkte.md`
- `docs/v2/14-soll-ist-matrix.md`
- `docs/v2/15-abnahmekriterien.md`
- `docs/v2/16-excel-kompatibilitaet.md`
- `docs/v2/17-review-findings.md`
- `docs/v2/18-testbericht.md`
- `docs/v2/19-rest-roadmap.md`
- `docs/v2/20-implementierungsstatus.md`
- `docs/v2/21-datenmodell.md`
- `docs/v2/22-excel-formatvertrag.md`
- `docs/v2/23-delegationsarchitektur.md`
- `docs/v2/24-formel-und-regelengine.md`
- `docs/v2/25-ui-architektur.md`
- `docs/v2/26-performance.md`
- `docs/v2/27-migration-und-recovery.md`
- `docs/v2/28-abnahmebericht.md`

Falls Dokumente bereits unter anderen Namen vorhanden sind, konsolidiere diese sinnvoll anstatt unnötige Duplikate zu erzeugen.

Kennzeichne überholte ADRs und Dokumente nachvollziehbar als ersetzt.

## 59. Integrierte Anwenderhilfe

Jedes Modul benötigt eine vollständige Hilfe innerhalb der Anwendung.

Enthalten sein müssen:

- Zweck.
- Voraussetzungen.
- Fachliche Erklärung.
- Bedienungsanleitung.
- Beispiele.
- Screenshots.
- Typische Fehler.
- Fehlerbehebung.
- Excel-Verhalten.
- Delegationsverhalten.
- Grenzen.
- Weiterführende Hilfe.

Aktualisiere Handbuch, Schnellstart und FAQ.

Erstelle Screenshots aus der tatsächlich laufenden Anwendung und nicht ausschließlich aus Mockups.

Die Hilfe muss offline verfügbar sein.

---

# TEIL Q – UMSETZUNGSREIHENFOLGE

## 60. Verbindliche interne Arbeitsphasen

Bearbeite die folgenden Phasen innerhalb dieses zusammenhängenden Entwicklungsauftrags.

### Phase I – Datenintegrität und technische Korrekturen

- Review-Befunde F01 bis F07.
- Vertrauenswürdige Delegationsbaseline.
- Zentrale Validierungspipeline.
- Nummernkreissicherheit.
- Recovery-Mechanismen.
- Regressionstests.

### Phase J – Vollständiger Excel-Roundtrip

- Vollständiges Metadatenmodell.
- Verlustfreier fachlicher Export und Import.
- Stabile IDs.
- Historie.
- Automatischer Master-Export.
- Externe Excel-Änderungen und Merge.
- Vollständiger Wiederherstellungstest.

### Phase K – Native Excel-Funktionalität

- Typisierte Excel-Zellen.
- Dropdowns.
- Wertelisten.
- Abhängige Auswahl.
- Regex.
- Formeln.
- Standardwerte.
- Kompatibilitätsprofile.

### Phase L – Delegationsmanagement

- Themenblöcke.
- Teams.
- Sprints.
- Wiederverwendbare Profile.
- Empfänger.
- Fristen.
- Delegationscockpit.
- Vollständige Rückimportlogik.

### Phase M – Projektplanung und Visualisierung

- PSP.
- Netzplan.
- Gantt.
- Baseline.
- Ist-Termine.
- Prognosen.
- Meilensteine.
- Kalender.
- Verknüpfung mit Prozessregeln.

### Phase N – Agile und hybride Methoden

- Scrum.
- Kanban.
- Story Points.
- Velocity.
- Backlogs.
- Burndown.
- Burnup.
- Mehrere Boards.
- Sprintkapazität.
- Hybride Planung.

### Phase O – Managementfunktionen

- Ressourcen.
- Kapazitäten.
- Budget.
- Kosten.
- Risiken.
- Adressaten.
- Reporting.
- Programme.
- Portfolios.
- Vorlagen.

### Phase P – Produktreife und Abnahme

- UI-Konsolidierung.
- Accessibility.
- Performance.
- Demoprojekte.
- Excel-Praxistests, soweit verfügbar.
- Plattformtests, soweit verfügbar.
- Regressionstests.
- Anwenderhilfe.
- Technische Dokumentation.
- Abnahmebericht.

Passe die technische Reihenfolge bei begründeten Abhängigkeiten an, ohne Anforderungen zu streichen.

Behandle diese Phasen nicht als getrennte Aufträge, die jeweils neu freigegeben werden müssen.

---

# TEIL R – DEFINITION OF DONE

## 61. Verbindliche Fertigstellungskriterien

Eine Funktion gilt nur dann als abgeschlossen, wenn:

- Die fachliche Anforderung erfüllt ist.
- Die Domain-Logik implementiert ist.
- Die Daten persistent gespeichert werden.
- Die Funktion nach Neustart verfügbar bleibt.
- Eine geeignete Benutzeroberfläche vorhanden ist.
- Die Excel-Abbildung implementiert ist, soweit relevant.
- Die Delegationsintegration implementiert ist, soweit relevant.
- Datenvalidierung vorhanden ist.
- Fehlerbehandlung vorhanden ist.
- Bestehende Funktionen weiterhin funktionieren.
- Relevante automatisierte Tests tatsächlich erfolgreich ausgeführt wurden.
- Die Anwenderhilfe aktualisiert wurde.
- Die technische Dokumentation aktualisiert wurde.
- Die Soll-Ist-Matrix aktualisiert wurde.

Ein leerer Menüpunkt, ein Platzhalter, ein statischer Screenshot, ein nicht angebundener Rechenkern oder eine reine Konzeptdokumentation gelten nicht als fertiggestellte Funktion.

---

## 62. Verbindliche Release-Abnahmecheckliste

- [ ] Vollständige Umsetzung von Issue #5 geprüft.
- [ ] Alle offenen Punkte aus `docs/v2/13-offene-punkte.md` bearbeitet.
- [ ] Review-Befunde F01 bis F07 behoben und getestet.
- [ ] Vollständige Wiederherstellung allein aus Excel möglich.
- [ ] Kein Verlust von Gates, Regeln, IDs oder Konfigurationen.
- [ ] Nummernkreise vollständig wiederherstellbar.
- [ ] Reservierte Nummernbereiche sicher verwaltet.
- [ ] Automatische Master-Excel-Aktualisierung implementiert.
- [ ] Native Excel-Datentypen implementiert.
- [ ] Native Excel-Formeln implementiert.
- [ ] Regex-Regeln in unterstützten Excel-Versionen implementiert.
- [ ] Statische und dynamische Wertelisten implementiert.
- [ ] Abhängige Dropdowns implementiert.
- [ ] Konfiguration direkt über Excel möglich.
- [ ] Vertrauenswürdige Delegationsbaseline implementiert.
- [ ] Delegation kompletter Themenblöcke möglich.
- [ ] Delegationsprofile, Historie und Rückgabefristen vorhanden.
- [ ] Vollständige Validierung sämtlicher Bearbeitungswege vorhanden.
- [ ] Objektübergreifende Abhängigkeiten integriert.
- [ ] Grafischer Projektstrukturplan vorhanden.
- [ ] Interaktives Gantt-Diagramm vorhanden.
- [ ] Grafischer Netzplan vorhanden.
- [ ] Baseline, Ist-Termine und Prognosen integriert.
- [ ] Meilensteinmanagement vollständig.
- [ ] Scrum einschließlich Story Points und agiler Kennzahlen.
- [ ] Kanban einschließlich WIP-Regeln und Kennzahlen.
- [ ] Hybride Projektplanung integriert.
- [ ] Ressourcen- und Kapazitätsmanagement vorhanden.
- [ ] Budget- und Kostenmanagement vorhanden.
- [ ] Risikomanagement vorhanden.
- [ ] Adressatenprofile und Reporting vorhanden.
- [ ] Portfolio- und Programmmanagement vorhanden.
- [ ] Vorlagenmanager vorhanden.
- [ ] Integrierte Demoprojekte vorhanden.
- [ ] Passende Excel-Beispieldateien vorhanden.
- [ ] NE4-Rückwärtskompatibilität geprüft.
- [ ] Datenmigration geprüft.
- [ ] Backup und Recovery geprüft.
- [ ] Sicherheits- und Manipulationstests durchgeführt.
- [ ] Performance geprüft.
- [ ] Accessibility geprüft.
- [ ] Praktische Excel-Kompatibilität nachgewiesen oder ausdrücklich als Abnahmeblocker dokumentiert.
- [ ] Windows- und macOS-Prüfungen nachgewiesen oder ausdrücklich als offen dokumentiert.
- [ ] Vollständige Anwenderhilfe vorhanden.
- [ ] Vollständige technische Dokumentation vorhanden.
- [ ] Alle tatsächlich verfügbaren automatisierten Tests erfolgreich.
- [ ] Draft-Pull-Request mit vollständigem Implementierungsbericht erstellt.
- [ ] Keine unautorisierten Releases oder Veröffentlichungen durchgeführt.

---

# TEIL S – ABSCHLUSS UND ERGEBNISBERICHT

## 63. Abschlussbericht

Erstelle am Ende einen vollständigen Abnahmebericht.

Dieser enthält:

1. Zusammenfassung der Zielarchitektur.
2. Geprüften Ausgangsstand.
3. Verwendeten Entwicklungsbranch.
4. Implementierte Funktionen.
5. Behobene Fehler.
6. Architekturentscheidungen.
7. Datenmodelländerungen.
8. Migrationsinformationen.
9. Excel-Formatänderungen.
10. Teststatistik.
11. Tatsächlich ausgeführte Testbefehle.
12. Testergebnisse.
13. Performance-Ergebnisse.
14. Sicherheitsprüfungen.
15. Screenshots der Anwendung.
16. Neue Demoprojekte.
17. Links zu Beispieldateien.
18. Links zur Dokumentation.
19. Links zu Commits.
20. Link zum Draft-Pull-Request.
21. Bekannte Einschränkungen.
22. Verbleibende externe Abnahmeaufgaben.
23. Empfohlene Merge-Reihenfolge.
24. Release-Empfehlung.

Erstelle abschließend eine vollständig aktualisierte Soll-Ist-Matrix.

Unterscheide zwischen:

- Implementiert und getestet.
- Implementiert, externe Prüfung offen.
- Teilweise implementiert.
- Nicht implementiert.
- Bewusst ausgeschlossen.
- Durch externe Voraussetzungen blockiert.

Eine Prozentangabe zur Vollständigkeit darf nur aus einer nachvollziehbaren Anforderungsmatrix abgeleitet werden.

Issue #5 bleibt offen, solange verbindliche Abnahmekriterien nicht erfüllt beziehungsweise nicht ausdrücklich durch den Eigentümer akzeptiert wurden.

## 64. Abschließende Arbeitsanweisung

Beginne jetzt mit der Analyse des aktuellen Repository-Zustands.

Erstelle die verbindliche Aufgaben- und Anforderungsmatrix und arbeite anschließend alle beschriebenen Anforderungen möglichst vollständig in einem zusammenhängenden Entwicklungsdurchlauf ab.

Nutze die vorhandene Implementierung und erweitere diese gezielt.

Erstelle nicht nur einen weiteren Plan.

Implementiere, integriere, teste, korrigiere und dokumentiere sämtliche Funktionen.

Arbeite selbstständig weiter, solange noch technisch umsetzbare Anforderungen vorhanden sind.

Wenn externe Testumgebungen, Berechtigungen oder Werkzeuge fehlen, dokumentiere diese konkret, erstelle die notwendigen Testartefakte und setze alle anderen Aufgaben fort.

Beende den Auftrag mit einem nachvollziehbaren Entwicklungsstand, einem vollständigen Abnahmebericht und einem geeigneten Draft-Pull-Request zur Prüfung durch den Repository-Eigentümer.

Kein automatischer Merge, kein Release, kein Versions-Tag und keine Store-Veröffentlichung.

**Das übergeordnete Ziel lautet:**

ProzessTracking V2 ist eine universelle, lokal betriebene, Excel-basierte Low-Code-Plattform, die beliebige Prozesse und Projekte einschließlich klassischer, agiler und hybrider Methoden vollständig verwalten, planen, visualisieren, delegieren und allein aus einer Master-Excel-Datei fachlich wiederherstellen kann.