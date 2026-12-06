# Phase D, Teil 2: reservierte Nummern in der Delegation

**Ablauf.** Hat die Objekt-ID einen Nummernkreis, kann beim Delegieren „Neue Objekte: Nummern reservieren“ mit Anzahl (1–500) und Namen der Delegation angegeben werden. `exportDelegation` reserviert den Block (`numbering.reserve`), schreibt ihn als gesperrte ID-Zeilen mit gelben Eingabezellen ans Ende des Blattes „Erfassung“ und speichert die Reservierung **zusammen** mit der Datei im Projekt (Revision +1). Der Hauptzähler überspringt den Block ab sofort. Der Name der Delegation und der Nummernkreis stehen in `_Ursprung` (Zeile 2, Spalten C und D; ältere Dateien ohne diese Zellen bleiben lesbar).

**Rückgabe.** `merge` erkennt Zeilen mit unbekannter ID, wenn die Datei eine Reservierung nennt. `checkReturned` prüft Schema, Block der Delegation, Jahr, Wiederholung und Vorhandensein im Projekt. Felder werden mit `checkCell` typgeprüft, Standardwerte und Formeln gelten. Ergebnis je neues Objekt: eine Änderung „(neues Objekt)“ mit Zustand übernehmbar oder abgewiesen (mit Grund). Übernommene Nummern werden als verbraucht markiert (`accept`); wird dieselbe Datei erneut gelesen, entsteht nichts doppelt. Ungenutzte Nummern (leere Zeile) verfallen und sind kein Objekt.

## Nicht geprüft / Grenzen
- Zeile-für-Zeile-Regeln der Prozessschritte (Vorgänger, Gates) werden bei neuen Objekten **nicht** geprüft; Pflichtfelder nur für zurückgegebene Spalten. Nicht mitgegebene Pflichtfelder bleiben leer.
- Verfallene oder nie zurückgegebene Nummern werden nicht freigegeben (bewusst: nie doppelt vergeben). Es gibt keine Oberfläche, eine Reservierung zu schließen oder einzusehen.
- Eine Delegation heißt je Nummernkreis einmalig; eine zweite Reservierung unter demselben Namen wird abgewiesen.
- Echtes Excel: die Datei wurde nicht in Excel geöffnet; die Rückgabe im Test wird mit dem eigenen Leser gelesen.
- Offen für Phase D: Verlauf/Historie der Delegationen, mehrere Empfänger je Objekt.
