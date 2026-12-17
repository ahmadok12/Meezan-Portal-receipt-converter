const pdfEncoding = new TextDecoder("windows-1252");

function invalidPdf() {
  return new Error("Choose a single-page, text-based Meezan portal PDF downloaded directly from the bank.");
}

// The Meezan portal exports a classic PDF with one page and a Flate-compressed
// content stream. Read the active objects from its cross-reference table.
function receiptStream(bytes) {
  const pdf = pdfEncoding.decode(bytes);
  const trailerOffset = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(pdf);
  if (!pdf.startsWith("%PDF-") || !trailerOffset) throw invalidPdf();
  const table = pdf.slice(Number(trailerOffset[1]));
  const trailer = /\btrailer\s*<<([\s\S]*?)>>/.exec(table);
  if (!table.startsWith("xref") || !trailer || /\/(?:Encrypt|Prev|XRefStm)\b/.test(trailer[1])) throw invalidPdf();
  const lines = table.slice(4, trailer.index).trim().split(/\r\n|\n|\r/);
  const objects = new Map();
  for (let i = 0; i < lines.length;) {
    const section = /^(\d+)\s+(\d+)\s*$/.exec(lines[i++].trim());
    if (!section) throw invalidPdf();
    const first = Number(section[1]);
    const count = Number(section[2]);
    if (count > lines.length - i) throw invalidPdf();
    for (let n = 0; n < count; n++) {
      const entry = /^(\d{10})\s+(\d{5})\s+([nf])\s*$/.exec(lines[i++].trim());
      if (!entry) throw invalidPdf();
      if (entry[3] === "n") objects.set(`${first + n} ${Number(entry[2])}`, Number(entry[1]));
    }
  }
  const offsets = [...new Set([...objects.values(), Number(trailerOffset[1])])].sort((a, b) => a - b);
  const ends = new Map(offsets.map((offset, index) => [offset, offsets[index + 1]]));
  const object = (reference) => {
    const offset = objects.get(reference);
    const end = ends.get(offset);
    if (offset === undefined || end === undefined) throw invalidPdf();
    const text = pdf.slice(offset, end);
    if (!text.startsWith(reference + " obj")) throw invalidPdf();
    return { text, offset };
  };
  const getRef = (text, name) => {
    const match = new RegExp(`/${name}\\s+(\\d+)\\s+(\\d+)\\s+R\\b`).exec(text);
    if (!match) throw invalidPdf();
    return `${match[1]} ${match[2]}`;
  };
  const catalog = object(getRef(trailer[1], "Root")).text;
  const pages = object(getRef(catalog, "Pages")).text;
  const kid = /\/Kids\s*\[\s*(\d+)\s+(\d+)\s+R\s*\]/.exec(pages);
  if (!kid || !/\/Count\s+1\b/.test(pages)) throw invalidPdf();
  const page = object(`${kid[1]} ${kid[2]}`).text;
  if (!/\/Type\s*\/Page\b/.test(page)) throw invalidPdf();
  const content = object(getRef(page, "Contents"));
  const stream = /\bstream(?:\r\n|\r|\n)/.exec(content.text);
  if (!stream) throw invalidPdf();
  const dictionary = content.text.slice(0, stream.index);
  const size = Number(/\/Length\s+(\d+)\s*(?=\/|>>)/.exec(dictionary)?.[1]);
  const start = stream.index + stream[0].length;
  if (!size || size > 1024 * 1024 ||
      !/^\s*endstream\s+endobj\b/.test(content.text.slice(start + size))) throw invalidPdf();
  if (/\/Filter\b/.test(dictionary) && !/\/Filter\s+\/FlateDecode\b/.test(dictionary)) throw invalidPdf();
  const data = bytes.subarray(content.offset + start, content.offset + start + size);
  return { data, compressed: /\/FlateDecode\b/.test(dictionary) };
}

async function unpack(data) {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  const parts = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 512 * 1024) {
      await reader.cancel();
      throw invalidPdf();
    }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

function decodeLiteral(literal) {
  return literal.replace(/\\([0-7]{1,3}|\r\n|[\s\S])/g, (_, escaped) => {
    if (/^[0-7]/.test(escaped)) return pdfEncoding.decode(Uint8Array.of(parseInt(escaped, 8) & 255));
    if (/^[\r\n]/.test(escaped)) return "";
    return ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" })[escaped] ?? escaped;
  });
}

export async function readPortalPdf(bytes) {
  if (typeof DecompressionStream === "undefined") throw new Error("Open the converter in a recent browser.");
  const { data, compressed } = receiptStream(bytes);
  const content = pdfEncoding.decode(compressed ? await unpack(data) : data);
  const items = [];
  const textCell = /(-?[\d.]+)\s+(-?[\d.]+)\s+Td\s+\(((?:[^()\\]|\\[\s\S])*)\)\s*Tj/g;
  for (const [, x, y, literal] of content.matchAll(textCell)) {
    const value = decodeLiteral(literal);
    if (value.length > 512 || items.length >= 180 || !Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) throw invalidPdf();
    items.push({ text: value, x: Number(x), y: Number(y) });
  }
  return items;
}
