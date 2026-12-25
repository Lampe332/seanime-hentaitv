import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFileSync, readdirSync } from "node:fs"

const [, , repo, version] = process.argv
const files = ["hentaitv-bundle.json", "marketplace.json"]
const dir = "dist/release/"
const read = name => readFileSync(dir + name)
assert.deepEqual(readdirSync(dir).sort(), [...files, "SHA256SUMS.txt"].sort(), "Unexpected release assets")
const {payload, ...listing} = JSON.parse(read(files[0]))
assert.equal(listing.id, "hentaitv-bundle")
assert.equal(listing.type, "plugin")
assert.equal(listing.version, version)
assert.equal(listing.manifestURI, `https://github.com/${repo}/releases/latest/download/${files[0]}`)
assert.ok(typeof payload === "string" && payload.length > 0)
assert.deepEqual(JSON.parse(read(files[1])), [listing], "Expected exactly one matching marketplace entry without code")
assert.deepEqual(read("SHA256SUMS.txt").toString("ascii").trimEnd().split(/\r?\n/),
  files.map(name => createHash("sha256").update(read(name)).digest("hex") + "  " + name))
