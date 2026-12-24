import { analyze } from "../core/analyze.ts";
self.onmessage = (e) => {
  try {
    self.postMessage({ report: analyze(e.data) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
