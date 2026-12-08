# ADR 0027: Einwilligung vor externen Übertragungen (Microsoft Store 10.5)

Status: umgesetzt auf `feature/v3-store-privacy`. Geprüft gegen die Store Policies 7.20 (gültig ab 22.10.2026).

## Entscheidung
- Der Hauptprozess prüft vor jedem Aufruf, der das Netz nutzt (Modelle, Verbindungstest, Frage, Modellprüfung, MCP-Prüfung und -Anmeldung, bestätigte MCP-Aufrufe), ob für jeden Empfänger eine Einwilligung vorliegt. Die Empfänger leitet er aus den gespeicherten Einstellungen ab.
- Empfänger sind Anbieter samt Endpunkt, Internetsuche und jeder MCP-Server, mit Projektinhalten („@“) gesondert. `NOTICE_VERSION` wird erhöht, wenn wesentlich mehr übertragen wird.
- Gespeichert werden Empfänger, Datum und Fassung in `ai-consent.json`, nicht in Sicherungen. Widerruf löscht die Datei und bricht laufende Anfragen ab; „Zugang entfernen“ widerruft ebenfalls.
- Automatische Folgeanfragen gehören zu der Anfrage, für die geprüft wurde, und enden mit dem Abbruch.
- 10.5.3 und 10.5.5: Die Zustimmung ist nur mit einer nicht vorausgewählten Erklärung zu Daten Dritter und sensiblen Daten möglich.

- 11.16: Unter jeder Antwort bereitet „Antwort melden“ eine E-Mail an die Support-Adresse vor; die Anwendung sendet selbst nichts.

## Verbleibende Abweichungen
| Policy | Abweichung | Nötig |
|---|---|---|
| 10.5.1 | Die Erklärung ist neu verfasst und **nicht rechtlich geprüft**. Die URL im Partner Center ist nicht gesetzt oder geprüft. | Prüfung durch den Eigentümer; URL auf eine veröffentlichte Fassung eintragen |
| 10.5.3 | Die Anwendung kann die schriftliche Zustimmung Dritter weder erkennen noch nachweisen; sie verlässt sich auf die Erklärung des Anwenders. Ob das der Zertifizierung genügt, ist offen. | Bewertung durch den Eigentümer |
| 10.5.4 | Datenbank, Gespräche, Sicherungen und Exporte liegen unverschlüsselt vor. | Verschlüsselung wäre eine größere Änderung |
| 10.5.5 | Sensible Angaben werden nicht erkannt oder gesperrt. | – |
| 11.16 | Die Store-Beschreibung nennt generative KI nur in den Versionshinweisen; die Angabe im Partner Center ist offen. Meldungen müssen bearbeitet werden. | Vor Einreichung Beschreibung und Partner Center ergänzen |
