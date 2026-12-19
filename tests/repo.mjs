import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

export const root = pathToFileURL(`${process.cwd()}/`);
const require = createRequire(new URL('package.json', root));
export const load = (file) => import(new URL(file, root));
export const loadPackage = (name) => import(pathToFileURL(require.resolve(name)));
