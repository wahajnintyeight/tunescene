import assert from "node:assert/strict";
const names = [
  "Tala",
  "Zoya",
  "Diego",
  "Sana",
  "Ali",
  "Iris",
  "Kai",
  "Lena",
  "Idris",
  "Mei",
  "Olivia",
  "Remy",
  "Jae",
  "Min",
  "Arjun",
  "Pia",
  "Dina",
  "Nia",
  "Lee",
  "Ada",
  "Noah",
  "Hana",
  "Fatima",
  "Max",
  "Toni",
  "Aiden",
  "Uma",
  "Eve",
  "Yuri",
  "Felix",
  "Nour",
  "Zed",
  "Iman",
  "Mira",
  "Camila",
  "Aya",
];
for (const [i, Name] of names.entries()) {
  const uid = "qa" + String(i + 1).padStart(2, "0");
  const response = await fetch("http://127.0.0.1:56975/me", {
    method: "PUT",
    headers: {
      Authorization: "Bearer " + uid,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      Name,
      Handle: Name.toLowerCase() + "_" + uid,
      DOB: "1994-12-03",
      Country:
        i === 0 ? "Spain" : ["Japan", "Mexico", "Pakistan", "Canada"][i % 4],
      Visible: true,
      Bio: [
        "I keep a playlist for every train ride.",
        "Tell me about the last film that stayed with you.",
        "Looking for a concert buddy.",
        "Let’s swap a movie for a song.",
      ][i % 4],
      Tags: {
        artists: [["West", "Aurora", "Mitski", "Stromae"][i % 4]],
        movies: [["Arrival", "Past Lives", "The Lunchbox"][i % 3]],
        intentions: ["New friends"],
        languages: ["English"],
      },
    }),
  });
  assert.equal(response.status, 200);
}
console.log("Created 36 local QA profiles");
