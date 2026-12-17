import { bankLogos } from "./bank-logos.mjs";
import { readPortalPdf } from "./pdf.mjs";
import { drawCard, parseReceipt } from "./receipt.mjs";

const choose = document.querySelector("#choose");
const fileInput = document.querySelector("#file");
const drop = document.querySelector("#drop");
const status = document.querySelector("#status");
const download = document.querySelector("#download");
const empty = document.querySelector("#empty");
const canvas = document.querySelector("#card");
const summary = document.querySelector("#accessible-preview");
let current = 0;
let receipt;

function message(text, isError = false) {
  status.textContent = text;
  status.classList.toggle("error", isError);
}

async function loadLogo(key) {
  const src = bankLogos[key];
  if (!src) return;
  const logo = new Image();
  logo.src = src;
  await logo.decode();
  return logo;
}

async function convert(file) {
  const request = ++current;
  receipt = undefined;
  download.disabled = true;
  canvas.hidden = true;
  empty.hidden = false;
  summary.textContent = "";
  drop.removeAttribute("aria-busy");
  if (!file || !(/\.pdf$/i.test(file.name) || file.type === "application/pdf")) {
    message("Choose a PDF file.", true);
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    message("Choose a receipt PDF smaller than 10 MB.", true);
    return;
  }
  message("Reading receipt…");
  drop.setAttribute("aria-busy", "true");
  try {
    const result = parseReceipt(await readPortalPdf(new Uint8Array(await file.arrayBuffer())));
    const meezanLogo = await loadLogo("meezan").catch(() => {
      throw new Error("The Meezan logo could not be loaded. Reopen the converter and try again.");
    });
    const beneficiaryLogo = result.beneficiaryLogo === "meezan"
      ? meezanLogo : await loadLogo(result.beneficiaryLogo).catch(() => undefined);
    if (request !== current) return;
    drawCard(canvas, result, meezanLogo, beneficiaryLogo);
    receipt = result;
    summary.textContent = `Payment summary. ${result.amount} on ${result.date}.${result.time ? ` Receipt time ${result.time}.` : ""} From ${result.sender}, account ending ${result.senderAccount.slice(-4)}. To ${result.recipient}, account ending ${result.recipientAccount.slice(-4)}.${result.beneficiaryBank ? ` Beneficiary bank: ${result.beneficiaryBank}.` : ""} Receipt number ${result.reference}. ${result.transferType}.`;
    canvas.hidden = false;
    empty.hidden = true;
    download.disabled = false;
    message("Preview ready. Check the details before downloading.");
  } catch (error) {
    if (request !== current) return;
    const userMessage = error.constructor === Error && /^(Choose |Open the converter|The receipt layout|The Meezan logo)/.test(error.message);
    message(userMessage ? error.message : "Could not read this PDF. Try an unlocked receipt downloaded directly from the Meezan portal.", true);
  } finally {
    if (request === current) drop.removeAttribute("aria-busy");
  }
}

choose.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];
  fileInput.value = "";
  if (file) void convert(file);
});
for (const type of ["dragenter", "dragover"]) {
  drop.addEventListener(type, (event) => {
    event.preventDefault();
    drop.classList.add("dragging");
  });
}
drop.addEventListener("dragleave", (event) => {
  if (!drop.contains(event.relatedTarget)) drop.classList.remove("dragging");
});
drop.addEventListener("drop", (event) => {
  event.preventDefault();
  drop.classList.remove("dragging");
  if (event.dataTransfer.files.length === 1) void convert(event.dataTransfer.files[0]);
  else message("Drop one PDF at a time.", true);
});

download.addEventListener("click", () => {
  if (!receipt) return;
  const filename = `Payment-Summary-${receipt.reference.replace(/[^a-z0-9-]/gi, "-")}.png`;
  const request = current;
  canvas.toBlob((blob) => {
    if (request !== current) return;
    if (!blob) {
      message("PNG export failed. Try downloading again.", true);
      return;
    }
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }, "image/png");
});

if (location.protocol === "file:") {
  document.querySelector("#offline").textContent = "Offline mode";
} else if ("serviceWorker" in navigator) {
  const showOfflineReady = () => { document.querySelector("#offline").textContent = "Ready for offline use"; };
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (navigator.serviceWorker.controller) showOfflineReady();
  });
  if (navigator.serviceWorker.controller) showOfflineReady();
  navigator.serviceWorker.register("./sw.js").catch(() => {
    if (!navigator.serviceWorker.controller) document.querySelector("#offline").textContent = "Offline cache unavailable";
  });
}
