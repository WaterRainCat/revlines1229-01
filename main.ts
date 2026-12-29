// Reverse the lines of a file, byte for byte.
//
// A line ends at LF (0x0A) only. CR and every other byte belong to the
// line they sit in and are written back exactly as read. A trailing LF
// ends the last line and does not create an extra empty line; a last
// line without an LF is still a line and gains one in the output.
// Empty input produces empty output.
//
// The whole file is handled as raw bytes (Buffer), never decoded as
// text, so a BOM, NULs, control characters and multibyte characters
// all survive untouched, and no character can be split in two.
//
// Two ways in:
//   node main.ts <path>   read that file, write the answer to stdout
//   node main.ts          grader mode: read the single <id>.in in
//                         MAKEFUN_INPUT_DIR (default /input) and write
//                         MAKEFUN_OUTPUT_DIR (default /output)/<id>.out
import { readFileSync, writeFileSync, readdirSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";

const LF = 0x0a;

// Build the reversed answer in one preallocated Buffer. Line starts are
// collected in a single forward scan, then lines are copied from last
// to first, each followed by LF. Copying is linear in the file size
// however many lines there are (up to 1,000,000), and the answer is at
// most one byte longer than the input (the LF a final line may gain).
function reverseLines(data) {
  if (data.length === 0) return data;
  const starts = [0];
  for (let i = 0; i < data.length; i++) {
    if (data[i] === LF && i + 1 < data.length) starts.push(i + 1);
  }
  const endsWithLf = data[data.length - 1] === LF;
  // Invariant: the loop below writes every byte of `out` exactly once
  // (pos === out.length at the end), so allocUnsafe leaks nothing.
  const out = Buffer.allocUnsafe(endsWithLf ? data.length : data.length + 1);
  let pos = 0;
  for (let k = starts.length - 1; k >= 0; k--) {
    const start = starts[k];
    // The line runs to just before its LF, or to the end of the file
    // for a final line that has none.
    let end;
    if (k + 1 < starts.length) end = starts[k + 1] - 1;
    else end = endsWithLf ? data.length - 1 : data.length;
    data.copy(out, pos, start, end);
    pos += end - start;
    out[pos++] = LF;
  }
  return out;
}

if (process.argv.length > 2) {
  // No process.exit() after this: the event loop drains the stdout
  // write queue before the program ends, however large the answer.
  process.stdout.write(reverseLines(readFileSync(process.argv[2])));
} else {
  const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  // The one regular file named <id>.in (statSync follows symlinks).
  const names = readdirSync(inDir).filter((n) => {
    if (!n.endsWith(".in")) return false;
    try {
      return statSync(join(inDir, n)).isFile();
    } catch {
      return false;
    }
  });
  if (names.length !== 1) {
    throw new Error(`expected exactly one .in file, got ${names.length}`);
  }
  const id = names[0].slice(0, -3);
  const answer = reverseLines(readFileSync(join(inDir, names[0])));
  mkdirSync(outDir, { recursive: true });
  // Synchronous write: the answer is on disk before the program ends,
  // and nothing is printed to stdout in grader mode.
  writeFileSync(join(outDir, id + ".out"), answer);
}
