// Regenerates mobile/assets icons from the site's logo (lib/logo.ts).
// Run from the repo root: npx tsx mobile/scripts/make-icons.mts
import sharp from "sharp";
import { LOGO_ON_DARK, pickSheetSvg } from "../../lib/logo";

const CHARCOAL = "#1d1c1a";
const out = (f: string) => `mobile/assets/${f}`;

// The mark, `inner` px wide, centered on a `size` canvas.
function markSvg(size: number, inner: number, palette = LOGO_ON_DARK, bg: string | null = CHARCOAL) {
  const mark = pickSheetSvg(palette).replace("<svg ", `<svg x="${(size - inner) / 2}" y="${(size - inner) / 2}" width="${inner}" height="${inner}" `);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${bg ? `<rect width="100%" height="100%" fill="${bg}"/>` : ""}${mark}</svg>`
  );
}

// iOS / store icon: opaque, the system rounds the corners.
await sharp(markSvg(1024, 720)).flatten({ background: CHARCOAL }).png().toFile(out("icon.png"));
// Splash: the mark on transparent (background color comes from app.json).
await sharp(markSvg(1024, 1024, LOGO_ON_DARK, null)).png().toFile(out("splash-icon.png"));
// Android adaptive icon: the foreground must sit inside the middle 66%.
await sharp(markSvg(512, 300, LOGO_ON_DARK, null)).png().toFile(out("android-icon-foreground.png"));
await sharp({ create: { width: 512, height: 512, channels: 4, background: CHARCOAL } }).png().toFile(out("android-icon-background.png"));
const mono = { card: "#ffffff", amber: "#ffffff", ink: "#000000", line: "#ffffff", empty: "#ffffff" };
await sharp(markSvg(432, 260, mono, null)).png().toFile(out("android-icon-monochrome.png"));
// Android notification icon: white silhouette on transparent.
const silhouette = { card: "#ffffff", amber: "#ffffff", ink: "#ffffff", line: "#ffffff", empty: "#ffffff" };
await sharp(markSvg(96, 80, silhouette, null)).png().toFile(out("notification-icon.png"));
await sharp(markSvg(48, 40)).png().toFile(out("favicon.png"));
console.log("icons written");
