# Root Cause Analysis: Store-Job, Exit-Code 127 (06.12.2026)

Lauf `47671883524` (Tag `v0.9.0-rc.6`, 2. Versuch). Gelesen aus dem Protokoll.

## Befund
1. Anmeldung, `apps get` und `submission status` liefen durch („Found Pending Submission“).
2. `msstore submission get` meldete nach „Retrieving Pending Submission“ rund 55 Sekunden später nur „Error!“. Danach „Process completed with exit code 127“.
3. Der erste Fehlversuch („Could not find the Application“) war ein HTTP 403 (Berechtigung); er war beim 2. Versuch behoben.

## Ursache (was belegt ist, was nicht)
- **Belegt:** Der Fehler tritt beim Abruf der *offenen* Einreichung auf, die laut Ihrer Diagnose in „Certification“ steht. Das CLI zeigt dort bei jeder Ausnahme nur „Error!“ und schreibt Details nur in sein internes Log. Die Fehlermeldung ist im Workflow-Protokoll also nicht sichtbar.
- **Belegt:** Der Workflow wertete die Konsolenausgabe des CLI aus (Banner, Statuszeilen, JSON). Eine laufende Zertifizierung wurde nicht als eigener Zustand behandelt, sondern als Fehler.
- **Nicht belegt:** Warum das CLI auf dem Runner scheitert, lokal aber nicht. Die Wartezeit von ~55 s spricht für Zeitüberschreitung oder Wiederholungen im CLI beim Laden der Paketdetails. Die Herkunft von 127 (üblicherweise „Befehl nicht gefunden“) ist ebenfalls nicht geklärt; ein fehlender Befehl ist unwahrscheinlich, weil vorher mehrere `msstore`-Aufrufe liefen. Eine lokale CLI-Version konnte ich hier nicht abfragen (`msstore` ist auf diesem Rechner nicht installiert). **Bitte `msstore --version` vergleichen:** Der Runner nutzt v0.4.4 (aktuellste Version laut GitHub).

## Maßnahmen
- Der Zustand wird per REST gelesen (`scripts/store/api.mjs`), mit begrenzten Wiederholungen. Die CLI-Textausgabe wird nicht mehr ausgewertet.
- Laufende Zertifizierung = `blocked`: Job grün, nichts verändert.
- Das CLI wird nur noch für Upload und Einreichung gestartet (nur Zustand `proceed` und Freigabe-Variable).
- Offen: Ob das REST-Lesen auf dem Runner funktioniert, zeigt erst ein Lauf mit Freigabe.

## Weitere Funde
- **Version:** Die veröffentlichte Version ist `0.9.0.0` (rc.5). `0.9.0-rc.6` ergibt ebenfalls `0.9.0.0`; der Store würde sie ablehnen. Die neue Prüfung meldet das als `failed`. Nächste Store-Version nur mit höherem a.b.c, z. B. 0.9.1 (Ihre Entscheidung).
- **Texte:** Die englischen Texte (en-us) waren vollständig vorhanden. In Release Notes und Beschreibungen fand ich keine redaktionellen Anweisungen; die Prüfung weist solche Marker jetzt ab. Eine separate Lizenztext-Datei im Store-Eintrag gibt es im Repository nicht.
- **Märkte:** Die Liste der Märkte mit `NotAvailable` kenne ich nicht (kein Zugriff auf die Daten); der Preflight listet sie im nächsten Lauf. Keine Änderung der Länder- oder Preisstrategie.
