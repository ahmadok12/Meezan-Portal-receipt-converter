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

The circular Meezan Bank emblem is bundled as `meezan-bank-logo.png` and cached for offline use. [Logo source](https://companieslogo.com/meezan-bank/logo/).

For MBL-to-MBL transfers, the Meezan emblem appears beside both accounts. For IBFT, the beneficiary bank comes from the portal PDF’s Bank Name field. The bundled [BankIslami logo](https://bankislami.com.pk/) appears only for BankIslami. Other IBFT bank names appear as text.
