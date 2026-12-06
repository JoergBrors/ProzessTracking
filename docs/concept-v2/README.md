# ProzessTracking V2 – Konzeptmaterial zu #5

**Keine Implementierung.** #1 ist gemergt; #3 und #4 sowie ausdrückliche V2-Freigabe sind weitere Startbedingungen. Die normative Anforderungsliste und Abnahme stehen im [Epic #5](https://github.com/JoergBrors/ProzessTracking/issues/5).

| Datei | Inhalt |
|---|---|
| architecture.md | Allgemeine Zielarchitektur und Entscheidungen |
| demo-master.xlsx | 19 Blätter, 11 fiktive Arbeitspakete, Konfiguration, Delegationsbeispiel |
| demo-arbeitspakete.csv | Semikolon-getrennte UTF-8-Daten für Excel |
| demo-data.json | Dieselben Daten als maschinenlesbare Fixture |
| ui-concept.html | Eigenständiger, responsiver, lokal öffnbarer UI-Entwurf |

UI: HTML herunterladen und im Browser öffnen; XLSX daneben ablegen, damit der relative Downloadlink funktioniert. Kein Netzwerk, keine Installation. Navigation, Suche, Theme, Team-Auswahl und begrenzter Regex-Test sind interaktiv; keine echten Schreibvorgänge. Gantt und Rückimport sind visualisierte Beispieldaten.

XLSX: neue kompakte Strukturfixture, nicht die identische zuvor im Chat erstellte Master-Vorlage. Formeldefinitionen sind bewusst Text und keine ausführbaren Formeln, keine Excel-Validierungen/Blattschutz/Merge-Engine. Zahlen sind numerische Zellen, Datumswerte ISO-Text. Native Excel-Prüfung steht aus. In RC4 nur Blatt Arbeitspakete, Kopfzeile 1, Daten ab Zeile 2, ID und Arbeitspaket zuordnen; Status als Prozessschritt, sonstige Felder nach Bedarf. Vollständiges V2-Schema noch zu spezifizieren. Beispielwerte sind rein fiktiv.