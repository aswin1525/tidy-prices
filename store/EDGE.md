# Microsoft Edge Add-ons: what to fill in

Dashboard: https://partner.microsoft.com/dashboard/microsoftedge/overview
Registering as an Edge developer is free.

## 1. Packages
Upload `dist/tidy-prices-<version>.zip` (build it with `python store/build-zip.py`).

## 2. Availability
- **Visibility:** Public
- **Markets:** All markets

## 3. Properties
- **Category:** Shopping
- **Privacy policy requirements:** "No, my extension does not access, collect or transmit personal information" is accurate, but add the URL anyway:
  https://github.com/aswin1525/tidy-prices/blob/main/PRIVACY.md
- **Website URL:** https://github.com/aswin1525/tidy-prices
- **Support contact:** https://github.com/aswin1525/tidy-prices/issues
- **Mature content:** No

## 4. Store listings (English)

**Description** (250 characters minimum):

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

**Short description:**
Shows prices on any site in your format (lakh/crore, K/M, decimals, symbols) and can convert them to your currency.

**Extension store logo (300×300):** `store/images/logo-300.png`
**Small promotional tile (440×280):** `store/images/promo-440x280.png`
**Screenshots (1280×800):** `store/images/screenshot-1.png`, `screenshot-2.png`, `screenshot-3.png`
**Large promotional tile (1400×560):** `store/images/marquee-1400x560.png`

**Search terms** (up to 7):
price format · lakh crore · currency converter · rupee · number format · shopping · price converter

## 5. Notes for certification

```
No account or login is needed. To test: open any shopping site (for example a product page showing prices in $ or ₹), click the Tidy Prices toolbar icon, and change "Grouping", "Short form" or "Convert to". Prices on the page update straight away; hover one to see the original. The only network request is to https://open.er-api.com for public exchange rates. Source code: https://github.com/aswin1525/tidy-prices
```
