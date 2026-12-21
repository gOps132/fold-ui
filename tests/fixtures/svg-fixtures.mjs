/**
 * Original SVG fixtures for golden IoU, hinge continuity, and Playwright tests.
 * All shapes are original generic geometry (no trademarked logos).
 */
export const SVG_FIXTURES = {
  circle: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <circle cx="50" cy="50" r="42" fill="#2b5b84"/>
</svg>`,

  heart: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <path fill="#c83745" d="M50 88 C50 88 10 62 10 34 C10 18 22 8 36 8 C44 8 48 13 50 18 C52 13 56 8 64 8 C78 8 90 18 90 34 C90 62 50 88 50 88 Z"/>
</svg>`,

  "star-evenodd": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <path fill="#d48c28" fill-rule="evenodd" d="M50 4 L61.8 33.8 L93.7 35.8 L69 56.2 L77 87.2 L50 70 L23 87.2 L31 56.2 L6.3 35.8 L38.2 33.8 Z M50 37 A13 13 0 1 1 50 63 A13 13 0 1 1 50 37 Z"/>
</svg>`,

  "letter-a": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <path fill="#1f2937" d="M24 31 C31 20 42 15 54 15 C71 15 80 25 80 42 L80 85 L65 85 L65 77 C59 83 51 87 41 87 C26 87 16 78 16 65 C16 51 27 44 45 43 L64 42 L64 39 C64 31 59 27 50 27 C42 27 36 31 33 37 Z M64 53 L47 54 C36 55 31 59 31 65 C31 71 36 75 44 75 C55 75 64 68 64 58 Z"/>
</svg>`,

  apple: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <path fill="#b83232" d="M50 28 C41 21 27 22 19 32 C10 43 11 63 20 77 C27 88 36 93 44 91 C47 90 48 89 50 89 C52 89 53 90 56 91 C64 93 74 88 81 76 C84 71 86 67 87 63 C78 60 73 53 73 45 C73 37 78 31 85 28 C78 21 63 20 50 28 Z"/>
  <path fill="#3b7a42" d="M52 24 C52 14 59 7 70 6 C71 16 63 24 52 24 Z"/>
</svg>`,

  "multi-subpath-icon": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <path fill="#2d4059" fill-rule="evenodd" d="M34 18 L66 18 L72 28 L86 28 C91 28 94 31 94 36 L94 78 C94 83 91 86 86 86 L14 86 C9 86 6 83 6 78 L6 36 C6 31 9 28 14 28 L28 28 Z M50 39 A18 18 0 1 1 50 75 A18 18 0 1 1 50 39 Z M50 47 A10 10 0 1 1 50 67 A10 10 0 1 1 50 47 Z"/>
  <circle cx="80" cy="40" r="4" fill="#ea5455"/>
</svg>`,
};
