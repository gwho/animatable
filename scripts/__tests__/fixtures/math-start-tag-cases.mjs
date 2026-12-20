// Cases for hasMathStartTag (scripts/validate-mathml.mjs). `math` is the answer of a
// browser's own HTML parser: does the page, loaded in a tab with scripting enabled,
// contain a <math> element (counting template contents)? The unit test checks the
// tokenizer against these answers; scripts/math-tag-browser-check.mjs checks the
// answers themselves against Chromium, so neither can drift from the browser.

export const MATH_START_TAG_CASES = [
  // Plain cases.
  { why: 'plain', html: '<p>x</p><math><mi>x</mi></math>', math: true },
  { why: 'with attributes', html: '<math display="block"><mi>x</mi></math>', math: true },
  { why: 'upper case', html: '<MATH><mi>x</mi></MATH>', math: true },
  { why: 'no maths', html: '<p>no maths</p>', math: false },
  { why: 'an end tag only', html: '</math>', math: false },
  { why: 'a longer tag name', html: '<math-x></math-x>', math: false },

  // Comments.
  { why: 'inside a comment', html: '<!-- <math><mi>x</mi></math> -->', math: false },
  { why: 'an unterminated comment', html: '<!-- <math>', math: false },
  { why: 'abbreviated comment <!--> before MathML', html: '<!--><math><mi>x</mi></math>', math: true },
  { why: 'abbreviated comment <!---> before MathML', html: '<!---><math><mi>x</mi></math>', math: true },
  { why: 'comment closed by --!>', html: '<!-- note --!><math><mi>x</mi></math>', math: true },
  { why: 'text that touches a removed comment', html: 'a<!-- x --><math><mi>x</mi></math>', math: true },
  { why: 'bogus comment <?…> before MathML', html: '<?php x ?><math><mi>x</mi></math>', math: true },

  // Attributes.
  { why: 'inside an attribute value', html: '<p title="<math>">x</p>', math: false },
  { why: 'inside a single-quoted attribute', html: "<p data-x='<math>'>x</p>", math: false },
  { why: 'a quote inside an unquoted value does not open a value', html: '<p x=a"b><math><mi>x</mi></math>', math: true },
  { why: 'a quote in an attribute name does not open a value', html: '<p a"b><math><mi>x</mi></math>', math: true },
  { why: 'an end tag whose quoted attribute holds ">" and <math>', html: '<p>x</p title="><math>">', math: false },

  // Raw text: script.
  { why: 'inside a script string', html: '<script>const s = "<math>";</script>', math: false },
  { why: '"<!--" inside a script string, then real MathML', html: '<script>const marker = "<!--";</script><math><mi>x</mi></math>', math: true },
  { why: '</scripture> does not end a script', html: '<script>const s = "</scripture><math>";</script>', math: false },
  { why: '</scripts> does not end a script', html: '<script>const s = "</scripts><math>";</script>', math: false },
  { why: '</script-x> does not end a script', html: '<script>const s = "</script-x><math>";</script>', math: false },
  { why: '</script> ends a script, then real MathML', html: '<script>const s = 1;</script><math><mi>x</mi></math>', math: true },
  { why: '</SCRIPT> in capitals ends a script', html: '<script>const s = 1;</SCRIPT><math><mi>x</mi></math>', math: true },
  { why: '</script followed by a space ends a script', html: '<script>const s = 1;</script ><math><mi>x</mi></math>', math: true },
  { why: '</script followed by a tab ends a script', html: '<script>const s = 1;</script\t><math><mi>x</mi></math>', math: true },
  { why: '</script followed by a newline ends a script', html: '<script>const s = 1;</script\n><math><mi>x</mi></math>', math: true },
  { why: '</script/> ends a script', html: '<script>const s = 1;</script/><math><mi>x</mi></math>', math: true },
  { why: '</script at the end of input does not end a script', html: '<script>const s = "<math>";</script', math: false },
  { why: 'a script escaped by <!-- still ends at </script>', html: '<script><!-- x </script><math><mi>x</mi></math>', math: true },
  { why: 'a double-escaped </script> does not end the script', html: '<script><!--<script></script><math>--></script>', math: false },
  { why: '--> leaves the escape, then </script> ends the script', html: '<script><!--<script>x</script>--></script><math><mi>x</mi></math>', math: true },
  { why: '<scripts> inside an escape is not a double escape', html: '<script><!--<scripts></script><math><mi>x</mi></math>', math: true },

  // Raw text: style.
  { why: 'inside a style block', html: '<style>/* <math> */</style>', math: false },
  { why: '</styles> does not end a style block', html: '<style>/* </styles><math> */</style>', math: false },
  { why: '</style-x> does not end a style block', html: '<style>/* </style-x><math> */</style>', math: false },
  { why: '</style> ends a style block, then real MathML', html: '<style>p {}</style><math><mi>x</mi></math>', math: true },
  { why: '</STYLE > ends a style block', html: '<style>p {}</STYLE ><math><mi>x</mi></math>', math: true },

  // RCDATA and the other raw-text elements.
  { why: 'inside a textarea', html: '<textarea><math></math></textarea>', math: false },
  { why: '</textareas> does not end a textarea', html: '<textarea></textareas><math></textarea>', math: false },
  { why: 'inside the title', html: '<title><math></title>', math: false },
  { why: '</titles> does not end the title', html: '<title></titles><math></title>', math: false },
  { why: 'inside xmp', html: '<xmp><math></xmp>', math: false },
  { why: 'inside iframe (fallback text)', html: '<iframe><math></iframe>', math: false },
  { why: 'inside noembed', html: '<noembed><math></noembed>', math: false },
  { why: 'inside noframes', html: '<noframes><math></noframes>', math: false },
  { why: 'inside noscript (scripting enabled)', html: '<noscript><math></noscript>', math: false },
  { why: 'after plaintext everything is text', html: '<plaintext><math>', math: false },
  { why: 'after </xmp> real MathML', html: '<xmp>a</xmp><math><mi>x</mi></math>', math: true },

  // Elements that are not raw text.
  { why: 'inside a template (template contents count)', html: '<template><math><mi>x</mi></math></template>', math: true },
  { why: 'inside a div', html: '<div><math><mi>x</mi></math></div>', math: true },
];

// Review of #108: `</scripture>` was taken for `</script>`. For every raw-text and
// RCDATA element, a false closing-tag prefix (`</scriptxxx`) must not end it, and a
// real end tag (own name + whitespace, `/` or `>`, any case) must.
export const RAW_TEXT_ELEMENTS = ['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript'];

export function closingTagPrefixCases() {
  const cases = [];
  for (const el of RAW_TEXT_ELEMENTS) {
    for (const suffix of ['ure', 's', '-x', '_', '1']) {
      cases.push({ why: `</${el}${suffix}> does not end <${el}>`, html: `<${el}></${el}${suffix}><math></math></${el}>`, math: false });
    }
    for (const close of ['>', ' >', '\t>', '\n>', '\f>', '/>', ' x="1">']) {
      cases.push({ why: `</${el.toUpperCase()}${JSON.stringify(close).slice(1, -1)} ends <${el}>`, html: `<${el}>a</${el.toUpperCase()}${close}<math><mi>x</mi></math>`, math: true });
    }
  }
  return cases;
}
