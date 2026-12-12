import { readFileSync, writeFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

// Development only: the animal viewer (/viewer.html) saves finished swim cycles here.
// Each sheet is written to assets/animals/<id>.webp, and its layout and loop length
// to src/game/animal-sheets.ts, which the game reads.
function saveAnimalSheets(): Plugin {
  const table = "src/game/animal-sheets.ts";
  return {
    name: "save-animal-sheets",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__animal-sheets", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          try {
            const { sheets } = JSON.parse(Buffer.concat(chunks).toString()) as {
              sheets: {
                id: string;
                cols: number;
                rows: number;
                frames: number;
                beat: number;
                webp: string;
              }[];
            };
            const known = readFileSync(table, "utf8");
            const entries = new Map<string, string>();
            for (const m of known.matchAll(/^ {2}(\w+): (\{.*\}),\r?$/gm)) entries.set(m[1], m[2]);
            for (const s of sheets) {
              if (!/^[a-z]+$/.test(s.id)) throw new Error(`Bad animal id: ${s.id}`);
              writeFileSync(`assets/animals/${s.id}.webp`, Buffer.from(s.webp, "base64"));
              const beat = Math.round(s.beat * 1000) / 1000;
              entries.set(
                s.id,
                `{ cols: ${s.cols}, rows: ${s.rows}, frames: ${s.frames}, beat: ${beat} }`,
              );
            }
            const order = [
              "orca",
              "leatherback",
              "sperm",
              "gulper",
              "tripod",
              "dumbo",
              "comb",
              "snailfish",
              "amphipod",
              "eel",
            ];
            const ids = [...entries.keys()].sort((a, b) => order.indexOf(a) - order.indexOf(b));
            const body = ids.map((id) => `  ${id}: ${entries.get(id)},`).join("\r\n");
            writeFileSync(
              table,
              [
                "// Written by the animal viewer (/viewer.html, X saves an animal): the layout of",
                "// each animal's sheet in assets/animals/ and how long one swim cycle lasts, in s.",
                "export const ANIMAL_SHEETS = {",
                body,
                "};",
                "",
              ].join("\r\n"),
            );
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ saved: sheets.map((s) => s.id) }));
          } catch (error) {
            res.statusCode = 400;
            res.end(String(error));
          }
        });
      });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [saveAnimalSheets()],
});
