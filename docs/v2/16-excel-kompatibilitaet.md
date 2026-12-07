# V2: Excel-Kompatibilität

Stand: nur gegen den eigenen XLSX-Leser und gegen die Dateistruktur geprüft. **Keine** erzeugte Datei wurde in echtem Excel geöffnet. Alle Aussagen unten über das Verhalten in Excel sind daher Annahmen aus der Dateiformat-Spezifikation (ECMA-376), nicht Messungen.

## Was die Master-Datei in Excel bietet (Phase K)
Erzeugt von `src/service/master-book.ts` aus `src/domain/v2/excelview.ts`, geschrieben von `src/service/xlsx.ts`.
| Funktion | Umsetzung | Hinweis |
|---|---|---|
| Native Zahl, Datum, Währung, Prozent | typisierte Zellen mit Zahlenformat | Werte, die nicht verlustfrei darstellbar sind (zum Beispiel mehr als 15 Stellen, führende Nullen), bleiben Text |
| Text für IDs und führende Nullen | Textformat, Formel-Schutz per Anführungszeichen-Präfix | |
| Fixierte Kopfzeile, Filter, Spaltenbreiten | `pane`, `autoFilter`, `cols` | |
| Kennzeichnung | Kopf blau = bearbeitbar, grau = Kennung oder berechnet; leere Pflichtfelder rot hinterlegt (bedingte Formatierung) | kein Blattschutz (keine Sicherheitsgrenze) |
| Statische Dropdowns | Datenüberprüfung `list` (Ja/Nein) | |
| Dynamische Dropdowns | benannte Bereiche auf das Blatt `Auswahllisten` (nur aktive Werte) | |
| Abhängige Dropdowns | `INDIRECT("D_<Feld>_"&MATCH(Obergruppe;Liste;0))` auf benannte Bereiche je Obergruppen-Eintrag | Position in der Liste, deshalb nach Änderung der Liste neu exportieren |
| Zahl, Datum | Datenüberprüfung `decimal`, `date` mit Fehlermeldung | |
| Eingabehilfe | Eingabemeldung aus dem Hilfetext des Feldes | |
| Regex | Profil **Alle Excel-Versionen**: nur als Eingabehinweis; Profil **Microsoft 365 / Excel 2024**: Datenüberprüfung `custom` mit `_xlfn.REGEXTEST` | dokumentierter Fallback; die App prüft beim Zurückholen in jedem Fall |
| Excel-Tabellen (ListObject) | **nicht** umgesetzt; Ersatz: AutoFilter und fixierte Kopfzeile | |
| Excel-Zellformeln | **nicht** umgesetzt; Berechnungsformeln rechnet die App, das Blatt `Formeln` führt Ausdruck und Beispiel | |
| Importieren fremder Dropdowns, benannter Bereiche, Datenüberprüfungen | **nicht** umgesetzt | |

Das Profil wird unter „Einstellungen“ gewählt (Meta `excel_profile`, Standard „Alle Excel-Versionen“).

## Grenzen, die Excel setzt
- Datenüberprüfung gilt nur beim Tippen, nicht beim Einfügen; deshalb wird **jeder** Wert beim Zurückholen (Merge, Delegationsrückgabe) neu geprüft.
- Listen mit Kommas oder mehr als 255 Zeichen funktionieren als Literal nicht; deshalb benannte Bereiche.
- Blattschutz ist keine Sicherheitsgrenze; vertrauliche Daten werden tatsächlich weggelassen (Delegation: Gruppe „Weglassen“).

## Praxistest, den jemand mit Excel ausführen muss
1. Unter „Einstellungen“ einen Master-Ordner wählen, die erzeugte `.master.xlsx` in Excel öffnen: Warnung oder Reparaturmeldung? (Wenn ja: Meldung notieren.)
2. In `Arbeitspakete`: Dropdown einer Liste öffnen; abhängiges Dropdown nach Wechsel der Obergruppe; Datum-/Zahlfeld mit falschem Wert; leeres Pflichtfeld rot?
3. Profil „Microsoft 365“ wählen, Datei neu erzeugen, Regex-Feld mit falschem Wert füllen: wird abgewiesen?
4. Wert ändern, speichern, schließen, in der App „Externe Änderungen aus Master-Excel prüfen …“: Vorschau stimmt?
5. Dasselbe mit einer Delegationsdatei aus dem Demo-Katalog („Beispieldateien speichern …“).
Ergebnisse bitte in `18-testbericht.md` unter „Excel-Praxistest“ eintragen.
