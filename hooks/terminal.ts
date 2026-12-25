// Który terminal umie narysować drobnego Kruxa. Oktanty (U+1CD00–1CDE5, Unicode 16) ma mało który
// font, więc liczy się tylko terminal, który rysuje je sam. Ghostty robi to od 1.2. Orca udaje
// zwykły terminal i oktantów nie ma, a tmux podaje własną nazwę: oba zostają przy dawnym rysunku.

export type TerminalEnv = { program?: string | null; version?: string | null; orca?: string | null }

export function drawsOctants({ program, version, orca }: TerminalEnv): boolean {
  if (orca || program !== 'ghostty') return false
  const [major = 0, minor = 0] = (version ?? '').split('.').map(part => Number.parseInt(part, 10) || 0)
  return major > 1 || (major === 1 && minor >= 2)
}
