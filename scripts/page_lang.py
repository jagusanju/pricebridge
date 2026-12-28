"""Hindi and Telugu product pages: /hi/p/<id>/ and /te/p/<id>/, plus a list of all products at /hi/ and /te/.

People search for prices in their own language, and search engines only see the app in English. These are short
pages made from the same prices and the same sums as the English ones (update_prices.py calls write_lang_pages).
Product names, sizes and prices stay as the stores write them. Country and menu names match i18n.js (tests check).
Sentences avoid grammar that depends on the product's name, so any name can go in.
"""
import html as htmlmod

LANG_NAME = {"en": "English", "hi": "हिंदी", "te": "తెలుగు"}
LANGS = ("hi", "te")

# catalog category → the site's category (data.js), in the order the list pages show them
GROUPS = [("phone", ("phone",)), ("tablet", ("tablet",)), ("computer", ("laptop", "desktop")), ("watch", ("wearable", "watch", "ring")),
          ("audio", ("audio", "mic")), ("camera", ("camera", "drone")), ("tv", ("tv",)), ("gaming", ("gaming",)), ("medical", ("medical",)),
          ("home", ("home",)), ("perfume", ("perfume",)), ("bags", ("bag",)), ("eyewear", ("eyewear",)), ("travel", ("travel", "accessory"))]

T = {
    "hi": {
        "and": " और ", "in": "भारत",
        "country": {"us": "अमेरिका", "ae": "दुबई", "sg": "सिंगापुर", "uk": "ब्रिटेन", "th": "थाईलैंड", "au": "ऑस्ट्रेलिया", "nz": "न्यूज़ीलैंड",
                    "ca": "कनाडा", "jp": "जापान", "fr": "फ़्रांस", "de": "जर्मनी", "it": "इटली", "es": "स्पेन", "hk": "हांगकांग", "my": "मलेशिया",
                    "vn": "वियतनाम", "kr": "कोरिया", "sa": "सऊदी"},
        "group": {"phone": "फ़ोन", "tablet": "टैबलेट", "computer": "कंप्यूटर", "watch": "घड़ियाँ और वियरेबल्स", "audio": "ऑडियो",
                  "camera": "कैमरे और ड्रोन", "tv": "स्मार्ट टीवी", "gaming": "गेमिंग", "medical": "मेडिकल उपकरण", "home": "Dyson और घर",
                  "perfume": "परफ़्यूम", "bags": "हैंडबैग", "eyewear": "धूप के चश्मे", "travel": "यात्रा और एक्सेसरीज़"},
        "nav": ["📱 इलेक्ट्रॉनिक्स", "🪙 सोना", "🥈 चाँदी", "⭐ सेलिब्रिटी स्टाइल", "💳 फ़ॉरेक्स कार्ड", "✈️ ट्रिप गाइड", "🧮 कीमत जाँचें", "🛃 कस्टम"],
        "skip": "सामग्री पर जाएँ", "sections": "मेनू", "theme": "डार्क मोड बदलें", "home": "PriceBridge होम",
        "all": "← सभी प्रोडक्ट", "made": "समझदार खरीदारों के लिए",
        "about": ["हमारे बारे में", "संपर्क", "प्राइवेसी", "हमारी कमाई"],
        "title": "{name} की कीमत: भारत, {where} में कितनी? | PriceBridge",
        "h1": "{name} की कीमत: भारत और विदेश में, रुपयों में",
        "desc_in": "{name} ({label}): भारत में कीमत {price}.",
        "desc_nii": "{name} की आधिकारिक बिक्री भारत में नहीं होती.",
        "desc_quick": "{quick} (टैक्स, टूरिस्ट रिफ़ंड और कार्ड फ़ीस के साथ).",
        "ban": "विदेश से न ख़रीदें: भारत में ड्रोन लाने पर रोक है और कस्टम इन्हें आमतौर पर ज़ब्त कर लेता है.",
        "nii": "भारत में आधिकारिक बिक्री नहीं होती. विदेश में सबसे कम खर्च {where} में है: कस्टम ड्यूटी के साथ लगभग {total}.",
        "yes": "हाँ, {where} में ख़रीदना सस्ता है: कस्टम ड्यूटी जोड़ने के बाद भी लगभग {save} की बचत.",
        "no": "नहीं, भारत में ख़रीदना ही सस्ता है. सबसे सस्ते देश ({where}) में भी कस्टम ड्यूटी के साथ लगभग {more} ज़्यादा लगेंगे.",
        "th_country": "देश", "th_price": "स्टोर कीमत ({label})", "th_pay": "कुल खर्च, रुपयों में",
        "more": "{n} और देश दिखाएँ", "less": "कम दिखाएँ",
        "cta": "टैक्स और कस्टम के साथ पूरी तुलना देखें →",
        "compat": "ख़रीदने से पहले पूरी तुलना में देख लें कि विदेशी मॉडल भारत में ठीक से चलेगा या नहीं. वारंटी भी अक्सर उसी देश में चलती है जहाँ से ख़रीदा हो.",
        "h_countries": "हर देश में {name} की कीमत",
        "h_country": "{where} में {name} की कीमत",
        "line": "स्टोर कीमत {price} है. {tax} {fee}% कार्ड फ़ीस मिलाकर कुल खर्च लगभग {x} है{cmp}.",
        "less_than": ", यानी भारत से {d} कम", "more_than": ", यानी भारत से {d} ज़्यादा", "same": ", यानी भारत के लगभग बराबर",
        "tax_none": "इस पर अलग से टैक्स नहीं लगता.", "tax_sales": "इस पर {rate}% सेल्स टैक्स अलग से लगता है.",
        "tax_refund": "इसमें {rate}% {tax} शामिल है, जिसका कुछ हिस्सा टूरिस्ट वापस ले सकते हैं.", "tax_in": "इसमें {rate}% {tax} शामिल है, जो इस ख़रीद पर वापस नहीं मिलता.",
        "h_faq": "अक्सर पूछे जाने वाले सवाल",
        "q_cheap": "किस देश में {name} की कीमत सबसे कम है?",
        "a_cheap": "जिन {n} देशों की हमने तुलना की, उनमें सबसे कम खर्च {where} में है: लगभग {x} (कस्टम ड्यूटी से पहले).",
        "a_cheap_in": "भारत में. विदेश में सबसे कम खर्च {where} में है: लगभग {x} (कस्टम ड्यूटी से पहले).",
        "q_duty": "विदेश से {name} लाने पर कितनी कस्टम ड्यूटी लगेगी?",
        "duty_laptop": "एक नए लैपटॉप पर कुछ नहीं: 18 साल या उससे बड़ा हर यात्री एक नया लैपटॉप ड्यूटी-फ़्री ला सकता है (Baggage Rules 2026).",
        "duty_tv": "टीवी पर ड्यूटी-फ़्री छूट नहीं मिलती, इसलिए पूरी कीमत का लगभग {rate}% लगता है: {x} पर लगभग {duty}.",
        "duty_none": "हर वयस्क {allow} तक का नया सामान ड्यूटी-फ़्री ला सकता है. लगभग {x} का यह सामान उस सीमा में है, इसलिए अगर साथ में कुछ और नया न हो तो ड्यूटी नहीं लगेगी.",
        "duty_some": "हर वयस्क {allow} तक का नया सामान ड्यूटी-फ़्री ला सकता है. लगभग {x} का यह सामान उस सीमा से ऊपर है, इसलिए ऊपर की रकम पर {rate}% के हिसाब से लगभग {duty} ड्यूटी लगेगी.",
        "small": "कीमतें आधिकारिक स्टोर से, {stamp} UTC को जाँची गईं. कुल खर्च में वहाँ का टैक्स (अमेरिका के लिए कैलिफ़ोर्निया, कनाडा के लिए ओंटारियो), टूरिस्ट रिफ़ंड और {fee}% कार्ड फ़ीस गिनी गई है; कस्टम ड्यूटी नहीं. ★ = विदेश में सबसे सस्ता.",
        "list_title": "भारत बनाम विदेश: फ़ोन, लैपटॉप और गैजेट की कीमतें रुपयों में | PriceBridge",
        "list_h1": "भारत और विदेश की कीमतें, रुपयों में",
        "list_desc": "iPhone, MacBook, Galaxy, कैमरे और दूसरे गैजेट भारत में सस्ते हैं या दुबई, अमेरिका, सिंगापुर और थाईलैंड में? टैक्स, रिफ़ंड और कार्ड फ़ीस के साथ तुलना.",
        "list_in": "भारत में {price}", "list_nii": "भारत में नहीं बिकता", "list_best": "विदेश में सबसे कम: {where}, लगभग {x}", "list_ban": "विदेश से लाने पर रोक",
        "list_cta": "सभी कीमतों की तुलना हिंदी में खोलें →",
        "tax_name": {"jp": "कंज़म्पशन टैक्स"},
    },
    "te": {
        "and": ", ", "in": "భారత్",
        "country": {"us": "అమెరికా", "ae": "దుబాయ్", "sg": "సింగపూర్", "uk": "బ్రిటన్", "th": "థాయ్‌లాండ్", "au": "ఆస్ట్రేలియా", "nz": "న్యూజిలాండ్",
                    "ca": "కెనడా", "jp": "జపాన్", "fr": "ఫ్రాన్స్", "de": "జర్మనీ", "it": "ఇటలీ", "es": "స్పెయిన్", "hk": "హాంగ్ కాంగ్", "my": "మలేషియా",
                    "vn": "వియత్నాం", "kr": "కొరియా", "sa": "సౌదీ"},
        "group": {"phone": "ఫోన్లు", "tablet": "టాబ్లెట్లు", "computer": "కంప్యూటర్లు", "watch": "వాచీలు & వేరబుల్స్", "audio": "ఆడియో",
                  "camera": "కెమెరాలు & డ్రోన్లు", "tv": "స్మార్ట్ టీవీలు", "gaming": "గేమింగ్", "medical": "వైద్య పరికరాలు", "home": "Dyson & ఇల్లు",
                  "perfume": "పర్‌ఫ్యూమ్", "bags": "హ్యాండ్‌బ్యాగ్‌లు", "eyewear": "సన్‌గ్లాసెస్", "travel": "ట్రావెల్ & యాక్సెసరీలు"},
        "nav": ["📱 ఎలక్ట్రానిక్స్", "🪙 బంగారం", "🥈 వెండి", "⭐ సెలబ్రిటీ స్టైల్", "💳 ఫారెక్స్ కార్డులు", "✈️ ట్రిప్ గైడ్‌లు", "🧮 ధర చూడండి", "🛃 కస్టమ్స్"],
        "skip": "కంటెంట్‌కు వెళ్ళండి", "sections": "మెనూ", "theme": "డార్క్ మోడ్ మార్చండి", "home": "PriceBridge హోమ్",
        "all": "← అన్ని ఉత్పత్తులు", "made": "తెలివైన కొనుగోలుదారుల కోసం",
        "about": ["మా గురించి", "సంప్రదించండి", "గోప్యత", "మా ఆదాయం"],
        "title": "{name} ధర: భారత్, {where} ధరలు రూపాయల్లో | PriceBridge",
        "h1": "{name} ధర: భారత్‌లో, విదేశాల్లో, రూపాయల్లో",
        "desc_in": "{name} ({label}): భారత్‌లో ధర {price}.",
        "desc_nii": "{name} భారత్‌లో అధికారికంగా అమ్మడం లేదు.",
        "desc_quick": "{quick} (పన్ను, టూరిస్ట్ రిఫండ్, కార్డు ఫీజుతో కలిపి).",
        "ban": "విదేశాల్లో కొనవద్దు: భారత్‌కు డ్రోన్లు తీసుకురావడం నిషేధం. కస్టమ్స్ సాధారణంగా వీటిని స్వాధీనం చేసుకుంటుంది.",
        "nii": "భారత్‌లో అధికారికంగా అమ్మడం లేదు. విదేశాల్లో అతి తక్కువ ఖర్చు {where}: కస్టమ్స్ డ్యూటీతో కలిపి సుమారు {total}.",
        "yes": "అవును, విదేశాల్లో కొంటే చౌక ({where}): కస్టమ్స్ డ్యూటీ కలిపినా సుమారు {save} ఆదా.",
        "no": "కాదు, భారత్‌లో కొనడమే చౌక. విదేశాల్లో అతి చౌకైన చోట ({where}) కూడా కస్టమ్స్ డ్యూటీతో కలిపి సుమారు {more} ఎక్కువ అవుతుంది.",
        "th_country": "దేశం", "th_price": "స్టోర్ ధర ({label})", "th_pay": "మొత్తం ఖర్చు, రూపాయల్లో",
        "more": "మరో {n} దేశాలు చూపించు", "less": "తక్కువ చూపించు",
        "cta": "పన్నులు, కస్టమ్స్‌తో పూర్తి పోలిక చూడండి →",
        "compat": "కొనే ముందు విదేశీ మోడల్ భారత్‌లో సరిగ్గా పనిచేస్తుందో లేదో పూర్తి పోలికలో చూడండి. వారంటీ కూడా తరచుగా కొన్న దేశంలోనే చెల్లుతుంది.",
        "h_countries": "ప్రతి దేశంలో {name} ధర",
        "h_country": "{name} ధర: {where}",
        "line": "స్టోర్ ధర {price}. {tax} {fee}% కార్డు ఫీజుతో కలిపి మొత్తం ఖర్చు సుమారు {x}{cmp}.",
        "less_than": ", అంటే భారత్ కంటే {d} తక్కువ", "more_than": ", అంటే భారత్ కంటే {d} ఎక్కువ", "same": ", అంటే దాదాపు భారత్ ధరే",
        "tax_none": "దీనిపై విడిగా పన్ను లేదు.", "tax_sales": "దీనిపై {rate}% సేల్స్ ట్యాక్స్ విడిగా పడుతుంది.",
        "tax_refund": "ఇందులో {rate}% {tax} ఉంది; అందులో కొంత భాగాన్ని టూరిస్టులు తిరిగి పొందవచ్చు.", "tax_in": "ఇందులో {rate}% {tax} ఉంది; ఈ కొనుగోలుపై అది తిరిగి రాదు.",
        "h_faq": "తరచుగా అడిగే ప్రశ్నలు",
        "q_cheap": "{name} ఏ దేశంలో అతి తక్కువ ధరకు దొరుకుతుంది?",
        "a_cheap": "మేము పోల్చిన {n} దేశాల్లో అతి తక్కువ ఖర్చు {where}: సుమారు {x} (కస్టమ్స్ డ్యూటీకి ముందు).",
        "a_cheap_in": "భారత్‌లో. విదేశాల్లో అతి తక్కువ ఖర్చు {where}: సుమారు {x} (కస్టమ్స్ డ్యూటీకి ముందు).",
        "q_duty": "విదేశాల నుంచి {name} తెస్తే కస్టమ్స్ డ్యూటీ ఎంత?",
        "duty_laptop": "ఒక కొత్త ల్యాప్‌టాప్‌పై ఏమీ లేదు: 18 ఏళ్లు నిండిన ప్రతి ప్రయాణికుడు ఒక కొత్త ల్యాప్‌టాప్ డ్యూటీ-ఫ్రీగా తేవచ్చు (Baggage Rules 2026).",
        "duty_tv": "టీవీలకు డ్యూటీ-ఫ్రీ మినహాయింపు లేదు, కాబట్టి పూర్తి ధరపై సుమారు {rate}% పడుతుంది: {x} పై సుమారు {duty}.",
        "duty_none": "ప్రతి పెద్దవారు {allow} వరకు కొత్త వస్తువులు డ్యూటీ-ఫ్రీగా తేవచ్చు. సుమారు {x} విలువైన ఇది ఆ పరిమితిలోనే ఉంది, కాబట్టి వేరే కొత్త వస్తువులు లేకపోతే డ్యూటీ ఉండదు.",
        "duty_some": "ప్రతి పెద్దవారు {allow} వరకు కొత్త వస్తువులు డ్యూటీ-ఫ్రీగా తేవచ్చు. సుమారు {x} విలువైన ఇది ఆ పరిమితి దాటుతుంది, కాబట్టి దాటిన మొత్తంపై {rate}% చొప్పున సుమారు {duty} డ్యూటీ పడుతుంది.",
        "small": "ధరలు అధికారిక స్టోర్ల నుంచి, {stamp} UTC న చూసినవి. మొత్తం ఖర్చులో అక్కడి పన్ను (అమెరికాకు కాలిఫోర్నియా, కెనడాకు ఒంటారియో), టూరిస్ట్ రిఫండ్, {fee}% కార్డు ఫీజు ఉన్నాయి; కస్టమ్స్ డ్యూటీ లేదు. ★ = విదేశాల్లో అతి చౌక.",
        "list_title": "భారత్ vs విదేశాలు: ఫోన్లు, ల్యాప్‌టాప్‌లు, గ్యాడ్జెట్ల ధరలు రూపాయల్లో | PriceBridge",
        "list_h1": "భారత్, విదేశాల ధరలు రూపాయల్లో",
        "list_desc": "iPhone, MacBook, Galaxy, కెమెరాలు, ఇతర గ్యాడ్జెట్లు భారత్‌లో చౌకా, లేక దుబాయ్, అమెరికా, సింగపూర్, థాయ్‌లాండ్‌లో చౌకా? పన్ను, రిఫండ్, కార్డు ఫీజుతో పోలిక.",
        "list_in": "భారత్‌లో {price}", "list_nii": "భారత్‌లో అమ్మడం లేదు", "list_best": "విదేశాల్లో అతి తక్కువ: {where}, సుమారు {x}", "list_ban": "విదేశాల నుంచి తేవడం నిషేధం",
        "list_cta": "అన్ని ధరల పోలికను తెలుగులో తెరవండి →",
        "tax_name": {"jp": "కన్సంప్షన్ ట్యాక్స్"},
    },
}


def lang_url(lang, pid=None):
    base = "/" if lang == "en" else f"/{lang}/"
    return f"{base}p/{pid}/" if pid else base


def hreflang(site, pid=None):
    """Tells search engines which page is the same thing in another language."""
    tags = [f'<link rel="alternate" hreflang="{x}" href="{site}{lang_url(x, pid)}">' for x in ("en",) + LANGS]
    return "\n".join(tags + [f'<link rel="alternate" hreflang="x-default" href="{site}{lang_url("en", pid)}">'])


def lang_links(current, pid=None):
    return " · ".join(f'<a href="{lang_url(x, pid)}" lang="{x}" hreflang="{x}">{LANG_NAME[x]}</a>' for x in ("en",) + LANGS if x != current)


def write_lang_pages(u, products, fx, stamp):
    """u: the update_prices module (its helpers, rules and page shell). Returns the new pages' addresses."""
    urls = []
    for lang in LANGS:
        urls.append(u.SITE + lang_url(lang))
        u.write_file(lang, list_page(u, lang, products, fx, stamp))
        for p in products:
            u.write_file(f"{lang}/p/{p['id']}", product_page(u, lang, p, fx, stamp))
            urls.append(u.SITE + lang_url(lang, p["id"]))
    return urls


def shell(u, lang, title, desc, pid, body, lds=(), image=None):
    e, t = htmlmod.escape, T[lang]
    url = u.SITE + lang_url(lang, pid)
    top = u.site_top("" if pid else "/")
    # The shared header, in this language
    for (_, label), mine in zip(u.SITE_NAV, t["nav"]):
        top = top.replace(f">{label}</a>", f">{mine}</a>")
    for en, mine in (("Skip to content", t["skip"]), ('"PriceBridge home"', f'"{t["home"]}"'), ('"Toggle dark mode"', f'"{t["theme"]}"'), ('"Sections"', f'"{t["sections"]}"')):
        top = top.replace(en, mine)
    top = top.replace('href="/"', f'href="/?lang={lang}"')
    ld = "".join(f'<script type="application/ld+json">{u.ld_json(x)}</script>\n' for x in lds)
    return f"""<!doctype html>
<html lang="{lang}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
{u.PAGE_SECURITY}
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
{hreflang(u.SITE, pid)}
<meta property="og:type" content="website"><meta property="og:site_name" content="PriceBridge">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{e(image or u.SITE + '/og-image.png')}">
<meta name="twitter:card" content="summary_large_image">
{ld}{u.SITE_HEAD}
</head>{top}
{body}
</main>
<footer class="footer"><div class="container">© <span id="year">2026</span> PriceBridge · {e(t['made'])} · {lang_links(lang, pid)}<br>{' · '.join(f'<a href="/{page}.html">{e(word)}</a>' for page, word in zip(('about', 'contact', 'privacy', 'disclosure'), t['about']))}</div></footer>
<script src="/page.js?v={u.PAGES_V}"></script>
</body></html>
"""


def tax_line(u, t, cc, a, no_tax):
    included, vat, refund, sales = (True, 0, None, None) if no_tax else u.TAX_RULES[cc]
    if not included:
        return t["tax_sales"].format(rate=f"{u.DEFAULT_SALES_TAX[sales]:g}")
    if not vat:
        return t["tax_none"]
    back = refund and a >= refund[2] and a * vat / (100 + vat) * refund[0] > refund[1]
    tax = t["tax_name"].get(cc) or u.TAX_NAME.get(cc, "VAT")
    return t["tax_refund" if back else "tax_in"].format(rate=vat, tax=tax)


def duty_line(u, t, p, x):
    kind = p.get("customs")
    duty = u.duty_inr(x, kind)
    key = "ban" if p.get("importBan") else f"duty_{kind}" if kind else "duty_some" if duty else "duty_none"
    return t[key].format(rate=f"{u.CUSTOMS_DUTY:g}", allow=u.money("in", u.CUSTOMS_ALLOWANCE_INR), x=u.money("in", x), duty=u.money("in", duty))


def facts(u, p, fx):
    """Every country abroad with a price for the first variant, most-searched first."""
    return [f for f in (u.route_facts(p, cc, fx) for cc in u.SEARCH_ORDER) if f]


def product_page(u, lang, p, fx, stamp):
    e, t = htmlmod.escape, T[lang]
    name, label = p["name"], p["variants"][0]["label"]
    where = t["country"]
    rows = facts(u, p, fx)
    in_price = p["variants"][0]["p"].get("in", {}).get("a")
    ref = None if p.get("notInIndia") else in_price
    quick = ", ".join(f"{where[f['cc']]} {u.money(f['cc'], f['a'])} ≈ {u.money('in', f['x'])}" for f in rows[:3])
    title = t["title"].format(name=name, where=t["and"].join([", ".join(where[f["cc"]] for f in rows[:2])] + [where[f["cc"]] for f in rows[2:3]]) or t["in"])
    desc = (t["desc_in"].format(name=name, label=label, price=u.money("in", ref)) if ref else t["desc_nii"].format(name=name)) \
        + (" " + t["desc_quick"].format(quick=quick) if quick else "")

    verdict, cls, faq, table, sections = "", "", [], "", []
    if rows:
        best = min(rows, key=lambda f: f["x"])                    # cheapest in the shop (the ★), before customs
        home = min(rows, key=lambda f: f["total"])                # cheapest once it's in India
        if p.get("importBan"):
            verdict, cls = t["ban"], "no"
        elif not ref:
            verdict = t["nii"].format(where=where[home["cc"]], total=u.money("in", home["total"]))
        elif home["save"] > 0:
            verdict, cls = t["yes"].format(where=where[home["cc"]], save=u.money("in", home["save"])), "yes"
        else:
            verdict, cls = t["no"].format(where=where[home["cc"]], more=u.money("in", -home["save"])), "no"
        cheap = "a_cheap_in" if ref and best["x"] >= ref else "a_cheap"
        faq = [(t["q_cheap"].format(name=name), t[cheap].format(n=len(rows) + (1 if ref else 0), where=where[best["cc"]], x=u.money("in", best["x"]))),
               (t["q_duty"].format(name=name), duty_line(u, t, p, home["x"]))]
        cells = [(t["in"], u.money("in", ref), "—")] if ref else []
        cells += [(where[f["cc"]] + (" ★" if f is best else ""), u.money(f["cc"], f["a"]), u.money("in", f["x"])) for f in sorted(rows, key=lambda f: f["x"])]
        extra = max(0, len(cells) - u.TABLE_SHOWN)
        table = (f"<table><tr><th>{e(t['th_country'])}</th><th>{e(t['th_price'].format(label=label))}</th><th>{e(t['th_pay'])}</th></tr>"
                 + "".join(f"<tr{' hidden' if i >= u.TABLE_SHOWN else ''}>" + "".join(f"<td>{e(c)}</td>" for c in row) + "</tr>" for i, row in enumerate(cells)) + "</table>")
        if extra:
            table += (f'\n<button class="btn more" type="button" data-more data-less="{e(t["less"])}" aria-expanded="false">'
                      f'{e(t["more"].format(n=extra))}</button>')
        for f in rows:
            cmp = ""
            if ref:
                d = f["x"] - ref
                cmp = t["same"] if abs(d) < ref * 0.01 else t["less_than" if d < 0 else "more_than"].format(d=u.money("in", abs(d)))
            line = t["line"].format(price=u.money(f["cc"], f["a"]), tax=tax_line(u, t, f["cc"], f["a"], f["nt"]),
                                    fee=u.DEFAULT_CARD_FEE, x=u.money("in", f["x"]), cmp=cmp)
            sections.append(f"<h3>{e(t['h_country'].format(name=name, where=where[f['cc']]))}</h3>\n<p>{e(line)}</p>")
    shown = u.COUNTRIES_SHOWN
    countries = ""
    if sections:
        countries = f"<h2>{e(t['h_countries'].format(name=name))}</h2>\n" + "\n".join(sections[:shown])
        if sections[shown:]:
            countries += (f'\n<details class="more"><summary class="btn"><span>{e(t["more"].format(n=len(sections) - shown))}</span><span>{e(t["less"])}</span></summary>\n'
                          + "\n".join(sections[shown:]) + "\n</details>")
    image = f'<img src="{e(p["image"])}" alt="{e(name)}" width="800" height="420">' if p.get("image") else ""
    compat = f"<p>⚠️ {e(t['compat'])}</p>" if any(c.get("level") in ("warn", "no") for c in p.get("compat", [])) and not p.get("importBan") else ""
    body = f"""<p class="crumbs"><a href="{lang_url(lang)}">{e(t['all'])}</a> · {lang_links(lang, p['id'])}</p>
<h1>{e(t['h1'].format(name=name))}</h1>
{image}
<p class="verdict {cls}">{e(verdict)}</p>
<p>{e(desc)}</p>
{table}
<p><a class="btn btn--primary" href="/?lang={lang}#p={e(p['id'])}">{e(t['cta'])}</a></p>
{compat}
{countries}
<h2>{e(t['h_faq'])}</h2>
{"".join(f"<h3>{e(q)}</h3>{chr(10)}<p>{e(a)}</p>{chr(10)}" for q, a in faq)}<p><small>{e(t['small'].format(stamp=stamp[:16].replace('T', ' '), fee=u.DEFAULT_CARD_FEE))}</small></p>"""
    return shell(u, lang, title, desc, p["id"], body, [u.faq_ld(faq)] if faq else [], p.get("image"))


def list_page(u, lang, products, fx, stamp):
    e, t = htmlmod.escape, T[lang]

    def item(p):
        rows = facts(u, p, fx)
        in_price = p["variants"][0]["p"].get("in", {}).get("a")
        bits = [t["list_nii"] if p.get("notInIndia") or not in_price else t["list_in"].format(price=u.money("in", in_price))]
        if p.get("importBan"):
            bits.append(t["list_ban"])
        elif rows:
            best = min(rows, key=lambda f: f["x"])
            bits.append(t["list_best"].format(where=t["country"][best["cc"]], x=u.money("in", best["x"])))
        return f'<li><a href="{lang_url(lang, p["id"])}">{e(p["name"])}</a>: {e(" · ".join(bits))}</li>'

    parts, seen = [], set()
    for group, cats in GROUPS:
        items = [p for p in products if p.get("category") in cats]
        seen |= {p["id"] for p in items}
        if items:
            parts.append(f"<h2>{e(t['group'][group])}</h2>\n<ul>{''.join(item(p) for p in items)}</ul>")
    rest = [p for p in products if p["id"] not in seen]            # a new kind of product: still listed
    if rest:
        parts.append(f"<ul>{''.join(item(p) for p in rest)}</ul>")
    body = f"""<p class="crumbs">{lang_links(lang)}</p>
<h1>{e(t['list_h1'])}</h1>
<p>{e(t['list_desc'])}</p>
<p><a class="btn btn--primary" href="/?lang={lang}">{e(t['list_cta'])}</a></p>
{chr(10).join(parts)}
<p><small>{e(t['small'].format(stamp=stamp[:16].replace('T', ' '), fee=u.DEFAULT_CARD_FEE).replace(' ★ = ' + t['small'].split(' ★ = ')[1], ''))}</small></p>"""
    return shell(u, lang, t["list_title"], t["list_desc"], None, body)
