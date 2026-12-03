# ADR-0008: Echte Feldwerte und bedingte Prozessregeln
Status: angenommen für PoC v0.6
## Kontext
Ein Team ist eine Kennung, ein Termin ein Datum, eine Freigabe eine Entscheidung. Ein reiner Status pro Excel-Zelle verliert fachliche Werte. Voraussetzungen können von Fristen abhängen.
## Entscheidung
Optionale Typangabe je Schritt; tatsächlicher Zellwert bleibt im bestehenden Zeilenmodell, Status wird bei Werttypen abgeleitet. Statusschritte behalten manuelle Statusauswahl. Typen: Status, Text, Zahl, Datum, Ja/Nein, Freigabe. Regeln: vorhandener Wert, Gleichheit, erledigter Schritt, positive Zahl, Datumsreihenfolge; optional aktiv ab N Kalendertagen vor einem Feld-Datum. Aktive Voraussetzungen müssen beim Start/Eintragen erfüllt sein; bestehende Verstöße werden angezeigt, neue verhindert. Mobile Karten mit Checkbox-Vorgängern. Excel exportiert Werte, JSON enthält Regeln/Typen.
## Konsequenzen
Keine getrennte Status- und Wertspalte für denselben Wertschritt; bei Bedarf zwei Schritte definieren. Keine Hintergrundprüfung, Feiertags-/Arbeitstagsrechnung, 1904-Datumssystem oder freie Formelauswertung. Fehlendes Bedingungsdatum bedeutet Regel noch nicht aktiv. Alte Statuswerte können nicht rückwirkend in verlorene Originalwerte zurückverwandelt werden. Einfache Migration ohne Änderung der Projektversion.
