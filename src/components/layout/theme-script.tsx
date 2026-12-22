import { STORAGE_PREFIX } from "@/constants/app";

/** Runs before first paint so a dark preference never flashes light. */
const script = `(function(){var t="system";try{t=JSON.parse(localStorage.getItem("${STORAGE_PREFIX}.user.v1")).state.preferences.theme||t}catch(e){}
var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"})()`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
