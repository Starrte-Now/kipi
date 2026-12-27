// The three ways the page is laid out. The styles use the same three queries, so change them together.
//   wide    a computer: the words beside what they're about
//   stack   a phone: the words above or below it
//   book    an open foldable, or anything else about as wide as it's tall: the words on the left page, the rest on the right
export type Kind = "wide" | "stack" | "book";
export interface Layout {
  readonly kind: Kind;
  readonly width: number;
  readonly height: number;
  /** The part of the window a scene is drawn in: all of it, or the right page. */
  readonly page: { readonly left: number; readonly width: number };
}

const BOOK = matchMedia(
  "(min-width: 600px) and (max-width: 1100px) and (min-aspect-ratio: 5/6) and (max-aspect-ratio: 4/3)",
);
const NARROW = matchMedia("(max-width: 820px)");

export function layoutOf(width: number, height: number): Layout {
  const kind = BOOK.matches ? "book" : NARROW.matches ? "stack" : "wide";
  const page = kind === "book" ? { left: width / 2, width: width / 2 } : { left: 0, width };
  return { kind, width, height, page };
}
