import { parentPort, workerData } from "node:worker_threads";
import { analyze } from "../core/analyze.ts";
import { distances } from "../core/graph.ts";
import { compare } from "./compare.ts";
if (workerData.mode === "compare")
  parentPort!.postMessage(
    compare(workerData.root, workerData.refs, workerData.scope),
  );
else if (workerData.mode === "index")
  parentPort!.postMessage(analyze(workerData.files, workerData.scope));
else {
  const { files, selected, impact } = workerData;
  const report = analyze(files);
  const map = impact ? report.back : report.forward;
  const choices = [...distances(selected, map)].slice(1).map(([label, d]) => {
    const direct = report.links.find((l) =>
      impact
        ? l.from === label && l.to === selected
        : l.from === selected && l.to === label,
    );
    return {
      label,
      description: d === 1 ? "Direct" : d + " hops",
      line: impact && direct ? direct.line : 1,
    };
  });
  parentPort!.postMessage(choices);
}
