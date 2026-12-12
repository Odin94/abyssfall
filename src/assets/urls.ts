const assetUrls = import.meta.glob<string>(
  [
    "../../assets/*.{jpeg,mp3,png,webp}",
    "../../assets/new_assets/*.png",
    "../../assets/animals/*.webp",
  ],
  {
    eager: true,
    import: "default",
    query: "?url",
  },
);

// Paths are relative to assets/.
export function assetUrl(path: string): string | undefined {
  return assetUrls[`../../assets/${path}`];
}

export function loadImage(path: string) {
  const im = new Image();
  im.crossOrigin = "anonymous";
  const url = assetUrl(path);
  if (!url) throw new Error(`Missing image asset: ${path}`);
  im.src = url;
  return im;
}
