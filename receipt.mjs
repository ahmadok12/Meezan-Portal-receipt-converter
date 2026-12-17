const clean = (value) => value.normalize("NFKC").replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim();

function readBand(items, labels) {
  return labels.map((label) => {
    const headers = items.filter((item) => item.text === label);
    if (headers.length !== 1) return;
    const header = headers[0];
    const cells = items.filter((item) =>
      Math.abs(item.x - header.x) <= 2 &&
      header.y - item.y >= 15 && header.y - item.y <= 32
    );
    return cells.length === 1 ? cells[0].text : undefined;
  });
}

const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function readDate(value) {
  const match = /^(\d{1,2})[- ]([A-Z]{3})[- ](\d{4})$/i.exec(value ?? "");
  if (!match) return;
  const [, dayText, shortMonth, year] = match;
  const day = Number(dayText);
  const month = monthNames.findIndex((name) => name.toLowerCase() === shortMonth.toLowerCase());
  if (month < 0 || day < 1 || new Date(Date.UTC(Number(year), month, day)).getUTCMonth() !== month) return;
  return `${day} ${monthNames[month]} ${year}`;
}

function mask(value) {
  const compact = value?.replace(/[\s-]/g, "") ?? "";
  if (!/^(?:\d{6,24}|PK\d{2}[A-Z]{4}[A-Z\d]{12,22})$/i.test(compact)) return;
  return `•••• ${compact.slice(-4)}`;
}

function readAmount(value) {
  const match = /^PKR\s*([\d,]+)(?:\.(\d{2}))?$/i.exec(value ?? "");
  if (!match || !/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(match[1])) return;
  const digits = match[1].replaceAll(",", "");
  if (digits.length > 14 || (BigInt(digits) === 0n && (!match[2] || match[2] === "00"))) return;
  const formatted = BigInt(digits).toLocaleString("en-US");
  return `PKR ${formatted}${match[2] && match[2] !== "00" ? "." + match[2] : ""}`;
}

export function parseReceipt(rawItems) {
  const items = rawItems.map((item) => ({ ...item, text: clean(item.text) }));
  if (!items.some((item) => /^E\s*-\s*Transaction Receipt$/i.test(item.text))) {
    throw new Error("Choose a text-based Meezan portal E-Transaction Receipt PDF.");
  }
  const [receiptDate, reference, transferType] = readBand(items, ["Receipt Date", "Receipt Number", "Product Name"]);
  const [sender, debit, customerRef] = readBand(items, ["From Account Title", "Debit Account", "Customer Reference"]);
  const [recipient, credit] = readBand(items, ["To Account Title", "Account Number / IBAN", "Branch Code"]);
  const [paymentDate, rawAmount] = readBand(items, ["Payment Date", "Amount", "In words"]);
  const date = readDate(paymentDate);
  const amount = readAmount(rawAmount);
  const senderAccount = mask(debit);
  const recipientAccount = mask(credit);
  const validText = (value, max) => value && value.length <= max;
  if (!amount || !date || !senderAccount || !recipientAccount ||
      !validText(sender, 110) || !validText(recipient, 110) ||
      !validText(transferType, 56) || !/^[A-Z0-9][A-Z0-9/-]{4,54}$/i.test(reference ?? "") ||
      !/^[A-Z]+\s+\d{1,2},\s*\d{4}\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s+[AP]M)?$/i.test(receiptDate ?? "")) {
    throw new Error("The receipt layout could not be read reliably. Check that all four detail rows are visible in the original PDF.");
  }
  return { amount, date, sender, senderAccount, recipient, recipientAccount, reference, transferType, customerRef: validText(customerRef, 55) ? customerRef : "" };
}

export function drawCard(canvas, receipt, logo) {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const gold = "#e8be69";
  const ink = "#f6f3ed";
  const muted = "#c1bdb7";
  const font = (size, weight = 400) => { ctx.font = `${weight} ${size}px Arial, sans-serif`; };
  const write = (value, y, size, color, weight = 400, x = 76, max = 928) => {
    font(size, weight);
    while (ctx.measureText(value).width > max && size > 17) font(--size, weight);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, max);
  };
  const rule = (y) => {
    ctx.fillStyle = "#46413a";
    ctx.fillRect(76, y, 928, 2);
  };

  ctx.fillStyle = "#1b1a18";
  ctx.fillRect(0, 0, width, canvas.height);
  ctx.fillStyle = gold;
  ctx.fillRect(76, 75, 50, 5);
  write("Payment Summary", 144, 43, ink, 700);
  const logoScale = 108 / Math.max(logo.naturalWidth, logo.naturalHeight);
  const logoWidth = logo.naturalWidth * logoScale;
  const logoHeight = logo.naturalHeight * logoScale;
  ctx.drawImage(logo, width - 76 - logoWidth, 60 + (108 - logoHeight) / 2, logoWidth, logoHeight);
  write(receipt.amount, 280, 100, gold, 700);
  write(receipt.date, 348, 36, muted);
  rule(395);

  write("FROM ACCOUNT", 471, 25, gold, 700);
  write(receipt.sender, 530, 47, ink, 700);
  write(receipt.senderAccount, 583, 33, muted);

  write("TO ACCOUNT", 670, 25, gold, 700);
  write(receipt.recipient, 729, 47, ink, 700);
  write(receipt.recipientAccount, 782, 33, muted);
  rule(833);

  write("Receipt number", 907, 29, muted);
  write(receipt.reference, 960, 38, ink, 700);
  write(receipt.transferType, 1016, 31, muted);
  if (receipt.customerRef) write(`Customer ref.  ${receipt.customerRef}`, 1066, 30, muted);
  write("Source: Meezan portal PDF", 1156, 27, gold);
}
