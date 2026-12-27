# ANSI Shadow notice

`ansi-shadow.flf` is the figlet font **"ANSI Shadow"**.

- Its header names no author (`Font Author: ?`) and points to the TheDraw (TDF)
  font collection at roysac.com
  (https://web.archive.org/web/20120819044459/http://www.roysac.com/thedrawfonts-tdf.asp),
  from which it was converted with patorjk.com's FIGfont editor.
- It is widely redistributed with figlet.js, pyfiglet and similar packages.
- No explicit licence was found. It is included here as-is, unmodified.

The font has no shape for `+ = | { } \ ~`, quotes and `` ` ``. Those are drawn by
this project (`src/marks.mjs`, MIT) and put in when the font is read; the file is
left as it is.

To use a different font, point `tagline.font` in `banner.config.mjs` at
any `.flf` or `.ttf` file, or at a bundled one: `marquee` is the closest; this one is then not used at all.
