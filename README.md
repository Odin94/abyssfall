# Abyssfall

Abyssal Descent is a browser roguelite set in the Mariana Trench.

## Develop locally

Use Node.js 24 and pnpm 11.

```sh
pnpm install
pnpm dev
```

Open the local URL printed by Vite. Run `pnpm test` for the gameplay and rendering regression tests,
`pnpm lint` to lint, `pnpm typecheck` to check types, and `pnpm fmt` to format.

The TypeScript source lives in `src/game` for simulation and content, `src/render` for Canvas drawing,
`src/assets` for sprites and audio, and `src/platform` for browser input and canvas setup.

## Build and host

```sh
pnpm build
pnpm preview
```

The build writes a static site to `dist/`. Upload that directory to a static host or connect the
repository to Netlify, which reads the build command and publish directory from `netlify.toml`.
