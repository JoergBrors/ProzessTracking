// Reports the Windows signing status honestly; never fails the build for a missing certificate.
const configured = !!(process.env.WIN_CSC_LINK || process.env.CSC_LINK);
console.log(configured
  ? 'Windows signing certificate configured.'
  : '::warning::No Windows signing certificate configured: installers are UNSIGNED and SmartScreen will warn.');
