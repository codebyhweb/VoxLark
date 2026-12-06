/**
 * Very small UUID v4 generator. `crypto.randomUUID` is not reliably available
 * on all React Native runtimes, and we only need uniqueness — not crypto
 * strength — for local row identifiers.
 */
export function uuidv4(): string {
  const template = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx';
  let out = '';
  for (const ch of template) {
    if (ch === 'x') {
      out += Math.floor(Math.random() * 16).toString(16);
    } else if (ch === 'y') {
      out += ((Math.floor(Math.random() * 4) + 8) | 0).toString(16);
    } else {
      out += ch;
    }
  }
  return out;
}
