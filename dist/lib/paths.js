/**
 * Package-root discovery for assets that ship beside the compiled modules.
 *
 * `new URL('../skills/', import.meta.url)` is correct only while the calling
 * module sits exactly one directory below the package root; any layout change
 * makes it point at a wrong-but-existing directory, and a failed skill scan
 * only logs a warning. Walking up to the package manifest removes the depth
 * assumption: a missing manifest throws instead of resolving a wrong root.
 * A missing skills directory stays a warning, which `/ethos-doctor` reports.
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
/** Walk up from `start` until a directory containing package.json is found. */
export function findPackageRoot(start) {
    let current = start;
    for (;;) {
        if (existsSync(join(current, 'package.json')))
            return current;
        const parent = dirname(current);
        if (parent === current)
            throw new Error(`dsh-ethos: package root not found from ${start}`);
        current = parent;
    }
}
/** Root of the installed package (works from src/, dist/, and node_modules). */
export const PACKAGE_ROOT = findPackageRoot(dirname(fileURLToPath(import.meta.url)));
/** Directory that holds the packaged `ethos-*` skills. */
export const SKILLS_ROOT = join(PACKAGE_ROOT, 'skills');
