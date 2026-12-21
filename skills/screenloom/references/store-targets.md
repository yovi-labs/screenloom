# Store targets

Presets in `lib/presets.cjs`, checked in December 2026 against Apple's App
Store Connect "Screenshot specifications" and Google Play's "Preview assets"
help pages. Stores revise these: confirm the live pages before submitting, and
use a custom target when a size you need is missing.

| Target | Size | Store use |
| --- | --- | --- |
| `play-phone` | 1080 × 1920 | Google Play phone, 9:16. Meets the 1080 px minimum Play recommends for promotion eligibility. Identical to the v1 default canvas. |
| `play-tablet` | 1440 × 2560 | Google Play tablets/Chromebook, 9:16 (sides must be 1080–7680 px). Exported to `tenInchScreenshots`. |
| `ios-6.9` | 1320 × 2868 | Apple iPhone 6.9" display group (1290 × 2796 and 1260 × 2736 are also accepted there). |
| `ios-6.5` | 1284 × 2778 | Apple iPhone 6.5" display group (1242 × 2688 also accepted). |
| `ipad-13` | 2064 × 2752 | Apple iPad 13" display group (2048 × 2732 also accepted). |
| feature graphic | 1024 × 500 | Google Play feature graphic, JPEG or 24-bit PNG with no alpha. Required to publish a Play listing. |

## What the stores asked for when checked

- **Apple:** 1–10 screenshots per display size; `.png`, `.jpg` or `.jpeg`;
  no alpha or transparency. App Store Connect scales the largest required size
  down for smaller devices, so most apps need one iPhone set (6.9" or 6.5") and,
  if they run on iPad, one 13" set. Check which display groups are currently
  required for the app's supported devices.
- **Google Play phone:** 2–8 screenshots, PNG or JPEG up to 8 MB, each side
  320–3840 px, long side at most about 2.3× the short side. For promotion
  eligibility, Play recommends at least four screenshots of at least 1080 px
  (portrait 1080 × 1920 or larger).
- **Google Play tablets/Chromebook:** sides 1080–7680 px, 16:9 or 9:16. Play
  suggests at least four.

Screenloom exports are flattened RGB PNGs with no alpha, which meets these
format rules.

## Custom targets

```json
"targets": [
  "play-phone",
  "ios-6.9",
  { "id": "ios-6.1", "width": 1179, "height": 2556, "store": "app-store", "label": "iPhone 6.1\"" }
]
```

Custom targets must be portrait (height greater than width) and 320–8192 px per
side. `store` (`app-store` or `google-play`) lets `export --to fastlane` place
them. A custom id may not reuse a preset id.

## How layouts scale

Geometry is authored at 1080 × 1920. A target scales positions by `sx = w/1080`
and `sy = h/1920`, and type by `min(sx, sy)`. Taller phones get more room
between copy and capture; iPad gets a wider text column. Captures always keep
their own aspect ratio, so a phone capture on an iPad card sits centered with
margin. For iPad listings, prefer **real iPad captures**, because Apple expects
screenshots to show the app on that device. Always inspect at least one card per
target.
