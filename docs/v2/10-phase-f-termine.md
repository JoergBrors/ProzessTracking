# Phase F: Terminplanung

**Rechenkern** (`src/domain/v2/schedule.ts`, rein): Vorwärts- und Rückwärtsrechnung (Critical Path Method) auf einem Arbeitskalender. Zeiten sind Arbeitstag-Indizes; ein Objekt belegt `[Start, Start + Dauer)`. Arten: EA, AA, EE, AE mit Versatz in Arbeitstagen (auch negativ = Überlappung). „Frühester Start“ je Objekt; bei Dauer 0 (Meilenstein) ist der Termin **fest**: wird er verfehlt, steht es im Hinweis und die Vorgänger zeigen negativen Puffer. Ergebnis je Objekt: Start, Ende, Puffer (Arbeitstage), kritisch (Puffer ≤ 0). Zyklen werden gemeldet statt zu hängen; Planungszeitraum 6000 Arbeitstage.

**Konfiguration** (`rel.plan`, im selben JSON wie die Struktur, kein Schemawechsel): Projektstart, Spalte der Dauer, Spalte des Termins, Standarddauer, Arbeitstage (Mo–So), Feiertage. `planOf` (`planning.ts`) liest die Zellen; ungültige Dauer oder ungültiges Datum werden gemeldet, die Zeile wird mit Standarddauer beziehungsweise ohne Termin gerechnet.

**Oberfläche:** Ansicht „Termine“ (nach „Struktur“): Planung festlegen und speichern, darunter Terminplan, Projektende, kritischer Pfad und Hinweise. Es wird **nichts in die Zellen zurückgeschrieben**.

**Excel:** Blatt `Meilensteine` wird aus Objekten mit Dauer 0 gefüllt (Soll = Terminzelle, Prognose = berechnet, Ist leer).

## Nicht umgesetzt / nicht geprüft
- Die Planungskonfiguration (Projektstart, Dauer-/Terminspalte, Standarddauer, Arbeitstage, Feiertage) steht in den optionalen Blättern `Planung` und `Feiertage` der Mastervorlage und geht hin und zurück; `checkMaster` prüft Datum, Spalten und Arbeitstage.
- Keine Gantt-/Netzplan-Grafik, keine Ressourcen, keine Ist-Termine und kein Neuplanen aus Ist-Daten; kein „Spätestes Ende“ für normale Aufgaben (nur feste Meilensteine).
- Unterschiedliche Kalender je Objekt und Teilzeit-Tage gibt es nicht. Feiertage müssen von Hand gepflegt werden.
- Terminregeln der Prozessschritte (Frist-Gates) sind unabhängig von dieser Berechnung.
- Tests: Rechenkern mit Handrechnungen (Wochenende, Feiertag, vier Arten, negativer Versatz, Meilenstein, Zyklus), Planung aus Zellen, e2e über die Oberfläche. Nicht geprüft: Verhalten bei sehr großen Plänen (Zeit) und in echtem Excel.
