// The application can run on Node 20, but these tests import TypeScript directly.
if (!process.features.typescript) {
  console.error(
    `Node ${process.version} cannot run these tests with the current settings. ` +
      'Use Node 22.18+ (22.x) or 24+ with built-in TypeScript support enabled.',
  )
  process.exitCode = 1
}
