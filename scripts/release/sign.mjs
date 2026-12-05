// Signs with the certificate's SHA-1 fingerprint: electron-builder passes the name, which fails for non-ASCII names.
import { signAsync } from '@electron/osx-sign';

const [app, identity] = process.argv.slice(2);
if (!app || !/^[0-9A-F]{40}$/.test(identity ?? '')) throw Error('usage: sign.mjs <app> <SHA-1 fingerprint>');
await signAsync({
  app,
  identity,
  identityValidation: false,
  optionsForFile: () => ({ hardenedRuntime: true, entitlements: 'build-resources/entitlements.mac.plist' }),
});
console.log('signed ' + app);
