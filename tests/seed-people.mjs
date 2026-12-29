// Fills the local QA gateway with the 20 invented members of people.json, some
// already friends and talking. node tests/seed-people.mjs FOLDER_OF_PICTURES
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
const folder = process.argv[2];
const people = JSON.parse(
  readFileSync(new URL("people.json", import.meta.url), "utf8"),
);
const call = async (n, method, path, body) => {
  const r = await fetch("http://127.0.0.1:56975" + path, {
    method,
    headers: {
      Authorization: "Bearer qa" + String(n).padStart(2, "0"),
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
  assert.equal(r.status, 200, `${method} ${path} as ${n}: ${r.status}`);
  return r.json();
};
const id = [];
for (const [i, { look, ...p }] of people.entries()) {
  const n = i + 1;
  id[n] = (await call(n, "PUT", "/me", { ...p, Visible: true })).ID;
  for (const k of [1, 2]) {
    const file = `${folder}/${String(n).padStart(2, "0")}-${k}.jpg`;
    if (look && existsSync(file))
      await call(n, "POST", "/photos", {
        JPEG: readFileSync(file).toString("base64"),
      });
  }
}
const act = (from, to, Kind, Body = "") =>
  call(from, "POST", "/action", {
    Peer: id[to],
    Kind,
    Body,
    Nonce: randomUUID(),
  });
// Maya (1) and Diego (2) are the ones to sign in as.
const friends = [
  [1, 12],
  [1, 4],
  [1, 7],
  [2, 6],
  [2, 13],
];
for (const [a, b] of friends) {
  await act(a, b, "connect");
  await act(b, a, "connect");
}
for (const [from, to] of [
  [5, 1],
  [11, 1],
  [20, 1],
  [8, 2],
  [17, 2],
])
  await act(from, to, "connect");
const talk = [
  [12, 1, "ok but Mohabbat. the strings at 2:40."],
  [1, 12, "I have not known peace since"],
  [12, 1, "sending you a voice note of me ruining it"],
  [4, 1, "White Gloves. Bass is doing all the talking."],
  [1, 4, "The bass is the lead singer"],
  [4, 1, "Finally somebody gets it"],
  [
    7,
    1,
    "Went through the loft at the weekend. Found the ticket from Glastonbury 97, mud still on it. Radiohead with the monitors broken. I have never been so cold or so happy.",
  ],
  [6, 2, "you free the 14th? guest list +1"],
  [2, 6, "I was born free on the 14th"],
];
for (const [from, to, text] of talk) await act(from, to, "message", text);
console.log(
  people
    .map((p, i) => `qa${String(i + 1).padStart(2, "0")} ${p.Name}`)
    .join("\n"),
);
