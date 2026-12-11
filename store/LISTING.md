# Chrome Web Store listing: text to paste

## Store listing tab

**Name:** Tidy Prices

**Summary** (comes from the manifest, max 132 characters):
Shows prices on any site in your format (lakh/crore, K/M, decimals, symbols) and can convert them to your currency.

**Category:** Shopping

**Language:** English

**Description:**

```
Every site writes prices its own way: ₹213500.00, Rs.1,29,999, $1,234,567.89, 1.299,00 €. Tidy Prices rewrites them all in the one format you find easiest to read.

WHAT IT DOES
• Grouping: Indian (12,34,567), international (1,234,567), European (1.234.567,00), spaced (1 234 567) or none
• Decimals: only when they matter, as the site shows, always two, or rounded off
• Short form: lakh and crore (₹2.14 L, ₹1.25 Cr) or K / M / B ($45 K, $1.2 M)
• Convert to your currency: see $, €, £ and ¥ prices in ₹ (or any of the five) at today's exchange rate
• Currency style: ₹ or INR, before or after the number
• Round charm prices: ₹999 → ₹1,000, $19.99 → $20
• Hover any changed price to see the original, and the rate used for conversions
• Turn it off for any site with one click

HOW IT WORKS
Tidy Prices finds prices in the page text, including prices split across several tags like on big shopping sites, and redraws them in your format. It keeps up with pages that load or update prices as you scroll. Switch it off and every price goes back exactly as it was.

PRIVATE BY DESIGN
• No account, no analytics, no tracking
• Pages are read only inside your browser and never sent anywhere
• The only network request downloads public exchange rates (Exchange Rate API), at most every 6 hours

Open source: https://github.com/aswin1525/tidy-prices
```

**Graphics:**
- Store icon (128×128): `icons/icon-128.png`
- Screenshots (1280×800): `store/images/screenshot-1.png`, `screenshot-2.png`, `screenshot-3.png`
- Small promo tile (440×280): `store/images/promo-440x280.png`
- Marquee promo tile (1400×560, optional): `store/images/marquee-1400x560.png`

**Homepage URL:** https://github.com/aswin1525/tidy-prices
**Support URL:** https://github.com/aswin1525/tidy-prices/issues

## Privacy practices tab

**Single purpose:**
Tidy Prices changes how prices are displayed on web pages: it reformats them to the number format the user picks and can convert them to the user's chosen currency.

**Permission justifications:**
- **storage:** Saves the user's format settings and the cached exchange rates.
- **alarms:** Refreshes the exchange rates every few hours so conversions stay current.
- **activeTab:** Lets the popup show the current site's name so the user can turn the extension off for that site.
- **Host permission (open.er-api.com):** Downloads public exchange rates for currency conversion. No user data is sent.
- **Content script on all sites:** Prices appear on any shopping or listing site, so the extension must be able to read and reformat price text on every page. Page content never leaves the browser.

**Remote code:** No, I am not using remote code.

**Data usage:** Leave every data type unticked (the extension collects none), then tick all three certifications:
- I do not sell or transfer user data to third parties, apart from the approved use cases
- I do not use or transfer user data for purposes unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** https://github.com/aswin1525/tidy-prices/blob/main/PRIVACY.md

## Distribution tab

**Visibility:** Public. **Regions:** All regions.
