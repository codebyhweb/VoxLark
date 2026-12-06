import { clampFraction, computeSpeed, estimateRemainingSeconds, formatBytes, formatDuration } from '../../app/utils/fileSize';

describe('clampFraction', () => {
  it('computes a normal fraction', () => {
    expect(clampFraction(50, 200)).toBeCloseTo(0.25);
  });
  it('clamps above 1', () => {
    expect(clampFraction(300, 200)).toBe(1);
  });
  it('handles zero and invalid totals', () => {
    expect(clampFraction(10, 0)).toBe(0);
    expect(clampFraction(Number.NaN, 100)).toBe(0);
  });
  it('clamps negatives', () => {
    expect(clampFraction(-5, 100)).toBe(0);
  });
});

describe('computeSpeed', () => {
  it('computes bytes per second', () => {
    expect(computeSpeed(0, 1000, 2048, 2000)).toBe(2048);
  });
  it('returns 0 for invalid deltas', () => {
    expect(computeSpeed(100, 2000, 50, 1000)).toBe(0);
    expect(computeSpeed(0, 5000, 100, 5000)).toBe(0);
  });
});

describe('estimateRemainingSeconds', () => {
  it('estimates remaining time', () => {
    expect(estimateRemainingSeconds(50, 200, 10)).toBe(15);
  });
  it('returns null without a speed', () => {
    expect(estimateRemainingSeconds(50, 200, 0)).toBeNull();
  });
});

describe('formatBytes', () => {
  it('formats bytes without decimals', () => {
    expect(formatBytes(512)).toBe('512 B');
  });
  it('formats megabytes', () => {
    expect(formatBytes(116204861)).toBe('110.8 MB');
  });
  it('formats kilobytes', () => {
    expect(formatBytes(643854)).toBe('628.8 KB');
  });
  it('handles invalid input', () => {
    expect(formatBytes(-1)).toBe('—');
  });
});

describe('formatDuration', () => {
  it('formats under a minute', () => {
    expect(formatDuration(42)).toBe('0:42');
  });
  it('formats minutes and seconds', () => {
    expect(formatDuration(125)).toBe('2:05');
  });
  it('formats hours', () => {
    expect(formatDuration(3725)).toBe('1:02:05');
  });
});
