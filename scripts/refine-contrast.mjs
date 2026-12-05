import { readFile, writeFile } from "node:fs/promises";
const linear = (v) => {
  const n = v / 255;
  return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
};
for (const path of ["src/styles.css", "src/styles-studio.css"]) {
  const css = await readFile(path, "utf8");
  const updated = css.replace(
    /(?<![-\w])color:#([\da-f]{6})(?=[;}])/gi,
    (match, hex) => {
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
      const luminance =
        0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
      return luminance > 0.125 && luminance < 0.8 ? "color:#606b50" : match;
    },
  );
  await writeFile(path, updated);
}
