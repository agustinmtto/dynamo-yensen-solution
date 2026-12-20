import fs from "node:fs";
import sharp from "sharp";
const data = JSON.parse(fs.readFileSync("app/catalog.json", "utf8"));
const out = "public/catalogo";
fs.mkdirSync(out, { recursive: true });
const proof = [];
for (const [i, { src, x, y, cover }] of data.entries()) {
  const source =
    "Catalogo Yensen/Captura de pantalla 2026-12-19 01" + src + ".png";
  const photos = [
    [22, 47, 539, 325],
    [22, 377, 539, 274],
    [22, 797, 539, 213],
  ];
  if (cover === 1) [photos[0], photos[1]] = [photos[1], photos[0]];
  const crops =
    src === "4635"
      ? [
          [22, 505, 539, 470],
          [46, 530, 367, 225],
          [146, 704, 397, 238],
        ]
      : src === "4700"
        ? [
            [22, 435, 539, 504],
            [22, 570, 360, 220],
            [195, 450, 363, 220],
          ]
        : photos;
  for (const [k, [l, t, width, height]] of crops.entries()) {
    const file = out + "/" + src + "-" + (k + 1) + ".webp";
    await sharp(source)
      .extract({ left: x + l, top: y + t, width, height })
      .webp({ quality: 92, effort: 5, smartSubsample: true })
      .toFile(file);
    proof.push({
      input: await sharp(file)
        .resize(205, 132, { fit: "contain", background: "#191919" })
        .png()
        .toBuffer(),
      left: (i % 2) * 635 + k * 210,
      top: Math.floor(i / 2) * 138,
    });
  }
}
await sharp({
  create: { width: 1265, height: 1656, channels: 3, background: "#000" },
})
  .composite(proof)
  .png()
  .toFile("studio/catalog-proof.png");
