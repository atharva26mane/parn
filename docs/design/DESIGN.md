# Daily Log — DESIGN.md (v0.1, draft; grows as screens are decided)

Principle: calm, one hero per screen, lots of white space. Home shows only what is used many times a day.
Everything is added through the single + button. Rare things live in Settings.

## Navigation (all screens)
- Bottom tab bar, 4 tabs + centre round "+" button: Home · Plan | + | History · You
- Floating AI button (small round, bottom-right, above tab bar) on every screen
- Reference: refs/09-home-calai-tabbar-01.png (centre + button in tab bar)

## Colours (proposal, to confirm)
- Background: very light cool white #F6F9FC (light mode); dark mode later
- Card: #FFFFFF, soft shadow
- Primary (water blue): #2F8BFF; primary dark #1F5FBF
- Success/streak green: #34C77B; warning amber: #F5A524
- Text: #101828 (main), #667085 (secondary)

## Type (proposal)
- Font: Inter (Devanagari fallback: Noto Sans Devanagari for Hindi/Marathi)
- Hero number 56/64 bold; Title 24 semibold; Body 16; Caption 13
## Shape
- Cards radius 20, buttons radius 999 (pill), bottom sheets radius 28 top
- Spacing scale 4/8/12/16/24/32; screen side padding 20
- Tap targets min 48dp

## Shared components (names used by agents)
TabBar, PlusButton, AiFab, HeroRing, NextSipCard, TodoRow, Chip, BottomSheet, Card, PillButton
