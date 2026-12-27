// `ascii-banner new`: a plugin with one working preset, out of templates/, to start from.
import { readFileSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { ConfigError, describe } from "./checks.mjs";
import { NO_FIELD } from "./fields/index.mjs";
import { packagePath } from "./fonts.mjs";
import { NAME, registryOf } from "./registry.mjs";

// What a config says to use a preset of the kind.
const KINDS = {
  field: { names: "fields", use: (name) => `field: { preset: "${name}", cells: "shape", fontSize: 10, rowPitch: 12 }` },
  reveal: { names: "reveals", use: (name) => `reveal: { preset: "${name}" }` },
  exit: { names: "exits", use: (name) => `reveal: { exit: { preset: "${name}" } }` },
};

/** What a module in the current directory writes to import the file at `path`. */
function specifier(path) {
  const near = relative(process.cwd(), path);
  if (isAbsolute(near)) return pathToFileURL(path).href; // another drive of Windows
  const url = near.split(sep).join("/").replace(/[%#?]/g, encodeURIComponent);
  return url.startsWith("../") ? url : `./${url}`;
}

/** → { path, text, usage }: the file of a new plugin in `dir`, what goes into it, and the config, in the current directory, that uses it. Writes nothing. */
export function scaffold(kind, name, dir) {
  if (!Object.hasOwn(KINDS, kind)) throw new ConfigError(`new takes ${Object.keys(KINDS).join(", ")}, not ${describe(kind)}`);
  const { names, use } = KINDS[kind];
  if (!NAME.test(name)) throw new ConfigError(`the name of a ${kind} has small letters, digits and hyphens and starts with a letter, got ${describe(name)}`);
  if (Object.hasOwn(registryOf()[names], name) || name === NO_FIELD) throw new ConfigError(`there is a bundled ${kind} "${name}" already; give yours another name`);
  const file = `${name}.mjs`, path = join(dir, file);
  const ident = `${name.replace(/-+(.?)/g, (_, c) => c.toUpperCase())}Plugin`;
  const text = readFileSync(packagePath(`templates/${kind}.mjs`), "utf8").replaceAll("__NAME__", name).replaceAll("__IDENT__", ident).replaceAll("__FILE__", file);
  return {
    path, text,
    usage: `  import ${ident} from ${JSON.stringify(specifier(path))};\n\n  export default {\n    plugins: [${ident}],\n    ${use(name)},\n    // and the rest of it\n  };`,
  };
}
