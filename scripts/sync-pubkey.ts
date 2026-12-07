/**
 * Writes the minisign public key into the places that verify the bundle integrity.
 *
 * The release build signs the `SHA256SUMS` file with the private key (see
 * `src/build.rs`), and the app verifies that signature with a public key that is
 * compiled into the binary. So a build with a custom key only runs when the same
 * public key is written into the sources.
 *
 * The public key is read from the `.pub` file that `tauri signer generate` writes
 * next to the private key.
 *
 * Usage: `tsx scripts/sync-pubkey.ts <path-to-public-key-file>`
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

/** The files that hold the public key, with the pattern that matches it. */
const PATCHES: { file: string; pattern: RegExp }[] = [
  {
    file: "src/background/utils/updater.rs",
    pattern: /(pub static SIGN_PUB_KEY: &str = ")[^"]*(";)/,
  },
  {
    file: "src/background/utils/integrity/checksums.rs",
    pattern: /(const MINISIGN_PUBLIC_KEY: &str = ")[^"]*(";)/,
  },
  {
    file: "src/tauri.conf.json",
    pattern: /("pubkey":\s*")[^"]*(")/,
  },
];

const keyFile = process.argv[2];
if (!keyFile) {
  console.error("Usage: tsx scripts/sync-pubkey.ts <path-to-public-key-file>");
  process.exit(1);
}

if (!fs.existsSync(keyFile)) {
  console.error(`The public key file was not found: ${keyFile}`);
  process.exit(1);
}

const publicKey = fs.readFileSync(keyFile, "utf8").replace(/\s+/g, "");
if (!publicKey) {
  console.error(`The public key file is empty: ${keyFile}`);
  process.exit(1);
}

const root = path.resolve(import.meta.dirname, "..");

for (const { file, pattern } of PATCHES) {
  const fullPath = path.join(root, file);
  if (!fs.existsSync(fullPath)) {
    console.log(`  skipped ${file} (not found)`);
    continue;
  }

  const before = fs.readFileSync(fullPath, "utf8");
  const after = before.replace(pattern, `$1${publicKey}$2`);

  if (before === after) {
    console.log(`  unchanged ${file}`);
  } else {
    fs.writeFileSync(fullPath, after);
    console.log(`  updated   ${file}`);
  }
}
