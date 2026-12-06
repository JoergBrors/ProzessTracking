# ADR 0017: Zustandsmaschine der Store-Veröffentlichung

Status: angenommen (06.12.2026). Gilt für `store.yml`, `store-submit.yml`, `store-deploy.yml` und `scripts/store/`.

## Entscheidung
Der Store-Zustand wird aus **strukturierten REST-Antworten** (Anwendung, zuletzt veröffentlichte und offene Einreichung) gelesen, nicht aus der Konsolenausgabe des CLI. Die reine Regelfunktion `decide()` in `scripts/store/state.mjs` liefert genau einen Zustand:

| Zustand | Bedingung | Folge |
|---|---|---|
| `proceed` | keine offene Einreichung, Version höher als veröffentlicht, `TargetPublishMode` = Manual, keine fatalen Fehler | Einreichung erlaubt, aber nur mit `STORE_PUBLISH_ENABLED=true` |
| `blocked` | offene Einreichung in Bearbeitung (`PreProcessing`, `Certification`, `Release`, `PendingPublication`, `Publishing`, `CommitStarted`) | warten. **Kein Fehler des Builds**: Job grün, Hinweis in der Zusammenfassung, nichts geändert |
| `decide` | Entwurf (`PendingCommit`), fehlgeschlagen oder abgebrochen, Fehler in `statusDetails`, unbekannter Status | Mensch entscheidet; nichts wird gelöscht oder überschrieben |
| `failed` | Version nicht höher, ungültig, `TargetPublishMode` ≠ Manual, keine Anmeldung, Antwort unbrauchbar | Job rot |

Übergänge im Store selbst (Zertifizierung → Veröffentlichung) geschehen außerhalb; die Pipeline liest sie nur. Nach „Certification“ folgt „blocked“, bis die Einreichung abgeschlossen ist, danach „proceed“ für die nächste Version.

## Regeln
- **Warnungen vs. Fehler:** `statusDetails.errors` sind fatal (veröffentlicht: `failed`, offen: `decide`). Warnungen werden gemeldet; `SalesUnsupportedWarning` ist ausdrücklich nicht fatal.
- **Nie löschen/überschreiben:** Die Pipeline ruft weder Löschen noch Abbrechen auf. Hochladen (`msstore publish`) legt eine neue Einreichung an und läuft nur im Zustand `proceed`.
- **Wiederholung:** nur GET und Token-Anfrage, nur bei 408/429/5xx und Netzfehlern, höchstens 4 Versuche mit wachsender Pause. 4xx (z. B. 403) werden sofort gemeldet.
- **Veröffentlichung manuell:** `TargetPublishMode` muss `Manual` sein; andernfalls `failed`.
- **Preise/Märkte:** Märkte mit `NotAvailable` werden nur aufgelistet. Keine automatische Änderung von Ländern oder Preisen.
- **Version:** Die Store-Version (a.b.c.0) muss über der veröffentlichten liegen. Achtung: `0.9.0-rc.N` ergibt immer `0.9.0.0`.
- **Freigabe:** Jeder Lauf des Jobs (Tag oder erneutes Deployment) läuft in der unveränderten Umgebung `microsoft-store-production`.
- **Erneutes Deployment:** `store-deploy.yml` nimmt Lauf-ID und erwarteten Commit, lädt das Artefakt des früheren Laufs, prüft Commit und SHA-256 gegen `manifest.json` und ruft denselben Einreichungsjob auf. Kein Build, kein neuer Tag nötig; die Aufrufe müssen von einem Tag `v*` ausgehen, der diese Datei enthält (Umgebungsregel).

## Folgen / Grenzen
- Die REST-Feldnamen sind aus der Dokumentation abgeleitet und mit dem echten Store noch nicht gelaufen. Der erste Lauf zeigt, ob sie passen; unbekannte Status führen vorsichtig zu `decide`.
- Hochladen und Metadaten setzen laufen weiter über das CLI (v0.4.4, Vorschau); nur Lesen ist REST.
- Artefakte früherer Läufe (vor diesem ADR) haben kein Manifest und können nicht erneut ausgeliefert werden.
