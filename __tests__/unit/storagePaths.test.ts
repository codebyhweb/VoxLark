/**
 * Validates path-safety helpers used before any filesystem operation on
 * user/model data. These are the guard rails against path traversal from a
 * remote manifest or archive.
 */
import {
  isSafeSegment,
  isTrustedUrl,
  safeJoin,
  sanitizeArchivePath,
} from '../../app/services/StorageManager';

describe('isSafeSegment', () => {
  it.each(['whisper_tiny_multilingual', 'silero_vad', 'a.b-c_1'])('accepts %s', (value) => {
    expect(isSafeSegment(value)).toBe(true);
  });

  it.each([
    '..',
    '../etc',
    'a/b',
    'a\\b',
    '',
    '.',
    'a b',
    'x'.repeat(97),
    'a;rm -rf /',
    'con:$',
  ])('rejects %s', (value) => {
    expect(isSafeSegment(value)).toBe(false);
  });
});

describe('safeJoin', () => {
  const root = 'file:///data/user/0/com.linguamind.app/files/models/whisper/';

  it('joins a plain filename inside the root', () => {
    expect(safeJoin(root, 'tiny-tokens.txt')).toBe(`${root}tiny-tokens.txt`);
  });

  it('normalises a root without a trailing slash', () => {
    expect(safeJoin('file:///models/x', 'a.onnx')).toBe('file:///models/x/a.onnx');
  });

  it.each(['../secret', 'a/../../b', '/etc/passwd', 'a\\b', '.hidden', 'a b', ''])(
    'rejects traversal candidate %s',
    (name) => {
      expect(safeJoin(root, name)).toBeNull();
    },
  );

  it('always keeps the result inside the root', () => {
    const joined = safeJoin(root, 'encoder.onnx');
    expect(joined).not.toBeNull();
    expect(joined!.startsWith(root)).toBe(true);
  });
});

describe('sanitizeArchivePath', () => {
  it('splits a normal nested path', () => {
    expect(sanitizeArchivePath('sherpa-onnx-whisper-tiny/tiny-encoder.int8.onnx')).toEqual([
      'sherpa-onnx-whisper-tiny',
      'tiny-encoder.int8.onnx',
    ]);
  });

  it('handles windows separators', () => {
    expect(sanitizeArchivePath('dir\\file.onnx')).toEqual(['dir', 'file.onnx']);
  });

  it.each(['../../etc/passwd', 'dir/../../x', '/abs/path', 'a/','a b/c'])(
    'rejects unsafe %s',
    (value) => {
      expect(sanitizeArchivePath(value)).toBeNull();
    },
  );
});

describe('isTrustedUrl', () => {
  it('accepts https', () => {
    expect(isTrustedUrl('https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/x.tar.bz2')).toBe(true);
  });

  it.each(['http://example.com/x', 'ftp://example.com/x', 'file:///etc/passwd', 'javascript:alert(1)', 'not a url'])(
    'rejects %s',
    (url) => {
      expect(isTrustedUrl(url)).toBe(false);
    },
  );
});
