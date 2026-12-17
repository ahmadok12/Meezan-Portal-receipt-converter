import { lookupBankLogo } from "./bank-logos.mjs";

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

function receiptTime(receiptDate, paymentDate) {
  const match = /^(\w+)\s+(\d{1,2}),\s*(\d{4})\s+(\d{1,2}):(\d{2})(?::\d{2})?(?:\s+([AP]M))?$/i.exec(receiptDate ?? "");
  if (!match) return "";
  const [, month, day, year, hours, minutes, meridiem] = match;
  if (readDate(`${day}-${month.slice(0, 3)}-${year}`) !== paymentDate) return "";
  const hour = Number(hours);
  if (Number(minutes) > 59 || (meridiem ? hour < 1 || hour > 12 : hour > 23)) return "";
  return `${hour % 12 || 12}:${minutes} ${meridiem?.toUpperCase() ?? (hour < 12 ? "AM" : "PM")}`;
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
  const [bankName] = /\bIBFT\b/i.test(transferType) ? readBand(items, ["Bank Name"]) : [];
  const beneficiaryBank = validText(bankName, 120) ? bankName : "";
  const beneficiaryLogo = /^MBLTOMBL(?:TRANSFER)?$/.test(transferType.toUpperCase().replace(/[^A-Z]/g, ""))
    ? "meezan"
    : lookupBankLogo(beneficiaryBank);
  return {
    beneficiaryBank, beneficiaryLogo, amount, date, time: receiptTime(receiptDate, date),
    sender, senderAccount, recipient, recipientAccount, reference, transferType,
    customerRef: validText(customerRef, 55) ? customerRef : ""
  };
}

export function drawCard(canvas, receipt, senderLogo, beneficiaryLogo) {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const center = width / 2;
  const gold = "#e4bd78";
  const ink = "#f7f4ee";
  const muted = "#cbc5bc";
  const bodyInset = 106;
  const bodyWidth = width - 2 * bodyInset;
  const accountX = 251;
  const accountWidth = width - bodyInset - accountX;

  const write = (value, x, y, size, color, weight, max, align = "left") => {
    const font = () => { ctx.font = `${weight} ${size}px Arial, sans-serif`; };
    font();
    while (ctx.measureText(value).width > max && size > 25) {
      size -= 1;
      font();
    }
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, max);
  };

  const centered = (value, y, size, color, weight = 400, max = bodyWidth) =>
    write(value, center, y, size, color, weight, max, "center");

  const rectangle = (x, y, w, h, radius, color) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = color;
    ctx.fill();
  };

  const line = (y) => {
    ctx.fillStyle = "#51483b";
    ctx.fillRect(bodyInset, y, bodyWidth, 2);
  };

  ctx.fillStyle = "#1e1d1b";
  ctx.fillRect(0, 0, width, canvas.height);
  rectangle(38, 110, width - 76, canvas.height - 148, 36, "#2b2925");

  // The document symbol identifies this as a summary rather than a status screen.
  rectangle(center - 57, 54, 114, 114, 30, "#3c3223");
  ctx.beginPath();
  ctx.roundRect(center - 22, 79, 44, 62, 7);
  ctx.moveTo(center - 12, 101);
  ctx.lineTo(center + 12, 101);
  ctx.moveTo(center - 12, 118);
  ctx.lineTo(center + 8, 118);
  ctx.strokeStyle = gold;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.stroke();

  centered("Payment Summary", 250, 52, ink, 700);
  rectangle(79, 302, width - 158, 161, 23, "#1c1b19");
  centered(receipt.amount, 406, 76, gold, 700, width - 228);
  centered(receipt.date, 539, 38, ink, 700);
  if (receipt.time) centered(`Receipt time  ·  ${receipt.time}`, 587, 29, muted);
  line(631);

  const drawLogo = (logo, y, backed = false) => {
    const landscape = logo.naturalWidth > logo.naturalHeight * 1.45;
    const maxWidth = backed && !landscape ? 86 : 110;
    const maxHeight = backed && !landscape ? 86 : 110;
    const scale = Math.min(maxWidth / logo.naturalWidth, maxHeight / logo.naturalHeight);
    const logoWidth = logo.naturalWidth * scale;
    const logoHeight = logo.naturalHeight * scale;
    if (backed) {
      const background = receipt.beneficiaryLogo === "halan" ? "#192e44" : "#f4f4f4";
      const plateHeight = landscape ? Math.max(48, logoHeight + 18) : 104;
      rectangle(bodyInset - 9, y + (110 - plateHeight) / 2, 128, plateHeight, 13, background);
    }
    ctx.drawImage(logo, bodyInset + (110 - logoWidth) / 2, y + (110 - logoHeight) / 2, logoWidth, logoHeight);
  };
  drawLogo(senderLogo, 670);
  if (beneficiaryLogo) drawLogo(beneficiaryLogo, 827, receipt.beneficiaryLogo !== "meezan");

  const account = (label, name, number, y) => {
    write(label, accountX, y, 29, muted, 400, accountWidth);
    write(name, accountX, y + 51, 42, ink, 700, accountWidth);
    write(number, accountX, y + 98, 32, ink, 400, accountWidth);
  };
  account("From account", receipt.sender, receipt.senderAccount, 694);
  account("To account", receipt.recipient, receipt.recipientAccount, 858);
  if (receipt.beneficiaryBank) write(receipt.beneficiaryBank, accountX, 994, 28, gold, 700, accountWidth);
  line(1024);

  centered(`Receipt no.  ·  ${receipt.reference}`, 1078, 32, ink, 700);
  centered(`Transaction type  ·  ${receipt.transferType}`, 1133, 30, muted);
  if (receipt.customerRef) centered(`Customer ref.  ·  ${receipt.customerRef}`, 1187, 29, muted);
  centered("Source: Meezan portal PDF", 1299, 27, gold);
}
