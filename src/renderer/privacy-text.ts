// Notice and privacy policy. docs/privacy-policy.md is the same text for the Store listing; a test compares them.
export const NOTICE = {
  de: { title: 'Datenschutz und KI-Nutzung', text: [
    'Bei Verwendung des KI-Assistenten können Ihre Eingaben, ausgewählte Projektdaten, Dokumente und Bilder an den konfigurierten externen KI-Dienstleister oder verwendete externe Dienste übertragen werden.',
    'Die Verarbeitung erfolgt gemäß den Datenschutzbestimmungen des jeweiligen Anbieters.',
    'Übermitteln Sie personenbezogene oder vertrauliche Daten nur, wenn Sie hierzu berechtigt sind.',
    'Die Nutzung der KI ist freiwillig. ProzessTracking kann weiterhin ohne KI verwendet werden.',
  ] },
  en: { title: 'Privacy and AI Usage', text: [
    'When using the AI assistant, your prompts, selected project data, documents, and images may be transmitted to the configured external AI provider or other external services used.',
    'Data is processed according to the respective provider\'s privacy policies.',
    'Only transmit personal or confidential information if you are authorized to do so.',
    'The use of AI is optional. ProzessTracking remains usable without AI assistance.',
  ] },
};
export const DECLARATION = 'Ich übertrage personenbezogene Daten anderer Personen nur, wenn mir deren ausdrückliche schriftliche Zustimmung vorliegt, und keine besonders sensiblen Daten wie Gesundheits- oder Finanzdaten einer Person. / '
  + 'I transmit other people\'s personal information only with their express written consent, and no highly sensitive data such as a person\'s health or financial data.';

export const POLICY: Record<'de' | 'en', { title: string; sections: [string, string][] }> = {
  de: { title: 'Datenschutzerklärung ProzessTracking', sections: [
    ['Verantwortlich', 'Joerg Brors, Kontakt: support@brors.net. Stand: 8. Dezember 2026.'],
    ['Lokale Daten', 'Projekte, eingegebene Werte, Änderungsverlauf, Gespräche und Anforderungsdialoge des Assistenten werden auf Ihrem Computer gespeichert. Datenbank, Sicherungen und Exporte sind nicht verschlüsselt; schützen Sie sie durch Ihr Benutzerkonto und eine Datenträgerverschlüsselung. Der Herausgeber erhält diese Daten nicht, außer Sie senden sie ihm selbst. Die Anwendung sendet keine Telemetrie.'],
    ['Eigene Ordner', 'Sicherungen, Kopien und Excel-Dateien werden in Ordner geschrieben, die Sie wählen. Ein synchronisierter Ordner wie OneDrive wird von dessen Anbieter übertragen. Eine exportierte .ptdb enthält auch die Änderungshistorie mit früheren Werten und die Fragen und Antworten des Anforderungsdialogs.'],
    ['KI-Assistent', 'Freiwillig und erst nach Ihrer Einwilligung. Übertragen werden Ihre Frage, der Gesprächsverlauf, die dafür gelesenen Projektdaten und gewählte Anhänge an den von Ihnen eingerichteten Anbieter (Microsoft Foundry, OpenAI, Google Gemini oder Google Vertex AI), bei der Internetsuche die Frage, bei externen MCP-Servern die Frage oder daraus gebildete Angaben und, wenn Sie den Server mit „@“ nennen, nach Bestätigung auch Inhalte aus Projekten. Empfänger verarbeiten die Daten nach ihren eigenen Bestimmungen, möglicherweise außerhalb der EU.'],
    ['Zugangsdaten', 'Schlüssel und Token werden vom Betriebssystem verschlüsselt gespeichert, nur über https an den zugehörigen Dienst gesendet, nicht protokolliert und nicht in Sicherungen oder Exporte übernommen.'],
    ['Personen Dritter', 'Enthalten Ihre Projekte Angaben zu anderen Personen, dürfen Sie diese nur mit deren ausdrücklicher schriftlicher Zustimmung an externe Dienste übertragen. Widerruft eine Person, entfernen Sie ihre Angaben vor weiteren Anfragen und löschen Sie die betreffenden Gespräche. Die Anwendung erkennt solche Angaben nicht selbst.'],
    ['Ihre Möglichkeiten', 'Die Einwilligung widerrufen Sie unter „Assistent“, „Anbieter einrichten“; danach wird nichts mehr übertragen. Bereits Übertragenes richtet sich nach den Bestimmungen des Empfängers. Ihre Daten sehen Sie in der Anwendung und in den Dateien. Gespräche und Projekte können Sie löschen; ältere Sicherungen behalten sie, bis sie rotiert oder gelöscht werden. Fragen und Ansprüche richten Sie an die genannte Adresse oder an eine Datenschutzaufsichtsbehörde.'],
    ['Meldung von KI-Antworten', '„Antwort melden“ bereitet eine E-Mail an support@brors.net mit Version, Anbieter, Modell und dem Anfang der Antwort vor. Sie wird erst gesendet, wenn Sie sie in Ihrem E-Mail-Programm absenden. Der Herausgeber verwendet sie zur Bearbeitung der Meldung.'],
    ['Kinder', 'Die Anwendung richtet sich nicht an Kinder.'],
  ] },
  en: { title: 'ProzessTracking Privacy Policy', sections: [
    ['Controller', 'Joerg Brors, contact: support@brors.net. Last updated: 8 December 2026.'],
    ['Local data', 'Projects, entered values, change history, and the assistant\'s conversations and requirement dialogs are stored on your computer. Database, backups, and exports are not encrypted; protect them with your user account and disk encryption. The publisher does not receive this data unless you send it yourself. The application sends no telemetry.'],
    ['Your folders', 'Backups, copies, and Excel files are written to folders you choose. A synchronized folder such as OneDrive is transmitted by its provider. An exported .ptdb file also contains the change history with former values and the questions and answers of the requirements dialog.'],
    ['AI assistant', 'Optional and only after your consent. Your question, the conversation history, the project data read for it, and chosen attachments are transmitted to the provider you set up (Microsoft Foundry, OpenAI, Google Gemini, or Google Vertex AI); for web search the question; for external MCP servers the question or information derived from it and, if you name a server with "@", project content after your confirmation. Recipients process data under their own terms, possibly outside the EU.'],
    ['Credentials', 'Keys and tokens are stored encrypted by the operating system, sent only over https to the service they belong to, not logged, and not included in backups or exports.'],
    ['Other people', 'If your projects contain information about other people, you may transmit it to external services only with their express written consent. If a person withdraws, remove their information before further requests and delete the affected conversations. The application does not detect such information itself.'],
    ['Your choices', 'You revoke consent under "Assistent", "Anbieter einrichten"; nothing is transmitted afterwards. Data already transmitted is subject to the recipient\'s terms. You can see your data in the application and its files. You can delete conversations and projects; older backups keep them until rotated or deleted. Send questions and requests to the address above or to a data protection authority.'],
    ['Reporting AI answers', '"Antwort melden" (report answer) prepares an email to support@brors.net with version, provider, model, and the beginning of the answer. It is sent only when you send it from your email program. The publisher uses it to handle the report.'],
    ['Children', 'The application is not directed at children.'],
  ] },
};
export const policyMarkdown = () => (['de', 'en'] as const).map((l) => `# ${POLICY[l].title}\n\n` + POLICY[l].sections.map(([h, t]) => `## ${h}\n${t}\n`).join('\n')).join('\n');
