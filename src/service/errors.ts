/** Turns file system errors into a message that says what the user can do. */
export function explain(e: unknown): string {
  const { code, message, path, dest } = e as NodeJS.ErrnoException & { dest?: string };
  const file = dest ?? path;
  const where = file ? ' Betroffen: ' + file : '';
  if (code === 'EPERM' || code === 'EACCES' || code === 'EBUSY') {
    return 'Zugriff verweigert. Die Datei ist vermutlich geöffnet (z. B. in Excel) oder wird gerade synchronisiert, oder die Schreibberechtigung fehlt.' + where;
  }
  if (code === 'ENOSPC' || /disk is full/i.test(message)) return 'Der Datenträger ist voll.' + where;
  if (/unable to open database|readonly database|disk I\/O error/i.test(message)) {
    return 'Die Datenbank kann nicht geöffnet oder beschrieben werden. Bitte Schreibberechtigung, freien Speicher und Virenschutz prüfen. (' + message + ')';
  }
  return message;
}
