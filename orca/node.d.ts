// Tyle typów Node, ile biorą worker (`orca/worker.ts`) i jego testy: repo nie ma `node_modules`,
// a worker Orca biegnie w Node i rozwiązuje `node:*` jak Node.
declare module 'node:fs' {
  export type FSWatcher = { close(): void; on(event: 'error', listener: (error: unknown) => void): FSWatcher }
  export function watch(path: string, listener: (event: string, name: string | null) => void): FSWatcher
}

declare module 'node:fs/promises' {
  export function mkdir(path: string, options: { recursive: true }): Promise<string | undefined>
  export function readdir(path: string): Promise<string[]>
  export function readFile(path: string, encoding: 'utf8'): Promise<string>
  export function unlink(path: string): Promise<void>
  export function writeFile(path: string, text: string): Promise<void>
  export function mkdtemp(prefix: string): Promise<string>
  export function rm(path: string, options: { recursive: true; force: true }): Promise<void>
  export function utimes(path: string, atime: number, mtime: number): Promise<void>
}

declare module 'node:os' {
  export function homedir(): string
  export function tmpdir(): string
}

declare module 'node:path' {
  export function join(...parts: string[]): string
}

declare const process: { env: Record<string, string | undefined> }

declare module 'node:assert/strict' {
  const assert: {
    equal(actual: unknown, expected: unknown, message?: string): void
    deepEqual(actual: unknown, expected: unknown, message?: string): void
    match(actual: string, expected: RegExp, message?: string): void
  }
  export default assert
}
