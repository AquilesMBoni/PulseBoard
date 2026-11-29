// O build "standalone" do Next não copia .next/static nem public/: eles ficam de fora porque
// normalmente vão para um CDN. Como o app Electron e a imagem Docker servem tudo pelo mesmo
// processo, copiamos aqui (em Node puro, para funcionar igual no Windows).
import { cp, access } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const standalone = path.join(root, ".next", "standalone");

const exists = async (p) => { try { await access(p); return true; } catch { return false; } };

if (!(await exists(standalone))) {
  console.error('Rode "next build" antes (next.config.mjs precisa de output: "standalone").');
  process.exit(1);
}
await cp(path.join(root, ".next", "static"), path.join(standalone, ".next", "static"), { recursive: true });
if (await exists(path.join(root, "public"))) {
  await cp(path.join(root, "public"), path.join(standalone, "public"), { recursive: true });
}
console.log("assets copiados para .next/standalone");
