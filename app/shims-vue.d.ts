// Fallback typing for `.vue` imports in plain `.ts` files (the vitest suites).
// vue-tsc / the Vue language plugin resolve SFCs to their real component types
// and ignore this; it only applies when TypeScript runs without that plugin —
// e.g. TypeScript 7, which no longer loads language-service plugins — where every
// `import X from './X.vue'` would otherwise fail with TS2307.
declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<object, object, any>
  export default component
}
