declare module '*/graphs.js' {
  export function compileTree(
    input: object,
    options: { discoverFixes: false },
  ): { renderSvg(): string }
  export function compileArchitecture(
    input: object,
    options: { discoverFixes: false },
  ): { renderSvg(): string; validateArchitecture(): void }
}
declare module '*/sequence.js' {
  export function renderSequence(
    input: object,
    options: { discoverFixes: false },
  ): string
}
