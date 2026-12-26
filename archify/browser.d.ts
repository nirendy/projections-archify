declare module '*/graphs.js' {
  export function compileTree(
    input: object,
    options: { discoverFixes: false },
  ): { renderSvg(): string }
  export function compileArchitecture(
    input: object,
    options: { discoverFixes: false; placementStrategy?: 'ordered-banks' },
  ): { renderSvg(): string; validateArchitecture(): void } | null
  export function compileClass(
    input: object,
    options: { discoverFixes: false },
  ): { renderSvg(): string; validateClassDiagram(): void }
}
declare module '*/sequence.js' {
  export function renderSequence(
    input: object,
    options: { discoverFixes: false },
  ): string
}
