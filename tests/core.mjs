import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  adult,
  tags,
  roomState,
  shift,
  cleanWidgets,
  suggestHandle,
  profileProblems,
  spelledDate,
  addTags,
  byteSize,
  dayName,
  favorites,
  openers,
  messageText,
  steady,
} from "../src/model.ts";
test("attachment previews prefer captions and hide deleted content", () => {
  const photo = { ID: "1", Name: "image.jpg", Type: "image/jpeg", Size: 10 };
  const pdf = { ID: "2", Name: "notes.pdf", Type: "application/pdf", Size: 10 };
  assert.equal(messageText({ Body: "", Attachment: photo }), "Photo");
  assert.equal(messageText({ Body: "", Attachment: pdf }), "notes.pdf");
  assert.equal(messageText({ Body: "Caption", Attachment: photo }), "Caption");
  assert.equal(
    messageText({ Body: "Caption", Attachment: photo, Deleted: true }),
    "Message deleted",
  );
});
import {
  countries,
  countryNamed,
  discoverPath,
  flag,
  searchCountries,
} from "../src/countries.ts";
test("countries are found by any spelling", () => {
  const names = (q) => searchCountries(q).map((c) => c.Name);
  assert.equal(new Set(countries.map((c) => c.ID)).size, countries.length);
  assert.deepEqual(
    names(""),
    [...names("")].sort((a, b) => a.localeCompare(b, "en")),
  );
  assert.equal(names("usa")[0], "United States");
  assert.equal(names("uk")[0], "United Kingdom");
  assert.equal(names("turk")[0], "Türkiye");
  assert.ok(names("korea").includes("North Korea"));
  assert.deepEqual(names("cote d'iv"), ["Côte d’Ivoire"]);
  assert.deepEqual(names("zzz"), []);
  assert.equal(countryNamed(" great britain ")?.ID, "GB");
  assert.equal(flag("ES"), "🇪🇸");
});
test("Discover asks for every spelling of a country", () => {
  assert.equal(discoverPath(), "/people?country=");
  assert.equal(discoverPath("Japan"), "/people?country=Japan");
  assert.equal(
    discoverPath("Vietnam"),
    "/people?country=Vietnam&country=Viet%20Nam",
  );
  assert.equal(discoverPath("Atlantis"), "/people?country=Atlantis");
  // The gateway takes 20 names at most.
  assert.ok(countries.every((c) => c.Also.length < 20));
});
import {
  centred,
  cropRect,
  frameFor,
  maxZoom,
  settle,
  zoomAt,
} from "../src/crop.ts";
test("display name changes independently of signing identifiers", () => {
  const require = createRequire(import.meta.url);
  const load = (label) => {
    process.env.APP_NAME = label;
    delete require.cache[require.resolve("../app.config.js")];
    return require("../app.config.js");
  };
  const first = load("  First label  "),
    second = load("Second label");
  assert.equal(first.name, "First label");
  assert.equal(second.name, "Second label");
  assert.equal(first.slug, second.slug);
  assert.equal(first.android.package, second.android.package);
  assert.equal(first.ios.bundleIdentifier, second.ios.bundleIdentifier);
  assert.equal(load(" ").name, "Tunescene");
});
test("usernames start from a name and always pass the profile check", () => {
  assert.equal(suggestHandle("Ana María López", 123), "anamarialopez123");
  assert.equal(suggestHandle("美咲", 123), "");
  assert.equal(suggestHandle("Al", 123), "");
  assert.match(suggestHandle("A".repeat(60)), /^\w{3,24}$/);
});
test("each required profile field explains its own problem", () => {
  const now = new Date("2026-12-28");
  const good = { Name: "Ari", Handle: "ari_1", DOB: "1997-03-04" };
  assert.deepEqual(profileProblems(good, now), {});
  assert.deepEqual(
    Object.keys(profileProblems({ Name: " ", Handle: "a!", DOB: "" }, now)),
    ["Name", "Handle", "DOB"],
  );
  const born = (DOB) => profileProblems({ ...good, DOB }, now).DOB;
  assert.match(born("2015-01-01"), /18 or older/);
  assert.match(born("1997-02-30"), /Choose your birth date/);
  assert.match(born("04/03/1997"), /Choose your birth date/);
  assert.equal(spelledDate("1997-03-04"), "4 March 1997");
});
test("age gate rejects invalid dates and underage profiles", () => {
  const now = new Date("2026-12-25");
  assert.equal(adult("2008-12-25", now), true);
  for (const d of ["2008-12-26", "2007-02-29", ""])
    assert.equal(adult(d, now), false);
});
test("manual selection and search", () => {
  assert.deepEqual(tags(" A, B, A,, "), ["A", "B"]);
});
test("sessions only collect recommendations from the current room", () => {
  const v = roomState(
    [
      { Kind: "join", Room: "a" },
      { Kind: "recommend", Room: "b", Body: "excluded" },
      { Kind: "recommend", Room: "a", Body: "mine" },
      { Kind: "pick", Room: "a", Body: "secret" },
      { Kind: "pick", Room: "a", Body: "" },
      { Kind: "finish", Room: "a" },
    ],
    "a",
  );
  assert.deepEqual(v, {
    joined: true,
    finished: true,
    collection: ["mine", "secret"],
  });
});
test("photo ordering keeps every item and ignores moves out of range", () => {
  assert.deepEqual(shift(["a", "b", "c"], 2, 0), ["c", "a", "b"]);
  assert.deepEqual(shift(["a", "b", "c"], 0, 1), ["b", "a", "c"]);
  assert.deepEqual(shift(["a", "b"], 0, -1), ["a", "b"]);
  assert.deepEqual(shift(["a", "b"], -1, 0), ["a", "b"]);
});
test("widgets are trimmed, blanks dropped and capped at four", () => {
  const w = (Title, Body = "") => ({ Kind: "song", Title, Body });
  assert.deepEqual(cleanWidgets([w(" A "), w(" ", " "), w("", " b ")]), [
    w("A"),
    w("", "b"),
  ]);
  assert.equal(cleanWidgets(Array(6).fill(w("A"))).length, 4);
  assert.deepEqual(cleanWidgets(null), []);
});
test("crops stay inside the photo and keep the frame shape", () => {
  const frame = frameFor({ width: 412, height: 915 });
  for (const [width, height] of [
    [4000, 3000],
    [1080, 2400],
    [3000, 500],
    [320, 240],
    [801, 1001],
  ]) {
    const image = { width, height },
      max = maxZoom(image, frame);
    for (const zoom of [0.2, 1, 1.7, 99])
      for (const x of [-5000, -31.4, 0, 5000])
        for (const y of [-5000, 12.7, 5000]) {
          const r = cropRect(
            settle({ x, y, zoom }, image, frame, max),
            image,
            frame,
          );
          assert.ok(r.originX >= 0 && r.originY >= 0);
          assert.ok(r.originX + r.width <= width);
          assert.ok(r.originY + r.height <= height);
          assert.ok(Object.values(r).every(Number.isInteger));
          assert.ok(Math.abs(r.width - r.height * 0.8) <= 1);
        }
  }
});
test("dragging moves the crop the opposite way and zoom holds its point", () => {
  const frame = { width: 400, height: 500 },
    image = { width: 1600, height: 1000 };
  assert.deepEqual(cropRect(centred, image, frame), {
    originX: 400,
    originY: 0,
    width: 800,
    height: 1000,
  });
  assert.equal(cropRect({ x: 100, y: 0, zoom: 1 }, image, frame).originX, 200);
  const before = { x: 20, y: 10, zoom: 1 },
    after = zoomAt(before, 2, 50, -40);
  const under = (p) => [(50 - p.x) / p.zoom, (-40 - p.y) / p.zoom];
  assert.deepEqual(under(after), under(before));
});
test("message days are named the way people say them", () => {
  const now = new Date(2026, 11, 29, 0, 30);
  const at = (...d) => dayName(new Date(2026, ...d).toISOString(), now);
  assert.equal(at(11, 29, 0, 5), "Today");
  assert.equal(at(11, 28, 23, 59), "Yesterday");
  assert.match(at(11, 24, 12), /^\p{L}+$/u);
  assert.equal(at(11, 22, 12), "22 December 2026");
});
test("message size counts bytes as the gateway does", () => {
  for (const s of ["abc", "é", "美咲", "🎧 ok"])
    assert.equal(byteSize(s), Buffer.byteLength(s));
});
test("a pick keeps its commas and is never added twice", () => {
  const title = "The Good, the Bad and the Ugly";
  assert.deepEqual(addTags(["Heat"], [title, "HEAT"]), ["Heat", title]);
});
test("first lines come from shared taste, then the other person's own", () => {
  const p = { Prompt: "", Tags: { artists: ["IU"], genres: ["K-pop"] } };
  assert.match(openers({ ...p, Shared: ["Mitski"] })[0], /Mitski/);
  assert.match(openers({ ...p, Shared: null })[0], /IU/);
  assert.equal(openers({ Prompt: "", Tags: {} }).length, 1);
  assert.deepEqual(favorites(p, 5), ["IU", "K-pop"]);
});
test("a reload keeps the cards on screen in place", () => {
  const ids = (list) => list.map((p) => p.ID).join("");
  const people = [..."xbya"].map((ID) => ({ ID }));
  assert.equal(ids(steady(["a", "b"], people)), "abxy");
  // Someone who left the list is gone from the screen too.
  assert.equal(ids(steady(["q", "b"], people)), "bxya");
  assert.equal(ids(steady([], people)), "xbya");
});
