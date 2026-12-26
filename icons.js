/* Original 16×16 pictograms. Abstract badges are the fallback for other items. */
globalThis.itemIcon = (x) => {
  const icons = {
    knife:
      '<path fill="#daecff" d="M1 13h2V9h2V7h2V5h2v2h2v2H9v2H7v2H5v1H1z"/><path fill="#7bb0db" d="M4 12h2v-2h2V8h2v2H9v1H7v2H5v1H1v-1h3z"/><path fill="#ffc674" d="M8 5h2V4h1V3h1V2h1V1h2v3h-2v2h-2v2h-1V7H9V6H8z"/><path fill="#9a5631" d="M12 3h1v1h-1zM10 5h1v1h-1z"/>',
    choices:
      '<path fill="currentColor" opacity=".55" d="M1 3h1V2h8v1h1v9H1z"/><path fill="#29223e" d="M4 4h11v11H4z"/><path fill="currentColor" d="M5 5h9v9H5z"/><path fill="#573b46" d="M8 7h4v3h-2v1H9V9h2V8H8zm1 5h1v1H9z"/><path fill="white" d="M2 3h5v1H2zM5 5h3v1H5z"/>',
    dice: '<path fill="#ac3c64" d="M3 2h10v1h1v10h-1v1H3v-1H2V3h1z"/><path fill="#ff7491" d="M2 3h10v9H2zM3 2h8v1H3z"/><path fill="#fff6de" d="M4 4h2v2H4zm5 0h2v2H9zM4 9h2v2H4zm5 0h2v2H9zM7 7h1v1H7z"/>',
    beam: '<path fill="#c63d71" d="M1 6h3V4h3v1h3V4h4v1h1v6h-4v-1H8v1H5v1H3v-2H1z"/><path fill="#ff8296" d="M2 7h5V6h3v1h4v2H7v1H3V9H2z"/><path fill="#ffeccc" d="M1 2h2v2H1zm11 10h2v2h-2zM4 7h5v1H4z"/>',
    heart:
      '<path fill="#f4789f" d="M1 5h2V3h4v2h2V3h4v2h2v4h-2v2h-2v2H9v2H7v-2H5v-2H3V9H1z"/><path fill="#ffe99a" d="M3 1h10v1H3zm1 4h2v2H4zm7 0h2v2h-2z"/>',
    book: '<path fill="#d8874c" d="M2 3h1V2h10v12H3v-1H2z"/><path fill="#99526b" d="M3 3h2v8H3z"/><path fill="#ffe09a" d="M8 4h2v6H8zM6 6h6v2H6zM3 12h9v1H3z"/>',
    coin: '<path fill="#c68138" d="M2 4h2V2h8v2h2v8h-2v2H4v-2H2z"/><path fill="#ffd05f" d="M3 4h2V3h6v1h2v6h-2v2H5v-2H3z"/><path fill="#9a5930" d="M7 5h2v6H7z"/><path fill="#fff9cc" d="M4 5h2v2H4z"/>',
    mushroom:
      '<path fill="#edd6ad" d="M6 8h4v4h2v2H4v-2h2z"/><path fill="#f27973" d="M1 6h2V4h2V2h6v2h2v2h2v4H1z"/><path fill="white" d="M5 4h2v2H5zM3 7h2v2H3zm7-2h2v2h-2z"/>',
    charm:
      '<path fill="currentColor" d="M6 1h4v1h2v4h-2v2h2v2h2v2h-2v2h-2v1H6v-1H4v-2H2v-2h2V8h2V6H4V2h2z"/><path fill="#33284d" d="M6 2h4v3H6zM7 8h2v1h1v2H9v1H7v-1H6V9h1z"/>',
    gem: '<path fill="currentColor" d="M3 2h10v2h2v5h-2v2h-2v2H9v2H7v-2H5v-2H3V9H1V4h2z"/><path fill="#2c1a50" opacity=".38" d="M1 7h14v2h-2v2h-2v2H9v2H7v-2H5v-2H3V9H1z"/><path fill="#fff" opacity=".7" d="M4 3h4v1H6v2H4zM7 7h2v5H7z"/>',
  };
  const type =
    { c114: "knife", c414: "choices", c249: "choices", c118: "beam", c182: "heart", t1: "coin" }[x.key] ||
    (x.zh.includes("骰")
      ? "dice"
      : x.zh.includes("蘑菇")
        ? "mushroom"
        : x.zh.includes("书") || x.zh === "圣经"
          ? "book"
          : x.zh.includes("硬币")
            ? "coin"
            : x.key[0] === "t"
              ? "charm"
              : "gem");
  const color =
    { c414: "#ffc852", c249: "#f2f6ff" }[x.key] ||
    ["#a48aff", "#7ac2ed", "#f3a2d1", "#f9bc69", "#7fdfb8"][x.id % 5];
  return (
    '<svg class="badge" width="28" height="28" aria-hidden="true" viewBox="0 0 16 16" shape-rendering="crispEdges" color="' +
    color +
    '">' +
    icons[type] +
    "</svg>"
  );
};
