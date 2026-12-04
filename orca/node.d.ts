// Tyle typów Node, ile bierze worker (`orca/worker.ts`): repo nie ma `node_modules`,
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
}

declare module 'node:os' {
  export function homedir(): string
}

declare module 'node:path' {
  export function join(...parts: string[]): string
}
