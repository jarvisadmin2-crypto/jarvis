import { readFile, writeFile } from "node:fs/promises";

const manifestPath = "src-tauri/gen/android/app/src/main/AndroidManifest.xml";
const manifest = await readFile(manifestPath, "utf8");
const permission = '<uses-permission android:name="android.permission.RECORD_AUDIO" />';

if (!manifest.includes(permission)) {
  const updated = manifest.replace(/(<manifest\b[^>]*>)/, `$1\n    ${permission}`);
  if (updated === manifest) throw new Error("Could not locate the Android manifest root element.");
  await writeFile(manifestPath, updated);
}
