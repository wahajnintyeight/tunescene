// Puts the 20 invented members of people.json on the live server, through the
// same sign-up as the app. Safe to run again: it only adds what is missing.
//   node tests/seed-live.mjs PICTURES LOGINS.json            add them
//   node tests/seed-live.mjs PICTURES LOGINS.json --remove   delete their profiles
// LOGINS.json is created on the first run. It holds passwords, so keep it out
// of the repository. They only befriend and message each other.
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
const [folder, file, flag] = process.argv.slice(2);
const root = "https://api.theprojectphoenix.top/v2/api";
const people = JSON.parse(
  readFileSync(new URL("people.json", import.meta.url), "utf8"),
);
const two = (n) => String(n).padStart(2, "0");
const logins = existsSync(file)
  ? JSON.parse(readFileSync(file, "utf8"))
  : people.map((p, i) => ({
      name: p.Name,
      email: `tunescene-qa${two(i + 1)}@example.com`,
      password: randomBytes(18).toString("base64url"),
    }));
writeFileSync(file, JSON.stringify(logins, null, 1));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(method, path, body, session) {
  for (;;) {
    const r = await fetch(root + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        "project-type": "tunescene",
        ...(session && { sessionId: session }),
      },
      body: body && JSON.stringify(body),
    });
    const reply = await r.json();
    // The server limits sign-ups per minute.
    if (reply.code !== 1096) return reply;
    await sleep(15000);
  }
}
const token = [],
  id = [];
async function call(n, method, path, body) {
  const r = await fetch(root + "/social" + path, {
    method,
    headers: {
      Authorization: "Bearer " + token[n],
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
  if (r.status !== 200) throw Error(`${method} ${path} as ${n}: ${r.status}`);
  return r.json();
}
const session = (await api("PUT", "/createSession")).result;
for (const [i, { look, ...p }] of people.entries()) {
  const n = i + 1,
    { email, password } = logins[i];
  if (flag !== "--remove") {
    const { code } = await api(
      "POST",
      "/register",
      { email, name: p.Name, password, confirmPassword: password },
      session,
    );
    if (![1015, 1016].includes(code)) throw Error(`register ${n}: ${code}`);
  }
  const { code, result } = await api(
    "POST",
    "/login",
    { email, password },
    session,
  );
  if (code !== 1001) throw Error(`login ${n}: ${code}`);
  token[n] = result.token;
  let me = await call(n, "GET", "/me");
  if (flag === "--remove") {
    if (me) await call(n, "DELETE", "/me");
    console.log("removed", p.Name);
    continue;
  }
  if (!me) me = await call(n, "PUT", "/me", { ...p, Visible: true });
  id[n] = me.ID;
  for (let k = (me.Photos ?? []).length + 1; look && k <= 2; k++) {
    const picture = `${folder}/${two(n)}-${k}.jpg`;
    if (existsSync(picture))
      await call(n, "POST", "/photos", {
        JPEG: readFileSync(picture).toString("base64"),
      });
  }
  console.log(two(n), p.Name);
}
if (flag !== "--remove") {
  const act = (from, to, Kind, Body = "") =>
    call(from, "POST", "/action", {
      Peer: id[to],
      Kind,
      Body,
      Nonce: randomUUID(),
    });
  const talk = {
    "1,12": [
      [12, 1, "ok but Mohabbat. the strings at 2:40."],
      [1, 12, "I have not known peace since"],
    ],
    "1,4": [
      [4, 1, "White Gloves. Bass is doing all the talking."],
      [1, 4, "The bass is the lead singer"],
    ],
    "1,7": [],
    "2,6": [
      [6, 2, "you free the 14th? guest list +1"],
      [2, 6, "I was born free on the 14th"],
    ],
    "2,13": [],
  };
  for (const [pair, lines] of Object.entries(talk)) {
    const [a, b] = pair.split(",").map(Number);
    const known = await call(a, "GET", "/chats");
    if (known.some((c) => c.Person.ID === id[b])) continue;
    await act(a, b, "connect");
    await act(b, a, "connect");
    for (const [from, to, text] of lines) await act(from, to, "message", text);
  }
  console.log("friends and messages done");
}
