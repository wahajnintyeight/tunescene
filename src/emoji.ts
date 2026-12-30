// The first ones offered on a held message.
export const emojis = ["❤️", "👍", "😂", "😮", "😢", "🔥"];

// Everything behind the plus. Kept to emoji that older Android phones can draw.
export const groups = (
  [
    [
      "Smileys",
      "😀",
      "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😙 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🤧 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 😤 😡 😠 🤬 😈 👿 💀 💩 🤡 👹 👻 👽 👾 🤖 😺 😸 😹 😻 😼 😽 🙀 😿 😾 🙈 🙉 🙊",
    ],
    [
      "Hands and people",
      "👍",
      "👍 👎 👏 🙌 👐 🤲 🤝 🙏 👋 🤚 ✋ 🖖 👌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ ✊ 👊 🤛 🤜 💪 💅 👀 👂 👃 🧠 👅 👄 💃 🕺 👯 🙋 🙅 🙆 🤷 🤦 🙇 💁 👑 🎩 🧢 👓 🕶️",
    ],
    [
      "Hearts",
      "❤️",
      "❤️ 🧡 💛 💚 💙 💜 🖤 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 💋 💌 💯 💢 💥 💫 💦 💨 💤 ✨ ⭐ 🌟 🔥 ❗ ❓ ✅ ❌",
    ],
    [
      "Music and fun",
      "🎵",
      "🎵 🎶 🎤 🎧 🎸 🎹 🎷 🎺 🎻 🥁 🎼 📻 🔊 🔇 💿 📀 🎬 🎥 📺 🍿 🎟️ 🎭 🎨 🎮 🕹️ 🎲 🧩 🎯 📚 📷 🎉 🎊 🎈 🎁 🏆 🥇 🥈 🥉 🏅 ⚽ 🏀 🏈 ⚾ 🎾 🏐 🎳 🥊 🛹 🚀 ✈️ 🚗 🏖️ 🌍",
    ],
    [
      "Food",
      "🍕",
      "🍕 🍔 🍟 🌭 🌮 🌯 🥪 🍝 🍜 🍣 🍱 🍛 🥗 🥐 🍞 🧀 🥚 🥞 🥓 🍗 🍩 🍪 🎂 🍰 🧁 🍫 🍬 🍭 🍦 🍓 🍒 🍑 🍉 🍇 🍌 🍍 🥭 🍎 🍋 🥑 🌶️ ☕ 🍵 🥤 🍺 🍻 🥂 🍷 🍸 🍹 🍾",
    ],
    [
      "Nature",
      "🐶",
      "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦆 🦉 🦄 🐝 🦋 🐞 🐢 🐍 🐙 🦀 🐬 🐳 🦈 🐊 🐘 🐾 🌸 🌹 🌻 🌷 🌱 🌵 🌴 🍀 🍁 🍄 🌙 ☀️ ⛅ 🌈 ⚡ ❄️ ☔ 🌊",
    ],
  ] as const
).map(([name, icon, all]) => ({ name, icon, all: all.split(" ") }));
