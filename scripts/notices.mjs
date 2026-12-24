import { readFileSync, writeFileSync, existsSync } from "node:fs";
const sections = [];
for (const pkg of [
  "typescript",
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "@dagrejs/dagre",
  "@dagrejs/graphlib",
  "@fontsource-variable/manrope",
  "@fontsource/ibm-plex-mono",
]) {
  const dir = "node_modules/" + pkg + "/";
  const version = JSON.parse(readFileSync(dir + "package.json")).version;
  const licenses = [
    "LICENSE",
    "LICENSE.txt",
    "ThirdPartyNoticeText.txt",
  ].filter((f) => existsSync(dir + f));
  if (!licenses.length) throw Error("No license for " + pkg);
  sections.push(
    pkg +
      " " +
      version +
      "\n\n" +
      licenses.map((f) => readFileSync(dir + f, "utf8")).join("\n"),
  );
}
writeFileSync(
  "extension/ThirdPartyNotices.txt",
  sections
    .join("\n\n------------------\n\n")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .trim() + "\n",
);
