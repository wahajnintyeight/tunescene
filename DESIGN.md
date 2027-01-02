# Native design
The shared theme uses the cream, olive, gold and sand palette in `src/theme.ts`, with light cream and dark olive surfaces for the device's light and dark modes. The profile header uses the configured olive gradient, and selected tab icons use the theme's high-contrast text color.
Theme colors live in `src/theme.ts`: edit the semantic `light` and `dark` palettes for the app theme. `fixedColors` holds individual artwork, media and provider-brand colors; these are independent of the device theme. Translucent scrims, shadows and the embedded player page retain their dedicated values.
Use the device theme with a dark fallback. Violet marks primary actions, mint marks shared interests and rose marks destructive actions. Text is Figtree, through `Text` in `src/text.tsx`, with 28 pt tab titles, 20 pt heads and 15 to 16 pt body. Caveat is for one short handwritten aside per screen (`Note`), never for information. Respect font scaling. Start with a 20 pt inset and 8 pt rhythm. Keep tap targets at least 48 pt.
Adapt GradientDeck's violet gradients to native LinearGradient on the introduction and profile cover. The landing page shows interests orbiting a pulsing equalizer, held still under reduced motion. Google and Apple buttons keep their own brand colors. Keep text on solid, high-contrast surfaces. The camera and cropper are always dark. Every crop gesture has a button or accessibility action. Over photos, place it on the dark bottom scrim. Widgets each have their own dark gradient with white text. Use gesture alternatives and reduced motion. Show taste as chips, with shared picks in mint, bold and outlined. Group settings rows in rounded panels and use a switch for anything that is on or off. Destructive rows come last in their group. In Discover, lead with the photo: it fills the card with the name, place and up to three picks on it, shared ones first. Bio, the rest of their taste and widgets appear when the member opens the profile, where shared selections come first.

## Components
Soft white cards sit on a tinted page, with quiet lilac buttons and one violet action. Everything is rounded: 20 to 28 pt cards, pill buttons, round icon buttons. Buttons hug their text; none span the screen. Pass and Connect are round icons.
- `Bar`: back always at top left, title and a quiet line beside it, a small action at top right. It stays put while scrolling.
- `FriendStrip` (`src/Friends.tsx`): friends’ avatars in a row that scrolls sideways at the top of Messages, without names or status words. Online friends come first, with a green dot at the bottom right of the avatar. Screen readers hear the name and the status. Tapping one opens the chat, and View all lists everyone.
- `TabBar`: a floating bar of icons without text. The open tab has a filled pill, and the page shows its title.
- `RoundBtn`: a large round icon for an action people repeat, such as Pass, Connect and Undo. Each has a label for screen readers. Elsewhere pass `Icon` to `Btn` for an action whose picture is plain, such as Send, Search or Remove; its words are then only read aloud. Keep words on anything costly to get wrong (sign in, save, confirm, withdraw, finish) and where the words are the choice. Never show both.
- `Field`: pass `clear` on a search field to offer a button that empties it, and `tall` for text that runs to a few lines, like a bio.
- `Segment`: joined options with a fill that slides. Use it for two or three choices.
- `Dialog` answers are small and sit at the lower right, main one last.
- List rows are cards and may carry one small action.

## Motion
Use `src/motion.tsx` so timing matches everywhere. Opened screens slide in 25 pt and fade over 260 ms, tabs fade over 220 ms, and dialogs and new messages rise. Controls sink slightly when pressed and spring back. All of it is dropped under reduced motion.

The component style takes after the community file "Sip" by Madhav Sinha (CC BY 4.0). None of its artwork is used.
