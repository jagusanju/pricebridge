/*
 * PriceBridge — English / हिन्दी
 * The English phrase is the key; anything without a Hindi entry stays in English.
 * Static page text is marked with data-i18n (the element's English text), data-i18n-ph (placeholder),
 * data-i18n-aria (aria-label) or data-i18n-title (title). app.js calls PB_I18N.tr() for everything it draws.
 * Product names, model names and store notes are data and stay in English.
 */
(function () {
  "use strict";
  var HI = {
    // ---- page
    "Skip to content": "सामग्री पर जाएँ",
    "📱 Electronics": "📱 इलेक्ट्रॉनिक्स",
    "🪙 Gold": "🪙 सोना",
    "🥈 Silver": "🥈 चाँदी",
    "⭐ Celebrity style": "⭐ सेलिब्रिटी स्टाइल",
    "💳 Forex cards": "💳 फ़ॉरेक्स कार्ड",
    "Forex card guide →": "फ़ॉरेक्स कार्ड गाइड →",
    "Settings": "सेटिंग्स",
    "More categories": "और कैटेगरी",
    "Show more ({n} left)": "और दिखाएँ ({n} बाकी)",
    "Comparing with {where}": "तुलना: {where}",
    "cheapest country": "सबसे सस्ता देश",
    "tourist refunds on": "टूरिस्ट रिफ़ंड चालू",
    "tourist refunds off": "टूरिस्ट रिफ़ंड बंद",
    "customs duty on": "कस्टम ड्यूटी चालू",
    "customs duty off": "कस्टम ड्यूटी बंद",
    "bank offers on": "बैंक ऑफ़र चालू",
    "Change": "बदलें",
    "Computers": "कंप्यूटर", "Watches & wearables": "घड़ियाँ और वियरेबल्स", "Cameras & drones": "कैमरे और ड्रोन",
    "Travel & accessories": "यात्रा और एक्सेसरीज़",
    "Is it cheaper to buy it": "सस्ता कहाँ मिलेगा —",
    "abroad or in India?": "विदेश में या भारत में?",
    "Real landed cost for iPhones, iPads, Macs, Galaxy phones, TVs and more — with GST, VAT, sales tax, tourist refunds, live exchange rates and Indian customs duty all worked out.":
      "iPhone, iPad, Mac, Galaxy फ़ोन, टीवी और बहुत कुछ की असली कुल कीमत — GST, VAT, सेल्स टैक्स, टूरिस्ट टैक्स रिफ़ंड, लाइव विनिमय दर और भारतीय कस्टम ड्यूटी सब जोड़कर।",
    "Search iPhone 18 Pro, Fold8, MacBook…": "iPhone 18 Pro, Fold8, MacBook… खोजें",
    "Search products": "प्रोडक्ट खोजें",
    "Compare India with": "भारत की तुलना करें",
    "US state (sales tax)": "अमेरिकी राज्य (सेल्स टैक्स)",
    "Canadian province (GST/HST)": "कनाडा का प्रांत (GST/HST)",
    "How you'll pay abroad": "विदेश में भुगतान कैसे करेंगे",
    "Forex fee in percent": "फ़ॉरेक्स शुल्क प्रतिशत में",
    "Claim tourist tax refund": "टूरिस्ट टैक्स रिफ़ंड लें",
    "Dubai, Singapore, Thailand, Australia, Japan, EU, Vietnam, Korea & Saudi": "दुबई, सिंगापुर, थाईलैंड, ऑस्ट्रेलिया, जापान, यूरोप, वियतनाम, कोरिया और सऊदी",
    "Add India customs duty": "भारतीय कस्टम ड्यूटी जोड़ें",
    "38.5% above ₹75,000 allowance": "₹75,000 की छूट से ऊपर 38.5%",
    "Count Indian bank offers": "भारतीय बैंक ऑफ़र गिनें",
    "Instant cashback on the official Indian store": "आधिकारिक भारतीय स्टोर पर तुरंत कैशबैक",
    "Sort by": "क्रम",
    "Biggest savings abroad": "विदेश में सबसे ज़्यादा बचत",
    "Biggest savings %": "सबसे ज़्यादा बचत %",
    "India price: low → high": "भारत की कीमत: कम → ज़्यादा",
    "India price: high → low": "भारत की कीमत: ज़्यादा → कम",
    "Name A–Z": "नाम A–Z",
    "How we calculate": "हम हिसाब कैसे लगाते हैं",
    "Store price + local tax": "स्टोर कीमत + स्थानीय टैक्स",
    "Prices abroad already include VAT/GST — except the US, where we add the sales tax of the state you pick.":
      "विदेश की कीमतों में VAT/GST पहले से शामिल होता है — सिर्फ़ अमेरिका को छोड़कर, जहाँ हम आपके चुने राज्य का सेल्स टैक्स जोड़ते हैं।",
    "Tourist refund (optional)": "टूरिस्ट रिफ़ंड (वैकल्पिक)",
    "Dubai, Singapore, Thailand, Australia, Japan, France, Germany, Italy, Spain, Vietnam, South Korea and Saudi Arabia give tourists the VAT/GST back (fully or partly) when they leave. The UK, US, Canada and New Zealand don't.":
      "दुबई, सिंगापुर, थाईलैंड, ऑस्ट्रेलिया, जापान, फ़्रांस, जर्मनी, इटली, स्पेन, वियतनाम, दक्षिण कोरिया और सऊदी अरब देश छोड़ते समय पर्यटकों को VAT/GST (पूरा या कुछ) वापस देते हैं। ब्रिटेन, अमेरिका, कनाडा और न्यूज़ीलैंड नहीं देते।",
    "Convert to rupees": "रुपयों में बदलें",
    "Live mid-market exchange rates, plus what your way of paying adds: most Indian cards charge 3.5% + GST (4.13%), forex cards and money changers about 2%.":
      "लाइव मिड-मार्केट विनिमय दर, और आपके भुगतान के तरीके का अतिरिक्त खर्च: ज़्यादातर भारतीय कार्ड 3.5% + GST (4.13%) लेते हैं, फ़ॉरेक्स कार्ड और मनी चेंजर लगभग 2%।",
    "Customs (optional)": "कस्टम (वैकल्पिक)",
    "Each adult can bring ₹75,000 of goods duty-free (Baggage Rules 2026). Above that, about 38.5% duty. Use the trip basket to add up several items.":
      "हर वयस्क ₹75,000 तक का सामान बिना ड्यूटी ला सकता है (बैगेज नियम 2026)। उससे ऊपर लगभग 38.5% ड्यूटी। कई चीज़ों का जोड़ देखने के लिए ट्रिप बास्केट इस्तेमाल करें।",
    "Tax & refund rules by country": "देश के हिसाब से टैक्स और रिफ़ंड नियम",
    "Prices are read automatically from the official Apple, Samsung, LG and Sony stores (last run:": "कीमतें Apple, Samsung, LG और Sony के आधिकारिक स्टोर से अपने-आप ली जाती हैं (पिछली बार:",
    "). iPhones, iPads, Macs and Galaxy phones are compared on official list price; TVs and Sony products on each store's current selling price. Where a store can't be read automatically, that price is entered by hand and labelled. Bank offers, sales and exchange deals vary. Tourist refund and customs rules are simplified — check official guidance before you travel. Product images © their respective manufacturers.":
      ")। iPhone, iPad, Mac और Galaxy फ़ोन की तुलना आधिकारिक लिस्ट प्राइस पर होती है; टीवी और Sony प्रोडक्ट की हर स्टोर की मौजूदा बिक्री कीमत पर। जहाँ स्टोर अपने-आप नहीं पढ़ा जा सकता, वहाँ कीमत हाथ से डाली जाती है और उस पर लिखा होता है। बैंक ऑफ़र, सेल और एक्सचेंज डील बदलती रहती हैं। टूरिस्ट रिफ़ंड और कस्टम नियम सरल करके दिखाए गए हैं — यात्रा से पहले आधिकारिक जानकारी देख लें। प्रोडक्ट की तस्वीरें © उनके निर्माता।",
    "Made for smart shoppers": "समझदार खरीदारों के लिए",
    "Gold rates": "सोने के भाव",
    "Silver rates": "चाँदी के भाव",
    "All products": "सभी प्रोडक्ट",
    "Clear": "हटाएँ",
    "Compare": "तुलना करें",
    "Open trip basket": "ट्रिप बास्केट खोलें",
    "Toggle dark mode": "डार्क मोड बदलें",

    // ---- regions, countries, taxes
    "Middle East": "मध्य पूर्व", "Asia": "एशिया", "Europe": "यूरोप", "Americas": "अमेरिका महाद्वीप", "Oceania": "ओशिनिया",
    "India": "भारत",
    "United States": "अमेरिका", "US": "अमेरिका",
    "Dubai (UAE)": "दुबई (UAE)", "Dubai": "दुबई",
    "Singapore": "सिंगापुर",
    "United Kingdom": "ब्रिटेन", "UK": "ब्रिटेन",
    "Thailand": "थाईलैंड",
    "Australia": "ऑस्ट्रेलिया",
    "New Zealand": "न्यूज़ीलैंड", "NZ": "न्यूज़ीलैंड",
    "Canada": "कनाडा",
    "Japan": "जापान",
    "France": "फ़्रांस", "Germany": "जर्मनी", "Italy": "इटली", "Spain": "स्पेन",
    "Hong Kong": "हांगकांग",
    "Malaysia": "मलेशिया",
    "Vietnam": "वियतनाम",
    "South Korea": "दक्षिण कोरिया", "Korea": "कोरिया",
    "Saudi Arabia": "सऊदी अरब", "Saudi": "सऊदी",
    "Qatar": "क़तर", "Oman": "ओमान",
    "Sales tax": "सेल्स टैक्स", "sales tax": "सेल्स टैक्स",
    "consumption tax": "उपभोग कर", "tax": "टैक्स",
    "no sales tax": "कोई सेल्स टैक्स नहीं", "incl. any sales tax": "सेल्स टैक्स (यदि हो) शामिल", "no VAT": "कोई VAT नहीं",

    // ---- categories
    "All": "सभी", "♥ Watching": "♥ नज़र में", "🔻 Price drops": "🔻 कीमत गिरी", "🌐 Not sold in India": "🌐 भारत में नहीं बिकते",
    "Phones": "फ़ोन", "Tablets": "टैबलेट", "Laptops": "लैपटॉप", "Desktops": "डेस्कटॉप", "Cameras": "कैमरे",
    "Microphones": "माइक्रोफ़ोन", "Drones": "ड्रोन", "Travel gear": "यात्रा का सामान", "Smart TVs": "स्मार्ट टीवी",
    "Watches & glasses": "घड़ियाँ और चश्मे", "Audio": "ऑडियो", "Gaming": "गेमिंग", "Dyson & home": "Dyson और घर",
    "Accessories": "एक्सेसरीज़", "Perfume": "परफ़्यूम", "Watches": "घड़ियाँ", "Shoes": "जूते",

    // ---- payment methods
    "Credit / debit card": "क्रेडिट / डेबिट कार्ड",
    "Most Indian cards: 3.5% forex markup + 18% GST on it.": "ज़्यादातर भारतीय कार्ड: 3.5% फ़ॉरेक्स मार्कअप + उस पर 18% GST।",
    "Low-forex credit card": "कम फ़ॉरेक्स वाला क्रेडिट कार्ड",
    "Premium and travel credit cards: about 2% markup + 18% GST.": "प्रीमियम और ट्रैवल क्रेडिट कार्ड: लगभग 2% मार्कअप + 18% GST।",
    "Zero-forex card": "ज़ीरो-फ़ॉरेक्स कार्ड",
    "Some travel cards charge no markup; you pay about the mid-market rate.": "कुछ ट्रैवल कार्ड कोई मार्कअप नहीं लेते; आप लगभग मिड-मार्केट दर चुकाते हैं।",
    "Prepaid forex card": "प्रीपेड फ़ॉरेक्स कार्ड",
    "Loaded at the bank's card rate, typically 1.5–2.5% above the mid-market rate.": "बैंक की कार्ड दर पर लोड होता है, आमतौर पर मिड-मार्केट दर से 1.5–2.5% ज़्यादा।",
    "Cash from a money changer": "मनी चेंजर से नकद",
    "Typical spread at Indian money changers: about 1.5–3%.": "भारतीय मनी चेंजर का आम अंतर: लगभग 1.5–3%।",
    "My own %": "मेरा अपना %",
    "Type your card's or exchange's total markup (incl. GST).": "अपने कार्ड या एक्सचेंज का कुल मार्कअप (GST सहित) लिखें।",
    "Always pay in the local currency: if the shop or card machine offers to charge you in rupees (dynamic currency conversion), it usually adds another 3–7%. Forex cards, cash and debit cards count towards the RBI's LRS limit, and above ₹10 lakh a year 20% TCS is collected (you can claim it back against your income tax); international credit-card spends currently don't attract TCS.":
      "हमेशा स्थानीय मुद्रा में भुगतान करें: अगर दुकान या कार्ड मशीन रुपयों में चार्ज करने को कहे (डायनामिक करेंसी कन्वर्ज़न), तो आमतौर पर 3–7% और लगता है। फ़ॉरेक्स कार्ड, नकद और डेबिट कार्ड RBI की LRS सीमा में गिने जाते हैं, और साल में ₹10 लाख से ऊपर 20% TCS कटता है (जिसे आप इनकम टैक्स में वापस ले सकते हैं); अंतरराष्ट्रीय क्रेडिट कार्ड खर्च पर अभी TCS नहीं लगता।",

    // ---- app.js
    "(last known)": "(पिछली ज्ञात)",
    "(manual)": "(हाथ से)",
    "(switch on “Count Indian bank offers” to use it)": "(इस्तेमाल के लिए “भारतीय बैंक ऑफ़र गिनें” चालू करें)",
    "+ duty": "+ ड्यूटी",
    "+ tax": "+ टैक्स",
    "18% GST included": "18% GST शामिल",
    "About the same as in {where}": "{where} जितना ही",
    "Abroad": "विदेश",
    "Add at least 2 products to compare": "तुलना के लिए कम से कम 2 प्रोडक्ट जोड़ें",
    "Add to comparison": "तुलना में जोड़ें",
    "Add to trip basket": "ट्रिप बास्केट में जोड़ें",
    "Added {name} ({where}) to your trip basket": "{name} ({where}) ट्रिप बास्केट में जुड़ गया",
    "Adults travelling (each gets {allow} duty-free)": "यात्रा करने वाले वयस्क (हर एक को {allow} ड्यूटी-फ़्री)",
    "Avg. saving {where}": "औसत बचत {where}",
    "Bank offer:": "बैंक ऑफ़र:",
    "Base price (excl. GST)": "मूल कीमत (GST के बिना)",
    "Below the minimum spend for a tourist refund": "टूरिस्ट रिफ़ंड की न्यूनतम खरीद से कम",
    "Best": "सबसे सस्ता",
    "Best saving": "सबसे ज़्यादा बचत",
    "Bought abroad (after tax & refunds)": "विदेश में खरीदा (टैक्स और रिफ़ंड के बाद)",
    "Bought abroad (after tax)": "विदेश में खरीदा (टैक्स के बाद)",
    "Buying in India": "भारत में खरीदें",
    "Buying in {where}": "{where} में खरीदें",
    "Can't bring into India — import banned": "भारत नहीं ला सकते — आयात पर रोक",
    "Can't bring it home:": "घर नहीं ला सकते:",
    "Carrying it home?": "घर ला रहे हैं?",
    "Cheapest": "सबसे सस्ता",
    "Cheapest in {where}: {amt}": "सबसे सस्ता {where} में: {amt}",
    "Checked {when}": "{when} जाँचा",
    "Close": "बंद करें",
    "Compared on the current selling price at each official store": "हर आधिकारिक स्टोर की मौजूदा बिक्री कीमत पर तुलना",
    "Copy link": "लिंक कॉपी करें",
    "Copy this link:": "यह लिंक कॉपी करें:",
    "Country": "देश",
    "Country for": "देश —",
    "Currently out of stock in {where}": "{where} में अभी स्टॉक में नहीं",
    "Customs duty ({n}% above {allow})": "कस्टम ड्यूटी ({allow} से ऊपर {n}%)",
    "Customs duty ({n}% on {amt})": "कस्टम ड्यूटी ({amt} पर {n}%)",
    "Drones can't be brought into India — not added": "ड्रोन भारत नहीं लाए जा सकते — जोड़ा नहीं गया",
    "Duty-free allowance": "ड्यूटी-फ़्री छूट",
    "Each adult's allowance only covers goods in their own baggage, and one person's allowance can't be pooled. Declare items above the allowance at the red channel. Laptops and phones in use are usually treated as personal effects — rules are simplified here.":
      "हर वयस्क की छूट सिर्फ़ उसके अपने सामान पर लागू होती है, और एक की छूट दूसरे के साथ जोड़ी नहीं जा सकती। छूट से ज़्यादा का सामान रेड चैनल पर घोषित करें। इस्तेमाल में लाए जा रहे लैपटॉप और फ़ोन आमतौर पर निजी सामान माने जाते हैं — यहाँ नियम सरल करके दिखाए गए हैं।",
    "Email": "ईमेल",
    "Empty basket": "बास्केट खाली करें",
    "Entered by hand — not checked automatically": "हाथ से डाली गई — अपने-आप नहीं जाँची जाती",
    "Even cheaper in {where}: {amt}": "{where} में और सस्ता: {amt}",
    "Everything you plan to bring home — duty is worked out on the total": "जो कुछ भी आप घर लाने वाले हैं — ड्यूटी कुल पर लगती है",
    "Fewer travellers": "कम यात्री",
    "Full breakdown": "पूरा हिसाब",
    "GST/HST added at checkout (5–15% by province)": "चेकआउट पर GST/HST जुड़ता है (प्रांत के हिसाब से 5–15%)",
    "Good to know:": "जानने लायक:",
    "Grey import in India: about {amt}": "भारत में ग्रे इम्पोर्ट: लगभग {amt}",
    "In rupees": "रुपयों में",
    "Includes about {amt} Indian customs duty above the {allow} allowance.": "{allow} की छूट से ऊपर लगभग {amt} भारतीय कस्टम ड्यूटी शामिल।",
    "India bans importing drones (DGFT, Feb 2022) — customs usually detains or seizes a drone bought abroad. Prices abroad are shown for reference only.":
      "भारत में ड्रोन आयात पर रोक है (DGFT, फ़रवरी 2022) — विदेश से लाया ड्रोन कस्टम आमतौर पर रोक लेता या ज़ब्त कर लेता है। विदेश की कीमतें सिर्फ़ जानकारी के लिए हैं।",
    "India is {amt} cheaper": "भारत में {amt} सस्ता",
    "India price": "भारत की कीमत",
    "Instant cashback with {banks} cards": "{banks} कार्ड पर तुरंत कैशबैक",
    "Instant cashback with {banks} cards on the official store": "आधिकारिक स्टोर पर {banks} कार्ड से तुरंत कैशबैक",
    "Landed cost in India": "भारत पहुँचकर कुल लागत",
    "Landed cost in ₹": "कुल लागत ₹ में",
    "Last successful check": "पिछली सफल जाँच",
    "Link copied — paste it in WhatsApp or anywhere": "लिंक कॉपी हो गया — WhatsApp या कहीं भी पेस्ट करें",
    "List price": "लिस्ट प्राइस",
    "Live mid-market rate": "लाइव मिड-मार्केट दर",
    "Live · {when}": "लाइव · {when}",
    "Loading…": "लोड हो रहा है…",
    "Low {lo} · High {hi}": "न्यूनतम {lo} · अधिकतम {hi}",
    "Lowest in {n} days": "{n} दिनों में सबसे कम",
    "MRP": "MRP",
    "MRP always includes GST": "MRP में हमेशा GST शामिल होता है",
    "MRP incl. GST": "MRP, GST सहित",
    "Manual price": "हाथ से डाली कीमत",
    "More travellers": "ज़्यादा यात्री",
    "More…": "और…",
    "No change": "कोई बदलाव नहीं",
    "No foreign price to add": "जोड़ने के लिए विदेश की कीमत नहीं",
    "No foreign price to compare": "तुलना के लिए विदेश की कीमत नहीं",
    "No foreign price to compare for this variant.": "इस वेरिएंट की तुलना के लिए विदेश की कीमत नहीं।",
    "No meaningful difference": "कोई ख़ास फ़र्क नहीं",
    "No price drops right now": "अभी किसी की कीमत नहीं गिरी",
    "No products found": "कोई प्रोडक्ट नहीं मिला",
    "No {where} price to compare": "तुलना के लिए {where} की कीमत नहीं",
    "None": "नहीं",
    "Not compared here": "यहाँ तुलना नहीं",
    "Not enough history yet — we record a price every day, so this chart fills in over time.": "अभी पर्याप्त इतिहास नहीं — हम हर दिन कीमत दर्ज करते हैं, तो यह चार्ट धीरे-धीरे भरेगा।",
    "Not sold officially in India.": "भारत में आधिकारिक रूप से नहीं बिकते।",
    "Notes": "टिप्पणी",
    "Nothing on your watchlist yet": "आपकी वॉचलिस्ट में अभी कुछ नहीं",
    "Offers in India": "भारत में ऑफ़र",
    "On sale right now (official store)": "अभी सेल में (आधिकारिक स्टोर)",
    "One price is entered by hand": "एक कीमत हाथ से डाली गई है",
    "Partly live · {when}": "आंशिक लाइव · {when}",
    "Paying abroad:": "विदेश में भुगतान:",
    "Price data not loaded — run scripts/update_prices.py": "कीमतें लोड नहीं हुईं",
    "Price drop on {n} watched item": "नज़र वाले {n} प्रोडक्ट की कीमत गिरी",
    "Price drop on {n} watched items": "नज़र वाले {n} प्रोडक्ट की कीमत गिरी",
    "Price drop since you saved it:": "सेव करने के बाद कीमत गिरी:",
    "Price history": "कीमत का इतिहास",
    "Price sources": "कीमत के स्रोत",
    "Prices checked {when} from official stores in {n} countries": "{n} देशों के आधिकारिक स्टोर से कीमतें {when} जाँची गईं",
    "Prices marked “entered by hand” aren't checked automatically — confirm with the store before buying.": "“हाथ से डाली” कीमतें अपने-आप नहीं जाँची जातीं — खरीदने से पहले स्टोर से पुष्टि करें।",
    "Products show up here when a store price falls to its lowest in the last 30 days.": "जब किसी स्टोर की कीमत पिछले 30 दिनों में सबसे कम हो जाती है, तो प्रोडक्ट यहाँ दिखता है।",
    "Rate": "दर",
    "Rate from the last price update": "पिछले प्राइस अपडेट की दर",
    "Read from the official stores": "आधिकारिक स्टोर से ली गई",
    "Remove": "हटाएँ",
    "Remove from comparison": "तुलना से हटाएँ",
    "Removed from your watchlist": "वॉचलिस्ट से हटा दिया",
    "Sales tax added at checkout (0–10% by state)": "चेकआउट पर सेल्स टैक्स जुड़ता है (राज्य के हिसाब से 0–10%)",
    "Same items bought in India": "यही सामान भारत में",
    "Same items bought in India (with bank offers)": "यही सामान भारत में (बैंक ऑफ़र के साथ)",
    "Save {amt} buying in {where}": "{where} में खरीदकर {amt} बचाएँ",
    "Share": "शेयर करें",
    "Share this comparison": "यह तुलना शेयर करें",
    "Side-by-side comparison": "आमने-सामने तुलना",
    "Stop watching": "नज़र रखना बंद करें",
    "Store price": "स्टोर कीमत",
    "Tap ♥ on any product to watch its price — we'll flag drops when you come back.": "किसी भी प्रोडक्ट पर ♥ दबाएँ — कीमत गिरने पर आपके लौटने पर बताएँगे।",
    "Tax in shop price": "दुकान की कीमत में टैक्स",
    "These are compared country against country — ranked by total cost in rupees, with local tax, tourist VAT refunds and your forex fee. Tap a country to open its store.":
      "इनकी तुलना देश-से-देश होती है — रुपयों में कुल लागत के हिसाब से, स्थानीय टैक्स, टूरिस्ट VAT रिफ़ंड और आपके फ़ॉरेक्स शुल्क के साथ। स्टोर खोलने के लिए देश पर टैप करें।",
    "These are compared country against country — ranked by total cost in rupees, with local tax, tourist VAT refunds, your forex fee and Indian customs duty. Tap a country to open its store.":
      "इनकी तुलना देश-से-देश होती है — रुपयों में कुल लागत के हिसाब से, स्थानीय टैक्स, टूरिस्ट VAT रिफ़ंड, आपके फ़ॉरेक्स शुल्क और भारतीय कस्टम ड्यूटी के साथ। स्टोर खोलने के लिए देश पर टैप करें।",
    "This is above the {allow} duty-free allowance — with customs duty it would cost about {amt}.": "यह {allow} की ड्यूटी-फ़्री छूट से ज़्यादा है — कस्टम ड्यूटी के साथ लगभग {amt} पड़ेगा।",
    "Total cost": "कुल लागत",
    "Total landed cost": "कुल लागत (भारत पहुँचकर)",
    "Tourist refund": "टूरिस्ट रिफ़ंड",
    "Tourist {tax} refund": "टूरिस्ट {tax} रिफ़ंड",
    "Trip basket": "ट्रिप बास्केट",
    "Try a different search or category.": "कोई दूसरी खोज या कैटेगरी आज़माएँ।",
    "Use the bag button on any product to add it with the country you'd buy it in.": "किसी भी प्रोडक्ट पर बैग बटन दबाकर उसे उस देश के साथ जोड़ें जहाँ आप उसे खरीदेंगे।",
    "Variant": "वेरिएंट",
    "Was {was} in the last {n} days": "पिछले {n} दिनों में {was} था",
    "Watch price": "कीमत पर नज़र रखें",
    "Watching — we'll flag any price drop when you come back": "नज़र रख रहे हैं — आपके लौटने पर कीमत गिरी तो बताएँगे",
    "Where is it cheapest?": "सबसे सस्ता कहाँ?",
    "Will it work in India?": "क्या भारत में चलेगा?",
    "With bank offer": "बैंक ऑफ़र के साथ",
    "You can compare up to 4 products": "आप 4 प्रोडक्ट तक की तुलना कर सकते हैं",
    "You pay": "आप चुकाएँगे",
    "Your basket is empty": "आपकी बास्केट खाली है",
    "abroad": "विदेश में",
    "after refund": "रिफ़ंड के बाद",
    "after {amt} bank cashback": "{amt} बैंक कैशबैक के बाद",
    "cheaper in India ({pct})": "भारत में सस्ता ({pct})",
    "cheaper in {where} ({pct})": "{where} में सस्ता ({pct})",
    "cheaper to buy everything in India": "सब कुछ भारत में खरीदना सस्ता",
    "cheapest": "सबसे सस्ता",
    "entered by hand": "हाथ से डाली गई",
    "in {where}": "{where} में",
    "incl. customs": "कस्टम सहित",
    "incl. tax": "टैक्स सहित",
    "incl. {n}% GST": "{n}% GST सहित",
    "incl. {n}% {tax}": "{n}% {tax} सहित",
    "landed cost in ₹ · tap a country": "₹ में कुल लागत · देश पर टैप करें",
    "official store price": "आधिकारिक स्टोर कीमत",
    "pre-tax": "टैक्स से पहले",
    "saved by buying abroad": "विदेश में खरीदकर बचत",
    "store price incl. GST": "स्टोर कीमत, GST सहित",
    "unknown": "पता नहीं",
    "with tourist refunds": "टूरिस्ट रिफ़ंड सहित",
    "{amt} instant cashback on the official store with {banks} cards (orders of {min}+; limits per card apply). Read {when} from {link} — offers change often, so check before you buy.":
      "आधिकारिक स्टोर पर {banks} कार्ड से {amt} तुरंत कैशबैक ({min}+ के ऑर्डर पर; हर कार्ड की सीमा लागू)। {link} से {when} लिया गया — ऑफ़र अक्सर बदलते हैं, खरीदने से पहले जाँच लें।",
    "{amt} more than {where}": "{where} से {amt} ज़्यादा",
    "{amt} off with bank cards": "बैंक कार्ड से {amt} छूट",
    "{n} cheaper {where}": "{n} सस्ते {where}",
    "{n} d ago": "{n} दिन पहले",
    "{n} h ago": "{n} घंटे पहले",
    "{n} min ago": "{n} मिनट पहले",
    "{n} products": "{n} प्रोडक्ट",
    "{n} thing to know before buying in {where}": "{where} में खरीदने से पहले {n} ज़रूरी बात",
    "{n} things to know before buying in {where}": "{where} में खरीदने से पहले {n} ज़रूरी बातें",
    "{n}% {tax} included": "{n}% {tax} शामिल",
    "{where} list price": "{where} लिस्ट प्राइस",
    "{where} model": "{where} मॉडल",
    "{where} price": "{where} की कीमत",
    "{where} sale price right now": "{where} में अभी सेल कीमत",
    "~{n}% of price": "कीमत का ~{n}%",
    "…of which {tax}": "…जिसमें {tax}",
    "≈ Same": "≈ बराबर"
  };

  function get(k, d) { try { var v = localStorage.getItem("pb:" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function set(k, v) { try { localStorage.setItem("pb:" + k, JSON.stringify(v)); } catch (e) { /* private mode */ } }

  var nav = (navigator.language || "").toLowerCase();
  var lang = get("lang", nav.indexOf("hi") === 0 ? "hi" : "en");
  if (lang !== "hi") lang = "en";

  // tr("Save {amt}", {amt: "₹1,000"}) → the phrase in the current language, with values filled in
  function tr(s, vars) {
    var out = (lang === "hi" && Object.prototype.hasOwnProperty.call(HI, s)) ? HI[s] : String(s);
    if (!vars) return out;
    return out.replace(/\{(\w+)\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m; });
  }

  function apply(root) {
    document.documentElement.lang = lang === "hi" ? "hi" : "en";
    var els = (root || document).querySelectorAll("[data-i18n]");
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (!el.getAttribute("data-i18n")) el.setAttribute("data-i18n", el.textContent.trim());
      el.textContent = tr(el.getAttribute("data-i18n"));
    }
    var attrs = [["data-i18n-ph", "placeholder"], ["data-i18n-aria", "aria-label"], ["data-i18n-title", "title"]];
    for (var a = 0; a < attrs.length; a++) {
      var list = (root || document).querySelectorAll("[" + attrs[a][0] + "]");
      for (var j = 0; j < list.length; j++) {
        var e = list[j];
        if (!e.getAttribute(attrs[a][0])) e.setAttribute(attrs[a][0], e.getAttribute(attrs[a][1]) || "");
        e.setAttribute(attrs[a][1], tr(e.getAttribute(attrs[a][0])));
      }
    }
  }

  window.PB_I18N = {
    tr: tr,
    lang: function () { return lang; },
    set: function (l) { lang = l === "hi" ? "hi" : "en"; set("lang", lang); },
    apply: apply
  };
  apply(document);
})();
