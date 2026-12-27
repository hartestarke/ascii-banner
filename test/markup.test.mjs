// The check of a plugin's markup: what a browser would refuse to show, and nothing else.
import assert from "node:assert/strict";
import { test } from "node:test";
import { malformed } from "../src/markup.mjs";

test("markup that stands", () => {
  for (const ok of [
    "", "text", "a &amp; b &#38; &#x26; &lt;", `<g class="a"><text x='1'>a &gt; b</text><rect/></g>`, "<g\n  id = \"a\" ></g >", "<!-- a & <b> --><g/>", "<![CDATA[a & <b>]]>",
    `<a href="#x" aria-label="a > b"/>`, `<text xml:space="preserve"> a</text>`, `<g xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="#a"/></g>`, ".a > .b{fill:#fff}", "<text>undefined is not NaN</text>",
  ]) assert.equal(malformed(ok), null, ok);
});

test("markup that does not, and why", () => {
  for (const [wrong, why] of [
    ["R & D", /^a bare & at "& D"; write it &amp;$/], ["&nbsp;", /^a bare &/], [".a{&:hover{fill:red}}", /^a bare &/],
    ["<g><text>a</text>", /^<g> that is not closed$/], ["<g><text></g>", /^<\/g> where <text> is still open$/], ["</g>", /^<\/g> that closes nothing$/],
    ["a < b", /^no whole tag at "< b"/], ["<g class=a>", /^no whole tag/], ["<g hidden>", /^no whole tag/], ['<g class="a"id="b">', /^no whole tag/],
    ['<g id="a" id="b"/>', /^id given twice/], ['<use xlink:href="#a"/>', /^xlink:href .* not declared; write it href$/], ['<text x="NaN">a</text>', /^undefined or NaN in "<text x=/],
  ]) assert.match(malformed(wrong) ?? "nothing", why, wrong);
});
