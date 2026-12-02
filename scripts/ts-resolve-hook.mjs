// Lets plain Node (`node --experimental-strip-types --test api/tests/*.ts`)
// run the api sources as they are deployed.
//
// api/*.ts import each other with `.js` specifiers ('./_lib/backend.js'):
// Vercel compiles every file to .js and leaves specifiers as written, so a
// `.ts` specifier is a missing file in production (ERR_MODULE_NOT_FOUND).
// TypeScript (Bundler resolution), Vite and Vercel map `.js` to the `.ts`
// source; Node's type stripping does not. This hook does the same for a
// relative `.js` specifier whose file is missing but whose `.ts` twin exists.
//
//   node --experimental-strip-types --import ./scripts/ts-resolve-hook.mjs --test …
// Needs Node 22.15+ (module.registerHooks). Never loaded by the app or Vercel.
import { existsSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (/^\.{1,2}\//.test(specifier) && specifier.endsWith('.js') && context.parentURL?.startsWith('file:')) {
      const js = new URL(specifier, context.parentURL)
      const ts = new URL(specifier.replace(/\.js$/, '.ts'), context.parentURL)
      if (!existsSync(fileURLToPath(js)) && existsSync(fileURLToPath(ts))) return nextResolve(ts.href, context)
    }
    return nextResolve(specifier, context)
  },
})
