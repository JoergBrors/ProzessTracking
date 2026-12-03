# ADR-0003: XLSX ohne externe Laufzeitabhängigkeit
Status: angenommen für PoC · 03.12.2026
## Kontext
Excel-Kompatibilität ohne CDN oder Deployment, keine Übertragung importierter Daten.
## Entscheidung
Minimaler XLSX-Codec für ZIP + OOXML im Browser; erstes Arbeitsblatt, eindeutige Header, Shared Strings und Inline Strings, Rohwerte; Export als echte XLSX mit Inline-Textzellen. JSON als verlustfreies Projektbackup (Regeln/Mapping).
## Alternativen
SheetJS (gebündelt oder CDN), CSV, serverseitige Bibliothek.
## Konsequenzen
Keine Netzwerk-Abhängigkeit, Formeln werden nicht ausgeführt. Kein vollständiger Excel-Roundtrip von Layout, Zelltypen, Formeln, anderen Blättern oder Makros. IDs mit führenden Nullen müssen in Excel als Text gepflegt werden; formatierte Datumswerte werden als Seriennummer importiert. Für produktive Verwendung geprüfte Bibliothek und breitere Tests einsetzen.
