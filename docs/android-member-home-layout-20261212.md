# Android member-home layout correction — 12 December 2026

## Observed issue

The owner reported overlapping and cut-off member-home content after a successful
Google license-test purchase on 10012. The screenshot showed illustration/tag
layers crossing the membership strip and text/card content overlapping the intro.
The coordinator independently confirmed the three-day test receipt and current
member access. The image is visual evidence, not proof of Restore or cold start.

The 10012 bundle's native stylesheet, shell script and index assets matched the
reviewed source byte for byte. A normal 360px desktop Chromium rendering did not
fully reproduce the device's overlapping composition, so no unique WebView/GPU
cause is claimed. The old heading line box did measurably cut across its glyph
bounds, and the absolute/rotated illustration layers were a fragile layout path.

## Correction

- Keep member illustration, tag and gradient layers in the card's normal grid
  layout, removing their absolute positioning and rotation.
- Give the hub and each card explicit layout/painting boundaries, while letting
  the intro, card copy and controls grow with content.
- Switch to one card column when the available width cannot sustain the minimum
  readable columns. Preserve two columns at normal phone width.
- Increase heading line height from 1.2 to 1.4 and use minimum sizes for steps
  and arrow controls, so enlarged glyphs fit within their boxes.

Only the native stylesheet changes app behavior. Membership authorization,
purchase handling, prices and content access are unchanged by this correction.

## Verification

The exact geometry JavaScript from the Android smoke test was extracted and run
in real Chromium 158 against the packaged assets. All **42 combinations** passed:
320/360/412 CSSpx, seven locales, and normal/doubled member-area font sizes.
The check measures real element rectangles and text fragments, including card
containment, title/note/button ordering, illustration separation and horizontal
overflow; it does not merely assert CSS text or element existence.

This browser font-size exercise is not the Android WebView text-zoom test. The
updated Android instrumentation separately resizes the actual WebView to 320
CSSpx and calls `setTextZoom(200)`, checks all seven locales and captures both the
intro and card area. It restores width/text zoom in a finally block. Every fixture
requires no authenticated session and labels its images **presentation-only**.

At this source checkpoint, those new Android device checks and the owner's
same-device retest of the next signed candidate remain pending. Existing local
packaging checks and diff validation passed. Do not mark the original device
issue accepted until the installed update is read back there.
