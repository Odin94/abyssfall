# Abyssfall

Abyssal Descent is a browser roguelite set in the Mariana Trench.

[Play Abyssal Descent in your browser](https://abyssal-descent.odin-matthias.de/)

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

## Special events

The dive has fixed special events at set depths: the darkness trial, the comb jelly swarm and the
final quiz, plus the self-contained events in `src/events`. To remove one of those, delete its line
in `src/events/index.ts` and its file.

Type `jelly` on the title screen for shortcuts straight into each event and to switch between the
two final quiz styles (Swim, the default, and Pool). Practice runs return to the title afterwards and award no XP.

## Audio credits

The death-sequence sounds (`assets/death_ink.mp3`, `assets/death_beast.mp3`, `assets/death_air.mp3`)
and the dive log drone (`assets/dive_log_drone.mp3`) were generated for this game with ElevenLabs
sound effects.

## Build and host

```sh
pnpm build
pnpm preview
```

The build writes a static site to `dist/`. Upload that directory to a static host or connect the
repository to Netlify, which reads the build command and publish directory from `netlify.toml`.
