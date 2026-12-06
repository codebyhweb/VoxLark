export interface LinguaMindFilesModule {
  /** Lowercase hex SHA-256 of the file at `path`. */
  sha256(path: string): Promise<string>;
  /** Extracts a .tar.bz2 into `destination`, skipping unsafe entries. */
  extractTarBz2(archivePath: string, destination: string): Promise<string[]>;
  fileSize(path: string): Promise<number>;
  deleteRecursively(path: string): Promise<boolean>;
}
