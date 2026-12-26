// Finds the program behind a CLI name, so critics start on Windows however they were installed.
import fs from 'node:fs';
import path from 'node:path';

/**
 * What to start for a CLI name or path: [program, leading args]. On Windows an npm-installed CLI is a .cmd shim, and
 * Node can't start one without a shell (ENOENT by name, EINVAL by path), while a shell would mangle the arguments.
 * So this runs what the shim points to. A path to a .js file works too, on every system.
 */
export function resolveCli(bin, dirs = (process.env.PATH || '').split(path.delimiter)) {
  if (/\.[cm]?js$/i.test(bin)) return [process.execPath, [bin]];
  if (process.platform !== 'win32') return [bin, []];
  let shim = /\.(?:cmd|bat)$/i.test(bin) ? bin : null;
  if (!shim && !/[\\/]/.test(bin)) {
    for (const d of dirs.filter(Boolean)) {
      if (fs.existsSync(path.join(d, `${bin}.exe`))) break; // a real program: Node finds it by itself
      if (fs.existsSync(path.join(d, `${bin}.cmd`))) { shim = path.join(d, `${bin}.cmd`); break; }
    }
  }
  if (!shim) return [bin, []];
  let text = '';
  try { text = fs.readFileSync(shim, 'utf8'); } catch {}
  const target = [...text.matchAll(/"%(?:~dp0|dp0%)\\?([^"]+\.(?:[cm]?js|exe))"/gi)].map((m) => m[1]).filter((t) => !/^node\.exe$/i.test(t)).at(-1);
  if (!target) return [bin, []];
  const file = path.join(path.dirname(shim), target);
  return /\.exe$/i.test(file) ? [file, []] : [process.execPath, [file]];
}
