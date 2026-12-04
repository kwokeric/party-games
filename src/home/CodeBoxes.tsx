import { useLayoutEffect, useRef, useState } from "react";

// The room code: one single-letter box per letter. Room codes are letters
// only (see CODE_CHARS in party/lobby.ts). Typing a letter fills the box and
// moves on; backspace on an empty box steps back; pasting (or a phone
// keyboard dumping several letters at once) spreads the letters across the
// boxes from the current one.

const lettersOnly = (text: string) => text.toUpperCase().replace(/[^A-Z]/g, "");

export function useCodeBoxes(count: number) {
  const [letters, setLetters] = useState<string[]>(() => Array(count).fill(""));
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  // Focus moves after the new letters are on screen, so the box it lands
  // on selects its current letter (and typing replaces it).
  const pendingFocus = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (pendingFocus.current === null) return;
    boxes.current[pendingFocus.current]?.focus();
    pendingFocus.current = null;
  });

  function focusBox(index: number) {
    boxes.current[index]?.focus();
  }

  function fillFrom(index: number, text: string) {
    const next = [...letters];
    let i = index;
    for (const letter of text) {
      if (i >= count) break;
      next[i++] = letter;
    }
    setLetters(next);
    pendingFocus.current = Math.min(i, count - 1);
  }

  function setLetter(index: number, letter: string) {
    setLetters((prev) => prev.map((l, i) => (i === index ? letter : l)));
  }

  const view = (
    <div className="code-boxes">
      {letters.map((letter, i) => (
        <input
          key={i}
          ref={(el) => {
            boxes.current[i] = el;
          }}
          className={"code-box" + (letter ? " is-filled" : "")}
          type="text"
          inputMode="text"
          autoComplete="off"
          autoCapitalize="characters"
          aria-label={`Code letter ${i + 1}`}
          value={letter}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const typed = lettersOnly(e.target.value);
            if (typed) fillFrom(i, typed);
            else setLetter(i, "");
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && letter === "" && i > 0) {
              e.preventDefault();
              setLetter(i - 1, "");
              pendingFocus.current = i - 1;
            } else if (e.key === "ArrowLeft" && i > 0) {
              e.preventDefault();
              focusBox(i - 1);
            } else if (e.key === "ArrowRight" && i < count - 1) {
              e.preventDefault();
              focusBox(i + 1);
            }
          }}
          onPaste={(e) => {
            e.preventDefault();
            const pasted = lettersOnly(e.clipboardData.getData("text"));
            if (pasted) fillFrom(i, pasted);
          }}
        />
      ))}
    </div>
  );

  return { view, code: letters.join(""), letters, focusBox };
}
