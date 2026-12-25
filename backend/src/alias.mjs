/**
 * Lets Node run the shop's own rule files (../src/lib, ../src/data) as they are: "@/x" means
 * "<repo>/src/x", and imports there leave out ".ts". Loaded with `node --import ./src/alias.mjs`.
 */
import { registerHooks } from 'node:module';

const shop = new URL('../../src/', import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('@/'))
      return next(new URL(`${specifier.slice(2)}.ts`, shop).href, context);
    // Packages find their own files.
    if (context.parentURL?.includes('/node_modules/')) return next(specifier, context);
    if (/^\.\.?\//.test(specifier) && !/\.\w+$/.test(specifier))
      return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});
