# Tidy Prices

A browser extension that shows every price on every site in the format you choose, and can convert it to your currency.

- **Convert to:** ₹ INR, $ USD, € EUR, £ GBP or ¥ JPY at today's rate (`$1,000` → `≈₹84,500`)
- **Grouping:** Indian `12,34,567`, international `1,234,567`, European `1.234.567,00`, spaced `1 234 567,00` or none
- **Decimals:** only when not `.00`, as the site shows them, always 2, or never (rounded)
- **Short form:** lakh/crore (`₹2.14 L`, `₹15 Cr`) or K/M/B (`$45 K`, `$1.2 M`)
- **Currency:** keep the site's style or switch to the symbol (`₹`) or code (`INR`), placed before or after the number
- **Extras:** round charm prices (`₹999` → `₹1,000`), underline changed prices, turn it off per site
- **Hover** any changed price to see the original, and the rate used when it was converted

Exchange rates come from [Exchange Rate API](https://www.exchangerate-api.com)'s free endpoint, which updates once a day. The extension refreshes them every 6 hours at most and makes no other network requests.

## Install (Chrome / Edge / Brave)

Download the ZIP from the [latest release](https://github.com/aswin1525/tidy-prices/releases/latest) and unzip it, or clone this repo. Then:

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the folder that contains `manifest.json`.
3. Pin Tidy Prices and click its icon to pick your format.

Firefox: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and choose `manifest.json`.

## How it works

- `src/core.js` finds prices (`₹`, `Rs.`, `INR`, `$`, `€`, `£`, `¥` and their codes, before or after the number), reads the number whatever separators the site uses, and formats it with `Intl.NumberFormat`.
- `src/content.js` rewrites prices in page text. It handles prices split across tags (`<span>₹</span><span>2,13,500</span><sup>00</sup>`) by drawing the new price over the old one with CSS, so the site's own elements are never removed. A MutationObserver handles content that loads or changes later, and every change is undone when you switch the extension off.
- `src/background.js` fetches exchange rates and keeps them in `storage.local`.
- `popup/` holds the settings, with a live preview.

## Develop

```
node --test test/core.test.js
node test/serve.js
```

The second command serves a demo shop at http://localhost:5280/test/demo.html. It runs the content script and the real popup side by side, using `test/shim.js` in place of the extension APIs.

## Publishing

- `python store/build-zip.py` builds `dist/tidy-prices-<version>.zip` with only the files the stores need.
- `python store/render.py` redraws the icons, the three 1280×800 screenshots and the promo tiles in `store/images/` (needs Chrome and Pillow).
- `store/LISTING.md` (Chrome) and `store/EDGE.md` (Edge) have the store description, permission reasons and privacy answers, ready to paste.
- The privacy policy is [PRIVACY.md](PRIVACY.md).
- To keep a block of a page untouched, give it the attribute `data-tidyprices-ignore`.

## Known limits (v0.2)

- In ranges like `₹500–1,000`, the second number has no symbol, so it is left alone.
- `1.234` and `1,234` with exactly three digits after the separator are read as thousands.
- Prices inside shadow DOM, canvas or images aren't changed.
- `# Tidy Prices

A browser extension that shows every price on every site in the format you choose, and can convert it to your currency.

- **Convert to:** ₹ INR, $ USD, € EUR, £ GBP or ¥ JPY at today's rate (`$1,000` → `≈₹84,500`)
- **Grouping:** Indian `12,34,567`, international `1,234,567`, European `1.234.567,00`, spaced `1 234 567,00` or none
- **Decimals:** only when not `.00`, as the site shows them, always 2, or never (rounded)
- **Short form:** lakh/crore (`₹2.14 L`, `₹15 Cr`) or K/M/B (`$45 K`, `$1.2 M`)
- **Currency:** keep the site's style or switch to the symbol (`₹`) or code (`INR`), placed before or after the number
- **Extras:** round charm prices (`₹999` → `₹1,000`), underline changed prices, turn it off per site
- **Hover** any changed price to see the original, and the rate used when it was converted

Exchange rates come from [Exchange Rate API](https://www.exchangerate-api.com)'s free endpoint, which updates once a day. The extension refreshes them every 6 hours at most and makes no other network requests.

## Install (Chrome / Edge / Brave)

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose this folder (`C:\samplepgm\extprice`).
3. Pin Tidy Prices and click its icon to pick your format.

Firefox: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and choose `manifest.json`.

## How it works

- `src/core.js` finds prices (`₹`, `Rs.`, `INR`, `$`, `€`, `£`, `¥` and their codes, before or after the number), reads the number whatever separators the site uses, and formats it with `Intl.NumberFormat`.
- `src/content.js` rewrites prices in page text. It handles prices split across tags (`<span>₹</span><span>2,13,500</span><sup>00</sup>`) by drawing the new price over the old one with CSS, so the site's own elements are never removed. A MutationObserver handles content that loads or changes later, and every change is undone when you switch the extension off.
- `src/background.js` fetches exchange rates and keeps them in `storage.local`.
- `popup/` holds the settings, with a live preview.

## Develop

```
node --test test/core.test.js
node test/serve.js
```

The second command serves a demo shop at http://localhost:5280/test/demo.html. It runs the content script and the real popup side by side, using `test/shim.js` in place of the extension APIs.

## Known limits (v0.2)

- In ranges like `₹500–1,000`, the second number has no symbol, so it is left alone.
- `1.234` and `1,234` with exactly three digits after the separator are read as thousands.
- Prices inside shadow DOM, canvas or images aren't changed.
 is read as US dollars, so Canadian or Australian dollar prices convert at the wrong rate.
