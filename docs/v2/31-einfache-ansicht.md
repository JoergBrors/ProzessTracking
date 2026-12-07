# Einfache Ansicht

Ein Schalter oben in der Navigation („Einfache Ansicht: aus/an“, `role=switch`, `src/renderer/simple.ts`) reduziert die Oberfläche auf das, was man braucht, um ein Projekt mit dem Import-Assistenten anzulegen und zu bearbeiten. Standard: **ein** (auch für bestehende Installationen, die den Schalter nie betätigt oder zuletzt ausgeschaltet hatten). Während der geführten Einführung sind alle Ansichten sichtbar. Die Navigation bleibt beim Scrollen stehen (ab 761 px Fensterbreite). Die Einstellung gilt für diesen Computer (lokaler Speicher des Fensters), sie verändert keine Projektdaten und keine Rechte; es ist eine Anzeige-Vereinfachung, keine Zugriffsbeschränkung.

**Sichtbar bleiben:** Projekte, Dashboard, Objekte, Delegationen, Sicherungen, Hilfe & Anleitung. Unter dem Titel stehen in jeder Ansicht Sicherungs- und Master-Excel-Stand des offenen Projekts, Fehler rot. Ausgeblendet: Beispiele & Vorlagen, Portfolio, Struktur, Termine, Agil, Berichte, Ressourcen, Prozessvorlage, Eingabelayout, Felddefinitionen, Einstellungen. Ist beim Einschalten eine ausgeblendete Ansicht offen, wechselt die App zu „Projekte“; Tastenkürzel und Menü zu ausgeblendeten Ansichten tun nichts.

**In „Projekte“:** nur „Import-Assistent …“ (hervorgehoben); ohne Excel-Import, Mastervorlage, Browser-Backup, Master-Excel-Zeile, „Externe Änderungen prüfen“, „Demo zurücksetzen“, „Duplizieren“.
**In „Objekte“:** mit „Ausgewählte delegieren …“ und „Delegation zurücklesen …“ und dem Cockpit „Delegationen“; ohne „Wert für Auswahl setzen“ und „Hilfetexte … bearbeiten“; Suche, Filter, Formular/Tabelle/Karten, Prozessverlauf und Bearbeiten bleiben.

Grenzen: Wer später Regeln, Struktur oder Layout ändern will, schaltet zurück (die Daten bleiben). Getestet im e2e-Test „Einfache Ansicht“.
