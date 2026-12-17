# Meezan Receipt Converter

Drop or choose a single-page Meezan portal E-Transaction Receipt. The converter automatically previews the payment summary and offers a PNG download. It masks both account numbers and runs locally in your browser.

## GitHub Pages

1. Create a new GitHub repository and commit these files to the root of its `main` branch. Keep transaction PDFs and exported PNGs off GitHub.
2. Under **Settings → Pages**, select **Deploy from a branch**, then **main → /(root)**, and save.
3. Open the published page once with an internet connection. Wait for **Ready for offline use** in the header before disconnecting. Use the same browser profile for offline access.

## Local use

Open the separately supplied `Meezan-Receipt-Converter.html` in a recent Chrome, Edge, Safari or Firefox browser. It works offline from the first launch and requires no install. The GitHub Pages source files can also run over a local HTTP server.

## Supported PDFs

This converter reads the Meezan portal layout with Receipt Date, Receipt Number, Product Name, From Account Title, To Account Title, Payment Date and Amount. It supports the one-page text PDF format used in the provided receipt. It flags unsupported layouts, scanned, encrypted and re-saved PDFs. Compare the preview to the original receipt before sharing.

## Bank logos

The converter bundles logos for all 44 banks listed in the State Bank of Pakistan’s September 2026 quarterly compendium, comprising 33 banks in Table 1.16 and 11 microfinance banks in Table 4.8. For MBL-to-MBL transfers it uses the Meezan emblem on both rows. For IBFT it matches the bank name printed in the PDF, including known variants and former names. Other bank names still appear as text. The logo catalogue is bundled in `bank-logos.mjs` for offline use.

Artwork sources include the [Pakistan Banks Association](https://pakistanbanks.org.pk/members/), the [Meezan logo archive](https://companieslogo.com/meezan-bank/logo/), [BankIslami](https://bankislami.com.pk/), [Apna Bank](https://www.apnabank.com.pk/about-us/), [Halan](https://halan.com.pk/company-information/) [LOLC](https://www.lolc.com/index.php/global-conglomerate/pakistan) and [Sindh Microfinance Bank](https://sindhmfb.com/). Bank names were cross-checked with the [State Bank of Pakistan](https://www.sbp.org.pk/assets/document/QC-_Sep-26.pdf).
