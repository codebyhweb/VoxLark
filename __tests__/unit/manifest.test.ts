/**
 * Guards the model manifest. A wrong URL or checksum here would either break
 * installation or (worse) install unverified bytes, so these invariants are
 * asserted in CI.
 */
import { ALL_MANIFEST_ENTRIES, ENGINE_FILES, VAD_MANIFEST, USER_DOWNLOADABLE_MODELS } from '../../app/constants/models';
import { isSafeSegment, isTrustedUrl } from '../../app/services/StorageManager';

describe('model manifest', () => {
  it('contains at least one downloadable speech model', () => {
    expect(USER_DOWNLOADABLE_MODELS.length).toBeGreaterThan(0);
  });

  it.each(ALL_MANIFEST_ENTRIES.map((entry) => [entry.id, entry] as const))('%s is well formed', (_id, entry) => {
    expect(isSafeSegment(entry.id)).toBe(true);
    expect(entry.name.length).toBeGreaterThan(0);
    expect(isTrustedUrl(entry.downloadUrl)).toBe(true);
    expect(entry.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(entry.downloadSize).toBeGreaterThan(0);
    expect(entry.installedSize).toBeGreaterThan(0);
    expect(entry.files.length).toBeGreaterThan(0);
    for (const file of entry.files) {
      expect(isSafeSegment(file.name)).toBe(true);
      expect(file.size).toBeGreaterThan(0);
    }
  });

  it('declares file sizes that add up to the installed size', () => {
    for (const entry of ALL_MANIFEST_ENTRIES) {
      const sum = entry.files.reduce((total, file) => total + file.size, 0);
      expect(sum).toBe(entry.installedSize);
    }
  });

  it('never reuses a checksum across different artifacts', () => {
    const seen = new Set<string>();
    for (const entry of ALL_MANIFEST_ENTRIES) {
      expect(seen.has(entry.sha256)).toBe(false);
      seen.add(entry.sha256);
    }
  });

  it('documents where each checksum came from', () => {
    for (const entry of ALL_MANIFEST_ENTRIES) {
      expect(entry.checksumSource.length).toBeGreaterThan(20);
    }
  });

  it('engine filenames match the speech model files', () => {
    const speech = USER_DOWNLOADABLE_MODELS[0]!;
    const names = speech.files.map((f) => f.name);
    expect(names).toContain(ENGINE_FILES.encoder);
    expect(names).toContain(ENGINE_FILES.decoder);
    expect(names).toContain(ENGINE_FILES.tokens);
  });

  it('lists the VAD file used by the engine', () => {
    expect(VAD_MANIFEST.files.map((f) => f.name)).toContain(ENGINE_FILES.vad);
  });
});
