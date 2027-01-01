# PriceBridge — Is it cheaper to buy it abroad?

**Live site: https://pricebridge.co.in**

Compares iPhone, iPad, Mac (laptops and desktops), Apple Watch, AirPods, Apple accessories, Galaxy phones and earbuds, camera (Sony, Nikon, GoPro, DJI, Insta360), travel gear, smart TV and headphone prices in **India** against the **US, Dubai (UAE), Singapore, the UK, Thailand, Australia, New Zealand, Canada, Japan, France, Germany, Italy, Spain, Hong Kong, Malaysia, Vietnam, South Korea and Saudi Arabia** (plus Qatar and Oman for gold and silver) — with GST, VAT, US sales tax, tourist tax refunds, live exchange rates and Indian customs duty.

## Features
- **19 countries, live prices** (21 on the gold and silver pages), picked from region tabs — Middle East, Asia, Europe, Americas, Oceania — read from the official Apple, Samsung, LG and Sony stores every 6 hours, with "Live · checked X ago" badges and links to the source pages
- **🌍 Cheapest mode** — every product shows the cheapest country automatically; the detail view ranks every country
- **Full tax breakdown** — US sales tax by state; Canadian GST/HST by province; VAT/GST included abroad; India MRP split into base price + GST
- **Tourist tax refunds** (toggle) — UAE (87% of 5% VAT − AED 3.60), Singapore (eTRS, ~95% of 9% GST), Thailand (~76% of 7% VAT), Australia (TRS: the full 10% GST on A$300+ from one store), Japan (the full 10% consumption tax on ¥5,000+ before tax, refunded after a customs check on departure, from 1 Nov 2026), France (~12% back on €100.01+), Germany (~12% on €50.01+), Italy (~13.5% on €70.01+), Spain (~13%, no minimum), Vietnam (85% of the 10% VAT on VND 2M+), South Korea (most of the 10% VAT on ₩15,000+, instant at the till up to ₩1M), Saudi Arabia (most of the 15% VAT on SAR 500+) — EU refunds are net of refund-operator fees. The UK, US, Canada, New Zealand, Malaysia and Oman have none (Oman's was announced in 2026 but isn't live); Hong Kong and Qatar have no sales tax at all
- **Trip basket** — add several items from different countries; customs duty is worked out on the total, with ₹75,000 allowance per adult traveller (Baggage Rules 2026)
- **"Will it work in India?"** — eSIM-only iPhones, keyboard layouts, plugs, TV voltage/tuners, warranty rules per country
- **Price history charts** — a daily price point per product, variant and country (`history.json`)
- **🔻 Price drops** — the price bot flags any store price that has just fallen to its lowest in the last 30 days (`lo` in prices.js, from `history.json`; needs a week of history and a drop of 1%+). Cards show "Lowest in N days" and the "Price drops" chip lists them
- **How you pay abroad** — credit/debit card (3.5% markup + 18% GST = 4.13%), low-forex card, zero-forex card, prepaid forex card, cash, or your own %; plus tips on DCC and TCS (`paymentMethods` / `payTips` in data.js)
- **💳 Indian bank offers** — Apple India's instant cashback per product and bank, read every 6 hours from the offer data on apple.com/in (`cb` in prices.js). Shown on each card; the "Count Indian bank offers" switch takes it off the India price
- **⌚ Watches** — Tissot PRX (quartz and Powermatic 80), read live from Tissot's official stores in 16 countries. Casio and On shoes block automated reading
- **🧴 Perfume** — Chanel Bleu de Chanel, Coco Mademoiselle and N°5 (100 ml Eau de Parfum). Chanel blocks automated reading, so these are hand-entered `manual` prices from chanel.com in 9–13 countries, labelled "Manual price" on the site and re-checked by the weekly job. Also Dior Sauvage EDT and Jo Malone Wood Sage & Sea Salt / English Pear & Freesia (100 ml) — prices abroad from dior.com and jomalone sites; the India price is Nykaa Luxe's, because neither brand sells online in India itself (jomalone.in points to Nykaa Luxe and Tira)
- **💳 Forex card guide** (`forex.html`, `forex.js`) — what forex cards cost (HDFC, ICICI, Axis, SBI, BookMyForex fees, each linked to the issuer's fee page, checked 5 Dec 2026), how to get one, how to use it without losing money (DCC, cross-currency, ATM fees, deposits), LRS/TCS/cash-limit rules, and a calculator comparing forex card, credit/debit card, low/zero-forex card and cash (incl. GST on currency conversion). Fees change: re-check the linked pages every few months
- **🧮 Check a price** (`check.html`, `check.js`, `calc.js`) — type any price seen abroad and get the real cost in rupees: local tax, tourist refund, card fee and customs duty, with a link to share. `calc.js` holds the sums; a test keeps them equal to the updater's.
- **🛃 Customs checker** (`customs.html`, `customs.js`) — list what's in the bag and see what's duty-free, what's charged and what's banned, under the Baggage Rules 2026 (sources linked on the page). Update `customs.js`, the page's questions and `duty_inr` if the rules change.
- **💬 Ask someone abroad** — the trip basket writes a message with each product's price, shop link and the price it's worth paying, ready for WhatsApp.
- **हिंदी / తెలుగు pages** (`hi/`, `te/`, `scripts/page_lang.py`) — a page for every product in Hindi and Telugu, made with each price update from the same sums as the English ones.
- **⭐ Celebrity style** (`celebrities.html`, `celebrities.js`) — watches, bags and shoes Indian celebrities were seen with, as reported by Esquire India, Outlook Luxe, Elle India and Filmibeat (each look links its source and date; prices are the publication's). Looks sold in official stores link to their India-vs-abroad comparison (e.g. Virat Kohli's Cartier Santos, added as `cartier-santos-large` with hand-entered cartier.com prices); some suggest a similar, cheaper watch. A "South Indian cinema" tab (also `celebrities.html#south`) covers Jr NTR, Allu Arjun, Ram Charan, Vijay Deverakonda, Naga Chaitanya, Akhil Akkineni, Mammootty, Samantha and Rashmika (sources: Pinkvilla, Koimoi, Siasat, Gulte, Free Press Journal, Outlook Luxe, BollywoodShaadis). Looks show the official product photo (from the brand's site, or the main-page product's photo) only when the exact model is known — never photos of the celebrities; `imgNote` explains when a close version is shown. Photo framing is shared with the main page (`frame.js`). Add a look by adding a line to `LOOKS` with a `src` (and the name to `SOUTH` for South Indian stars)
- **English / हिन्दी / తెలుగు** — the language picker in the top bar switches the page language in place (`i18n.js`: the English phrase is the key, so anything untranslated falls back to English). Product names and store notes stay in English. New UI text in app.js goes through `tr()` and needs a Hindi and a Telugu entry — a test checks both
- **Watchlist + price-drop alerts** — tap ♥; when you come back, dropped prices are flagged (stored in your browser)
- **Shareable links** — shared links point at the product's own page (`pricebridge.co.in/p/iphone-18-pro/#v=256GB&c=ae`), so WhatsApp/Telegram previews show the product photo and India price; the page forwards visitors to that exact comparison. Phones use the share sheet; computers get WhatsApp, Telegram, X, Email and Copy link buttons
- **Buy now or wait?** — the breakdown and each product page say "Consider waiting", "Fine to buy now" or "Nothing to wait for on price", with the reasons: where today's India price sits in our own history (only after 2 weeks of records, always "since <first day>") and, for lines that launch at the same time each year (catalog `next`: brand, line, months), how far off the next launch is. Worked out by the price bot (`wait_signal`, stored as `w` on each variant); no sale or price predictions
- **Share cards** — the share button also makes a 1080×1080 picture of the comparison (India price, the chosen country's price in rupees, the saving, what the figures include). Phones send it through the share sheet with the link as its caption; computers get a "Save picture" button. Drawn on a canvas in the browser by `sharecard.js` (no server, no third-party code); the product photo is drawn only when its host allows CORS
- **Official sale prices** — Samsung/LG/Sony sale and MRP prices shown in the breakdown; optional `offers` per product in `catalog.json`
- **SEO** — one static page per product (`/p/<id>/`) with prices in the title/description and Product structured data, `sitemap.xml`, `robots.txt`, social preview image (`og-image.png`)
- **About, Contact, Privacy, How we make money** (`about.html`, `contact.html`, `privacy.html`, `disclosure.html`) — linked in every footer. Update `privacy.html` and `disclosure.html` in the same change that adds ads, analytics, affiliate links or any new outside service
- **Sitemap dates** — `lastmod` moves only when a page's store prices, product facts or wording change (fingerprints in `lastmod.json`, not published). Raise `PAGES_REV` in the updater when the generated pages' wording changes
- **Trip guides and one-country pages** — `/trip/<country>/` lists what costs less there than in India after local tax, the tourist refund, the card fee and Indian customs duty, with the country's refund rules (one per compared country, plus `/trip/`). `/p/<id>/<country>/` answers "<product> Dubai vs India" for the 8 most-searched countries (`ROUTE_COUNTRIES`), with the full sum and a yes/no verdict. Both are generated with the product pages; a page goes when its price does
- **Price-drop alerts** — `/drops.xml` (every drop) and `/p/<id>/feed.xml` (one product) are Atom feeds anyone can follow in a feed reader, no sign-up; `/drops/` lists the same drops. A drop is a fall of at least 3% between two recorded days in the last 30 days that still holds today (`find_drops`; falls of more than half are treated as misreads). The breakdown links to each product's alert section. A Telegram channel would need a bot token, i.e. a secret, so it isn't used.
- **Cheapest-country guides** — `/cheapest/<family>/` (PS5, iPhone, Galaxy Z Fold, Dyson) answers "which country is cheapest to buy ..." for every model and size, after customs duty, and says "India" when nothing abroad is cheaper. Families are listed in `GUIDES` in `scripts/page_guides.py`; all wording with figures is worked out from the prices
- **Affiliate links (on since 31 Dec 2026, through Cuelinks)** — trip guides have a "Book before you fly" box (`travel_box`, `TRAVEL_PARTNERS` in the updater: Airalo, Klook) that uses the link format in `affiliate.js` and disappears when it is emptied. — `affiliate.js` turns the India store links in a product's breakdown ("See it on ..." button, price source, bank offer) for Dyson India, and every country's for Ultrahuman, into labelled affiliate links (Apple, Samsung and Croma were paused at Cuelinks; add a store only while its campaign is active and allows text links). No network script, no API key. Prices, sums, rankings and shared messages never use it. Changing the stores, or switching it off, means updating `disclosure.html` (and `privacy.html`, `about.html`) in the same commit; a test checks them
- **Generated pages' design** — `/p/`, `/trip/` and `/drops/` pages share one shell (`SITE_HEAD`, `site_top`, `SITE_BOTTOM` in the updater): the site's header, menu, footer, `styles.css` and `theme.css`, plus `pages.css` and `page.js`. Every country list shows 4 countries (plus India) and a "Show more" button: `COUNTRIES_SHOWN` in the updater, `ABROAD_SHOWN` in app.js. Bump `PAGES_V` when either of those two changes; the other versions follow `index.html`
- **Themes** (`theme.css`, `theme.js`) — a Classic look plus seasonal themes that switch on by themselves on their dates — Diwali (a week before Lakshmi Puja until Bhai Dooj, dates listed per year to 2030: marigold toran with hanging lamps, a diya on the logo, rising golden sparkles) and Christmas (1 Dec – 6 Jan: string lights, a Santa hat on the logo, snowfall). Visitors can pick Auto / Classic / Diwali / Christmas and turn the effects off from the palette button; effects are skipped for "reduce motion" users. Add a season by adding an entry to `SEASONS` in theme.js and a `:root[data-season="…"]` block in theme.css
- **Layout (Dec 2026 UI review)** — compact one-line hero; one sticky filter bar (search, 8 category chips with the rest under "More", sort, ⚙ Settings); the calculation settings are folded away behind Settings with a one-line summary of what the prices assume; cards show only photo, name, sizes, India price, best landed price, saving and "Full breakdown" (watch, compare, basket, warnings and sources are in the breakdown); 15 cards then "Show more"; festive themes only colour the header. Product pages (`/p/<id>/`) work out "cheapest abroad" with the same landed-cost rules and defaults as the homepage (`TAX_RULES` in the updater, kept in sync with data.js by a test). Gold/silver pages group countries on the international price into one "Rest of world" row and show the top 5 calculator results
- Compare up to 4 products side by side, search (`/`), filters, sorting, light/dark mode, phone → desktop layouts

## 🌐 Not sold in India
A separate tab for products with no official Indian sale (Apple Vision Pro, Nintendo Switch 2). Countries are ranked against each other by total cost in rupees (local tax, tourist refund, forex fee and, if switched on, Indian customs duty). Set `"notInIndia": true` on a catalog entry (no `in` price needed; `countries` limits which stores are read) and optionally `"inRef": {"a": 55999, "text": "..."}` to show a grey-import price for reference.

## 🚁 Drones
India has banned importing drones since February 2022 (DGFT), whatever their weight, so drone cards show a red **"Can't bring into India – import banned"** warning instead of a saving, are left out of the savings stats and sorting, and can't be added to the trip basket. Abroad prices are shown for reference only. Set `"importBan": true` on a catalog entry to get this behaviour. Drones are taxed at 5% GST in India since 22 Sept 2025.

## 🛃 TVs and laptops at customs
Set `"customs": "tv"` on televisions (no duty-free allowance: duty on the full price) and `"customs": "laptop"` on laptops (one new laptop per adult is free). Everything else uses the ₹75,000 allowance.

## 🥈 Silver page (`silver.html`)
- Today's 999 silver rate per kg and per 10 g in India (IBJA, excl. GST) vs the international price in Dubai, Singapore, the US, the UK and Thailand
- **Calculator:** bars/coins (999, ~6% dealer premium abroad) or jewellery/articles (925 sterling + making charges), weight up to 20 kg, time abroad → cost in each country with local VAT/sales tax, tourist refunds and Indian customs duty
- **Rules modelled** (`data.js → silver`): bars/coins get no duty-free allowance; jewellery uses the ₹75,000 general allowance; abroad 6+ months: up to 10 kg at ~15% (assumed to follow gold's May 2026 rise — Indian prices sit ~15% above the international price); otherwise ~38.5%. VAT: UK 20% even on bars, Thailand 7%, Dubai/Singapore exempt for investment silver
- Daily history (`silver|kg|in`, `silver|kg|us`) and a summary page at `/p/silver/`

## 🪙 Gold page (`gold.html`)
- Today's 24K and 22K gold rates per gram in India, Dubai, Thailand, Singapore, the US and the UK, with the rupee equivalent and % difference
- **Calculator:** jewellery (22K, with making charges) or coins/bars (24K), weight, who's carrying it, and time spent abroad → cost in each country with local VAT/sales tax, tourist VAT refunds, and **Indian customs duty**
- **Customs rules modelled** (simplified, in `data.js → gold`):
  - Duty-free jewellery: 40 g (women) / 20 g (others), only after 1+ year abroad — Baggage Rules 2026, from 2 Feb 2026. Coins and bars get no allowance
  - Abroad 6+ months ("eligible passenger"): up to 1 kg at the concessional rate (15% since the 13 May 2026 duty rise), paid in foreign currency
  - Otherwise: baggage rate ~38.5%
  - India: 3% GST on gold, 5% on making charges
- **Rate sources:** IBJA (India, excl. GST), Dubai City of Gold suggested retail (excl. VAT), Gold Traders Association (Thailand, 96.5% bar → 24K), international price from gold-api.com (US, UK, Singapore + ~3% dealer premium for coins)
- Daily 24K rate history, and a search-friendly summary page at `/p/gold/`

**Also changed in Feb 2026:** the general duty-free allowance for other goods rose from ₹50,000 to **₹75,000** (Baggage Rules 2026) — the electronics calculator uses the new figure.

## How prices stay up to date
```
catalog.json  ──►  scripts/update_prices.py  ──►  prices.js, history.json, p/*, trip/*, cheapest/*, sitemap.xml  ──►  website
(what to track)    (reads official stores)        (generated)
```
- **Automatic:** `.github/workflows/update-prices.yml` refreshes prices about every 6 hours on GitHub Actions and commits the results; GitHub Pages redeploys. It is scheduled every 2 hours because GitHub drops many scheduled runs, and `scripts/price_freshness.py` skips a run when the prices on main are under 5 hours old. A failed scheduled run is retried once by `retry-prices.yml`. Because GitHub still drops most scheduled runs, `keep-prices-fresh.yml` is a backup that doesn't rely on the schedule: each run sleeps until the prices are 5 hours old, starts an update if none is running, then starts its own next run (never more often than every 2 hours). If that chain ever stops, click "Run workflow" on it.
- **Manual:** `python3 scripts/update_prices.py`
- If a store can't be read, the last known price is kept (badge turns amber) — one failure never breaks the site.

### Where each price comes from
| Products | India | US | UAE / Singapore / UK / Thailand / Australia / NZ / Canada / Japan / France / Germany / Italy / Spain |
|---|---|---|---|
| iPhone, iPad, Mac, Watch, AirPods, Pencil Pro, Apple TV, HomePod mini | apple.com/in | apple.com | apple.com/ae, /sg, /uk, /th-en, /au, /nz, /ca, /jp |
| Galaxy S26, S26+, S26 Ultra, Z Fold8, Z Flip8, Buds4 Pro | samsung.com/in | samsung.com/us | samsung.com/ae, /sg, /uk, /th, /au, /nz, /ca, /jp (S26/S26+ not in Australia) |
| LG OLED C6 | lg.com/in | lg.com/us | — |
| Sony BRAVIA 8 II, WH-1000XM6 | shopatsc.com (Sony India); MRP from sony.co.in, entered by hand, while it is closed | entered by hand (Sony US blocks automated access) | — |
| Nintendo Switch 2 (Not sold in India tab) | — (grey-import price shown for reference) | nintendo.com | Canada: nintendo.com/en-ca; UK, Singapore, Japan (multi-language model), France/Germany/Italy/Spain (€499.99 EU RRP): official prices entered by hand |
| Apple Vision Pro (Not sold in India tab) | — | apple.com | apple.com/ae, /sg, /uk, /au, /ca, /jp |
| Ray-Ban Meta Gen 2 | entered by hand (Meta/Ray-Ban block automated access) | entered by hand | — |
| Gentle Monster Intelligent Eyewear (Not sold in India tab) | — | gentlemonster.com/us (by hand; the store blocks automated access) | Korea: gentlemonster.com/kr (by hand) |
| Ray-Ban Aviator Classic, Original Wayfarer | india.ray-ban.com (JSON-LD) | list price on ray-ban.com, entered by hand (Ray-Ban's other stores block automated access) | — |
| Pixel 11, 11 Pro, 10, 10 Pro, 10 Pro Fold, Watch 4, Buds Pro 2 | store.google.com/in | store.google.com/us | UK, Australia, Canada, Japan, France, Germany, Italy, Spain (Fold: France, Germany only): store.google.com |
| Motorola Signature 27 (512GB) | motorola.in (Motorola India's store data) | motorola.com/us | UK, France, Germany, Italy, Spain: motorola.com |
| Bose QC Ultra Headphones (2nd gen) | boseindia.com | bose.com | UK, Canada, Japan, France, Germany: Bose regional stores (Australia and NZ paused online sales, December 2026) |
| ROG Xbox Ally X | rog.asus.com/in | rog.asus.com/us | UK, UAE (me-en), Thailand, Australia, Canada, Japan, France, Germany: rog.asus.com |
| PlayStation Portal, PS VR2 | shopatsc.com (Sony India) | — (PlayStation Direct hides prices) | Singapore: store.sony.com.sg, Thailand: store.sony.co.th |
| Sony WF-1000XM6 | shopatsc.com (Sony India) | — | Singapore: store.sony.com.sg |
| Sony ZV-E10 II, a6700 | shopatsc.com (Sony India); MRP from sony.co.in, entered by hand, while it is closed | entered by hand | Thailand: store.sony.co.th (ZV-E10 II) |
| GoPro HERO13 Black | videolinks.com (Indian retailer — GoPro doesn't sell direct) | gopro.com | UK, Australia, NZ, Canada, Japan, France, Germany, Italy, Spain: gopro.com |
| DJI Osmo Pocket 3, Action 6, Nano | videolinks.com (Indian retailer — DJI doesn't sell direct) | us.store.dji.com | — |
| Insta360 X5 | insta360india.com | store.insta360.com | Singapore, Australia, Canada, Japan, France, Germany, Italy, Spain: store.insta360.com |
| Insta360 X6 | insta360india.com | store.insta360.com | UK, Singapore, Australia, Canada, Japan, France, Germany, Italy, Spain, Hong Kong, Korea: store.insta360.com |
| Nikon Z70 (body) | nikon.co.in (by hand) | nikonusa.com | Canada: nikon.ca · UK, France, Germany: Nikon's own stores · Australia, Singapore: nikon.com.au / nikon.com.sg (by hand) |
| Steam Deck OLED (Not sold in India tab) | — | Steam price API | UK, Canada, Australia, France, Germany, Italy, Spain: Steam price API |
| PlayStation 5 (disc and digital) | croma.com, a retailer PlayStation India lists (by hand; shopatsc.com is closed) | direct.playstation.com (by hand) | UK, France, Germany, Italy, Spain: PlayStation Direct; Singapore: store.sony.com.sg; Australia: jbhifi.com.au (disc); Japan, Thailand, Malaysia, Vietnam: Sony's price list on PlayStation.Blog (by hand) |
| PlayStation 5 Pro (Not sold in India tab) | — (grey-import price shown for reference) | direct.playstation.com (entered by hand — price isn't in the page HTML) | UK, France, Germany, Italy, Spain: PlayStation Direct; Singapore: store.sony.com.sg; Japan, Thailand, Malaysia: Sony's price list on PlayStation.Blog (by hand) |
| Garmin Forerunner 970 | garmin-india.com (entered by hand — bot checkpoint) | garmin.com | UK, Canada, France, Germany, Italy, Spain, Korea, Vietnam: garmin.com |
| Garmin fēnix 9 (47 mm) | garmin-india.com (entered by hand — bot checkpoint) | garmin.com | UK, Thailand, Australia, New Zealand, Canada, France, Germany, Italy, Spain, Vietnam, Korea: garmin.com |
| Dyson Airwrap Co-anda2x | dyson.in (entered by hand) | dyson.com (entered by hand) | UK: dyson.co.uk (entered by hand) — Dyson blocks automated price checks |
| Dyson V8 Cyclone | dyson.in (entered by hand) | dyson.com (entered by hand) | Singapore, Australia, Canada: Dyson's own stores (entered by hand; regular prices, not sales) |
| DJI Mini 5 Pro, Neo 2 (drones) | hobitech.in (+5% GST added), jetayugadgets.com — Indian DJI dealers | — (DJI US no longer sells drones) | Thailand: djistore-thailand.com |
| DJI Mic Mini | jetayugadgets.com (Indian DJI dealer) | us.store.dji.com | Thailand: djistore-thailand.com |
| Hollyland Lark M2S | videolinks.com | store.hollyland.com | — |
| AirTag | apple.com/in | apple.com | apple.com/ae, /sg, /uk, /th-en, /au, /nz, /ca, /jp |
| Apple HomeView | apple.com/in | apple.com | apple.com/sg, /uk, /au, /nz, /ca (not sold in the other countries yet) |
| MacBook Neo, MacBook Pro with PROLED XDR Display | apple.com/in | apple.com | Apple's store in all 18 other countries |
| Studio Display XDR | apple.com/in | apple.com | Apple's store in all 18 other countries |
| Galaxy Watch9 (Bluetooth) | samsung.com/in (product page data) | samsung.com/us | Samsung's own store in the other countries (not Korea) |
| Fujifilm X100VI | fujifilmxindia.com (Fujifilm India's own store) | shopusa.fujifilm-x.com (entered by hand — store blocks automated checks) | — |
| Fujifilm X-T6 (body) | fujifilmxindia.com (Fujifilm India's own store) | shopusa.fujifilm-x.com (entered by hand — store blocks automated checks) | — |
| Longchamp Le Pliage Original | longchamp.com/in | longchamp.com/us | longchamp.com: Singapore, UK, Australia, Canada, Japan, France, Germany, Italy, Spain, Hong Kong, Malaysia, Korea (UAE, Saudi, Thailand, NZ and Vietnam open Longchamp's Taiwan shop, so they're left out) |
| ResMed AirMini, AirSense 11 AutoSet | shop.resmed.co.in (ResMed India) | eshop.resmed.com | Australia, New Zealand: ResMed's own shops (Australia sells them GST-free: `"noTax": true`) |
| KardiaMobile 6L | store.alivecor.in (+5% GST added) | kardia.com | UK: store.alivecor.co.uk |
| Omron Evolv / Smart Elite+ (HEM-7600T) | omronbrandshop.com (Omron India) | omronhealthcare.com (MSRP, model BP7000) | Singapore: omronhealthcare-ap.com (recommended retail price) |
| FreeStyle Libre 2 Plus (sensor, reader) | myfreestyle.colmed.in (linked from Abbott India) | — | Australia: freestylelibre.com.au (GST-free, `noTax`) |
| Oura Ring 4 | MRP from Croma (Oura's India retailer), entered by hand: Croma blocks automated price checks | ouraring.com (lowest finish) | — (Oura's store sets the country by visitor location) |
| Galaxy Ring | samsung.com/in | samsung.com/us | Samsung's own store in the other countries (not the UK, where it isn't sold, or Korea) |
| Ultrahuman Ring AIR / PRO | ultrahuman.com/in (current offer price) | ultrahuman.com/us (PRO only) | ultrahuman.com: UK, UAE, Australia, Canada, Japan, France, Germany, Italy, Spain, Saudi (the other countries are charged in US dollars, so they're left out) |
| Fitbit Air | Google Store India | Google Store US | Google Store: UK, Australia, Canada, Japan, France, Germany, Italy, Spain |
| Fitbit Charge 6, Fitbit Versa 4 (not sold in India) | — | Google Store US | Google Store: UK, Australia, Canada, Japan, France, Germany, Italy, Spain |
| Google TV Streamer, Nest Hub 2nd gen (not sold in India) | — | Google Store US | Google Store: UK, Australia, Canada, Japan, France, Germany, Italy, Spain |
| Nest Cam (battery), Nest Doorbell (battery), Nest Wifi Pro (not sold in India) | — | Google Store US | Google Store: UK, Australia, Canada, Japan (not Wifi Pro), France, Germany, Italy, Spain |
| Nintendo Switch OLED, Switch Lite (not sold in India) | — | nintendo.com (JSON-LD) | nintendo.com Canada |

TVs are compared with the US only — carrying a TV home from Dubai or Bangkok is rarely practical.

**Price basis:** Apple and Samsung phones/tablets/laptops are compared on official list price (MRP in India). TVs and Sony products on each official store's current selling price, with the MRP shown alongside.

`"noTax": true` on a store entry marks an item sold tax-free in that country, so the site adds no tax and deducts no tourist refund.

## Adding a product
Add an entry to `catalog.json`:
```json
{
  "id": "iphone-17e", "name": "iPhone 17e", "brand": "Apple", "category": "phone", "gst": 18,
  "source": { "type": "apple_metrics", "path": "/shop/buy-iphone/iphone-17e", "require": ["iPhone 17e "] },
  "variants": ["256GB", "512GB"],
  "compat": [{ "cc": "us", "level": "warn", "text": "US iPhones are eSIM-only." }],
  "offers": [{ "text": "₹4,000 instant discount with HDFC cards", "url": "https://www.apple.com/in/shop/..." }]
}
```
`"view3d"` is an optional link to the brand's own page with a 3D viewer, opened from the breakdown ("View in 3D on Apple's site"). Link straight to the viewer, check that it really spins, and never load the brand's 3D model file on this site: Apple's and Samsung's terms don't allow it.

Source types: `apple_metrics` (iPhone, iPad), `apple_pricekey` (Mac, Watch — regex on price keys), `apple_product` (single-price items), `samsung` (`slug` + `model` prefix; optional `section` such as `tablets` or `audio-sound`, `usModel` to pick one model from a shared US page, `single` for one-size products). For `"basis": "store"` products, each variant lists a page per country (`us`, `in`, `ae`, `sg`, `uk`, `th`): `jsonld` (schema.org product data; `sku` picks the size/bundle), `shopify` (`variant` picks a variant by its title), `google` (Google Store price box), `regex` (`pattern` + optional `first` N matches), or `{"manual": price}`. A page with both `url` and `manual` uses the manual price only when the page can't be read and there's no earlier price. The shop's share image is used as the photo unless the product has `"pinImage": true`, which keeps the catalog `image` (for shops that share a logo). Optional `"tagline"`: one short line under the title saying what the product is (required for medical devices). Optional `"photos"`: more official angles for the full-screen photo viewer (`viewer.js`), product shots only (no banners or people).
`compat.cc` is a country code (`us`, `ae`, `sg`, `uk`, `th`, `au`, `nz`), a list, or `"*"`; `level` is `ok`, `warn` or `no`.

Country tax/refund rules, customs rules and categories are in `data.js`.

## Run locally
```bash
python3 -m http.server 5173
```
Then open http://localhost:5173.

## Tests
```bash
python3 -m unittest discover -s tests -p 'test_*.py'      # updater + data integrity
python3 scripts/security_check.py                         # OWASP security checks
npm ci && npx playwright install chromium                 # once
python3 scripts/build_site.py && SITE_DIR=_site npx playwright test   # browser tests
```
- `tests/test_updater.py`: price parsing (incl. European formats), rupee formatting, every store parser, the currency guard, stale/manual prices, safe page generation, catalog validation.
- `tests/test_data.py`: prices.js/history.json/catalog.json/data.js are valid and consistent, every price is positive with an https source, prices are plausible across countries (catches a 100× slip), gold/silver rates, product pages and sitemap.
- `tests/e2e/`: the real site in Chrome (desktop + phone): grid, India prices, variant switching in place, search, categories, country/region picker, sorting, card fee and customs, detail view, share links, compare, watchlist, trip basket, not-sold-in-India, themes, phone layout, gold and silver calculators, product pages, and malicious links. Any JS error or CSP violation fails a test.

## Deploying
Pushing to `main` runs **Test and deploy** (`.github/workflows/deploy.yml`): unit, data, security and browser tests, then `scripts/build_site.py` publishes only the public files to GitHub Pages. **If any test fails, nothing is published and the last good version stays live.** Each automatic price update also runs the tests before committing and then deploys the same way. Custom domain in `CNAME` (DNS at Hostinger: four A records to GitHub Pages + `www` CNAME to jagusanju.github.io). When you change `styles.css`, `app.js` or `data.js`, bump the `?v=` number on its link in `index.html` so browsers fetch the new file.

## Not included (need an account in your name)
- **Email price alerts** — needs an email service (e.g. Buttondown, Resend) and a small backend; the on-site watchlist works without one
- **Visitor analytics** — e.g. GoatCounter or Cloudflare Web Analytics (free, privacy-friendly) — add their snippet to `index.html`
- **Affiliate links** — Amazon Associates, Flipkart Affiliate

## Notes
- Tourist refund and customs rules are simplified; check official guidance before travelling.
- Product images are © their manufacturers and load from the manufacturers' servers.
- Store page formats change occasionally; the updater's output lists any page it couldn't read.
