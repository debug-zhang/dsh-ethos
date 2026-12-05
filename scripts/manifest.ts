/** Shape of the fields the repository checks read from package.json. */
export interface Manifest {
  name?: string
  version?: string
  type?: string
  private?: boolean
  exports?: Record<string, string>
  files?: string[]
  scripts?: Record<string, string>
  engines?: Record<string, string>
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  bin?: unknown
  dsh?: { bundle?: { patch?: unknown } }
}
