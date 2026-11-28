import { cp, mkdir, writeFile } from "node:fs/promises";

await mkdir("dist", { recursive: true });
await cp("public", "dist", { recursive: true });
const config = {
  supabaseUrl: process.env.SUPABASE_URL || "",
  supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY || ""
};
await writeFile("dist/config.js", `window.COMMERCIAL_CONFIG = ${JSON.stringify(config)};\n`, "utf8");
console.log("Commercial panel static build completed.");
