import { readFileSync, writeFileSync } from "node:fs";
const read = (path) => readFileSync("dist/" + path, "utf8");
const html = read("index.html")
  .replace(
    /<script[^>]*src="([^"]+)"[^>]*><\/script>/,
    (_, file) =>
      '<script type="module">' +
      read(file).replace(/<\/script/gi, "<\\/script") +
      "</script>",
  )
  .replace(
    /<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/,
    (_, file) => "<style>" + read(file) + "</style>",
  )
  .replace(
    "/atlas.svg",
    "data:image/svg+xml;base64," +
      Buffer.from(read("atlas.svg")).toString("base64"),
  );
if (html.includes('"/assets/') || html.includes("url(/assets/"))
  throw Error("Unbundled asset");
writeFileSync("Atlas.html", html);
