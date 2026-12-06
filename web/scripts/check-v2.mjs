import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import {
  encodeGuide,
  decodeGuide,
  parseLocator,
  appLink,
} from "../src/sharing.ts";
import { externalURL } from "../src/remote.ts";
import { filenameSuggestion } from "../src/filenames.ts";

const source =
  "\ufeffmcguide 2\r\nminecraft: 26.3\r\nname: мост\r\nbegin\r\ndescription: [stone] 🌿 e\u0301\r\n# keep spacing  \r\nend";
const link = await encodeGuide(
  source,
  "https://example.test/mcguide/?old=1#old",
);
const locator = parseLocator(new URL(link).hash);
assert.equal(locator.kind, "guide");
assert.equal(await decodeGuide(locator.value), source);
assert.equal(new URL(link).pathname, "/mcguide/");
assert.equal(new URL(link).search, "");
const envelope = Buffer.from(locator.value.slice(3), "base64url");
assert.deepEqual([...envelope.subarray(0, 4)], [0x4d, 0x43, 0x47, 2]);
const packet = (bytes) => `v1.${Buffer.from(bytes).toString("base64url")}`;
for (const bad of ["v2.x", "v1.", "v1.a", "v1.abc=", "v1.ab+c"])
  await assert.rejects(decodeGuide(bad));
for (const bytes of [
  Buffer.concat([Buffer.from("MCG1"), gzipSync(source)]),
  Buffer.concat([Buffer.from([0x4d, 0x43, 0x47, 1]), gzipSync(source)]),
  envelope.subarray(0, envelope.length - 3),
  Buffer.concat([envelope, Buffer.from("garbage")]),
  Buffer.concat([envelope, gzipSync(source)]),
  Buffer.concat([
    Buffer.from([0x4d, 0x43, 0x47, 2]),
    gzipSync(Buffer.from([0xff])),
  ]),
])
  await assert.rejects(decodeGuide(packet(bytes)));
assert.throws(() => parseLocator("#guide=x&url=y"));
assert.throws(() => parseLocator("#guide=x&guide=x"));
assert.equal(parseLocator("#ai-disclosure"), null);
assert.equal(
  parseLocator(
    new URL(
      appLink(
        "https://example.test/app/",
        "url",
        "https://other.test/build?key=a&v=b#x",
      ),
    ).hash,
  ).value,
  "https://other.test/build?key=a&v=b#x",
);
for (const host of [
  "localhost",
  "a.localhost",
  "LOCALHOST.",
  "ＬＯＣＡＬＨＯＳＴ",
  "nas.local",
  "a.local.",
  "127.1",
  "2130706433",
  "0x7f000001",
  "0177.0.0.1",
  "%31%32%37.0.0.1",
  "127.0.0.1.",
  "0xa000001",
  "0300.0250.1.1",
  "172.16.0.1",
  "169.254.1.1",
  "100.64.0.1",
  "0.0.0.0",
  "[::]",
  "[::1]",
  "[fc00::1]",
  "[fe80::1]",
  "[fec0::1]",
  "[::ffff:127.0.0.1]",
  "[::ffff:a00:1]",
])
  assert.throws(() => externalURL(`https://${host}/build.mcguide`), host);
for (const url of [
  "http://example.test/build",
  "data:text/plain,abc",
  "https://user:password@example.test/build",
])
  assert.throws(() => externalURL(url));
for (const host of [
  "example.test",
  "localhost.example.com",
  "127.0.0.1.example.com",
  "[2606:4700:4700::1111]",
])
  assert.equal(externalURL(`https://${host}/build`).protocol, "https:");
const name = (value) =>
  filenameSuggestion(`mcguide 2\nminecraft: 26.3\nname: ${value}\nbegin\nend`)
    .filename;
for (const [input, expected] of [
  ["ex", "ex.mcguide"],
  ["ex.MCGUIDE", "ex.mcguide"],
  ["bridge.txt", "bridge.txt.mcguide"],
  ["farm/west", "farm_west.mcguide"],
  ["a:b", "a_b.mcguide"],
  ["..bridge..", "bridge.mcguide"],
  ["con", "unnamed.mcguide"],
  ["NUL.txt", "unnamed.mcguide"],
  ["COM¹", "unnamed.mcguide"],
  [".mcguide", "unnamed.mcguide"],
])
  assert.equal(name(input), expected);
assert.equal(name("🌿".repeat(49)), "🌿".repeat(48) + ".mcguide");
assert.equal(Buffer.byteLength(name("🌿".repeat(49))), 200);
assert.equal(
  filenameSuggestion("mcguide 2\nname: a\nname: b\nbegin\nend", "old.mcguide")
    .filename,
  "old.mcguide",
);
console.log(
  "V2 transport checks passed: exact codec, malformed payloads, canonical/local URLs, filename safety.",
);
