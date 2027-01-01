// Celebrity style (celebrities.html): watches, bags and shoes Indian celebrities were seen with,
// as reported by the linked publications. Prices are the publication's figures, not ours.
// `compare`: a product id on the main page with live India-vs-abroad prices for the same model.
// `similar`: a product id for a comparable, more affordable alternative.
(() => {
  "use strict";
  const ESQ = "Esquire India", OL = "Outlook Luxe", ELLE = "Elle India", FB = "Filmibeat";
  const S = {
    kohli: { pub: ESQ, date: "2026-09-30", url: "https://www.esquireindia.co.in/style/watches-and-jewellery/virat-kohli-watch-collection-from-rolex-to-patek-phillipe-6-timepieces-indian-cricketer-owns" },
    gill: { pub: ESQ, date: "2026-07-08", url: "https://www.esquireindia.co.in/style/watches-and-jewellery/shubman-gill-watch-collection" },
    hardik: { pub: ESQ, date: "2025-11-19", url: "https://www.esquireindia.co.in/style/watches-and-jewellery/hardik-pandya-wore-million-dollar-watch-playing-india-vs-pakistan-match" },
    ranbir: { pub: OL, date: "2026-10-16", url: "https://luxe.outlookindia.com/watches-jewellery/watches/ranbir-kapoor-wears-an-inr-78-lakh-jacob-co-watch-at-ramayana-event-in-bengaluru" },
    srk: { pub: ESQ, date: "2026-09-15", url: "https://www.esquireindia.co.in/style/watches-and-jewellery/inside-shah-rukh-khans-luxury-watch-collection-rolex-richard-mille-patek-philippe-and-more" },
    abhishek: { pub: ESQ, date: "2026-09-21", url: "https://www.esquireindia.co.in/style/watches-and-jewellery/6-rolex-franck-muller-audemars-piguet-hublot-watches-abhishek-sharma-watch-collection-rolex-oyster-franck-muller-vanguard-yachting-hublot-big-bang-price" },
    alia: { pub: FB, date: "2026-07-01", url: "https://hindi.filmibeat.com/news/alia-bhatt-airport-look-decoding-price-of-luxury-gucci-bag-and-sneakers-2026-011-176753.html" },
    menbags: { pub: ESQ, date: "2026-10-03", url: "https://www.esquireindia.co.in/amp/story/style/kings-of-style/lamine-yamal-to-karan-johar-here-are-our-favourite-celeb-approved-mens-bags" },
    resale: { pub: ELLE, date: "2023-01-02", url: "https://elle.in/celebs-bag-collection-resale/" },
    sneakers: { pub: ELLE, date: "2022-02-24", url: "https://elle.in/bollywood-celebrities-sneakers/" },
    luxsneakers: { pub: OL, date: "2026-09-02", url: "https://luxe.outlookindia.com/fashion-beauty/accessories/five-luxury-sneakers-that-trade-hype-for-comfort" },
    // ---- South Indian cinema
    ntrRm: { pub: "Pinkvilla", date: "2025-03-12", url: "https://www.pinkvilla.com/entertainment/south/jr-ntr-turns-heads-in-rs-7-47-crore-richard-mille-watch-amid-war-2-shoot-in-mumbai-watch-1377030" },
    ntrPatek: { pub: "Siasat", date: "2023-08-23", url: "https://www.siasat.com/jr-ntr-wears-patek-philippe-watch-at-family-wedding-in-hyd-it-is-worth-rs-2675135" },
    alluCollection: { pub: "Koimoi", date: "2023-09-28", url: "https://koimoi.com/south-indian-cinema/allu-arjuns-watch-collection-revealed-from-15-lakhs-worth-breitling-navitimer-to-rolex-daytona-costing-rs-7-30-lakhs-the-pushpa-actors-luxury-timepieces-fit-for-royalty" },
    alluCasio: { pub: "Free Press Journal", date: "2025-11-26", url: "https://www.freepressjournal.in/lifestyle/allu-arjuns-affordable-watch-choice-will-shock-you-you-can-buy-it-too" },
    charan: { pub: "Koimoi", date: "2022-01-27", url: "https://koimoi.com/south-indian-cinema/ram-charans-expensive-watch-collection-30-watches-from-1-5-crores-richard-mille-to-1-25-crores-audemars-piguet-list-is-mind-blowing" },
    gulte: { pub: "Gulte", date: "2023-05-11", url: "https://www.gulte.com/movienews/240784/in-talk-chays-%E2%82%B941-lakhs-time-telling-machine" },
    vd: { pub: "Free Press Journal", date: "2026-03-05", url: "https://www.freepressjournal.in/lifestyle/vijay-deverakonda-dons-watch-worth-just-5-lakh-at-grand-wedding-reception-in-hyderabad-know-details" },
    mammootty: { pub: OL, date: "2026-11-18", url: "https://luxe.outlookindia.com/watches-jewellery/watches/operation-mole-star-mammoottys-watch-collection-a-look-at-his-luxury-timepieces" },
    samHermes: { pub: "Pinkvilla", date: "2025-05-31", url: "https://www.pinkvilla.com/fashion/CelebFashion/samantha-ruth-prabhu-styles-rs-2866364-hermes-bag-with-denim-jeans-getting-her-travel-fashion-right-at-airport-1390173" },
    samFendi: { pub: "BollywoodShaadis", date: "2023-09-07", url: "https://www.bollywoodshaadis.com/articles/samantha-ruth-prabhu-opts-for-a-casual-look-at-the-airport-styles-it-with-a-tote-worth-rs-2-lakhs-43993" },
    rashmika: { pub: "Pinkvilla", date: "2025-03-10", url: "https://www.pinkvilla.com/fashion/CelebFashion/rashmika-mandanna-loves-to-fly-in-luxury-and-this-red-hot-rs-274900-versace-bag-is-proof-1376678" },
    charanShoes: { pub: "BollywoodShaadis", date: "2023-06-04", url: "https://www.bollywoodshaadis.com/articles/ram-charan-flaunts-his-uber-cool-airport-style-statement-dons-quirky-missoni-shoes-worth-rs-33k-41059" },
    samSandals: { pub: "BollywoodShaadis", date: "2023-05-28", url: "https://www.bollywoodshaadis.com/amp-articles/samantha-ruth-gives-airport-fashion-goals-styles-her-casual-outfit-with-sandals-worth-rs-1-3-lakhs-40880" },
    southShoes: { pub: "Asianet Newsable", date: "2021-01-02", url: "https://newsable.asianetnews.com/gallery/lifestyle/allu-arjun-to-naga-chaitanya-south-superstars-and-their-luxurious-shoe-collection-ank-qmaivi" },
    vdSlippers: { pub: "Pinkvilla", date: "2022-07-25", url: "https://www.pinkvilla.com/entertainment/south/exclusive-vijay-deverakonda-wore-slippers-worth-rs-199-liger-trailer-launch-stylist-harmann-reveals-why" },
    watches2026: { pub: ESQ, date: "2026-12-11", url: "https://www.esquireindia.co.in/style/watches-and-jewellery/celebrity-watches-of-2026-srks-otsuka-ranbir-kapoors-jacob-co-chalamets-urban-jurgensen-more" },
    vdChelsea: { pub: "Pinkvilla", date: "2024-12-17", url: "https://www.pinkvilla.com/fashion/CelebFashion/vijay-deverakonda-steps-up-the-style-game-as-he-styles-his-formal-looks-with-a-cool-accessory-1363020" },
    diljitKolkata: { pub: ESQ, date: "2026-12-18", url: "https://www.esquireindia.co.in/style/watches-and-jewellery/diljit-dosanjh-kolkata-concert-audemars-piguet-royal-oak-watch-price-aura-india-tour-date" },
    bagsDec: { pub: ESQ, date: "2026-12-07", url: "https://www.esquireindia.co.in/style/grooming/celebrity-bags-spotted-in-december-2026-ranbir-kapoor-haaland-more" },
    kingPromo: { pub: "Free Press Journal", date: "2026-12-20", url: "https://www.freepressjournal.in/lifestyle/suhana-khan-keeps-it-floral-chic-at-king-promotional-event-as-shah-rukh-khan-flaunts-117-crore-patek-philippe-watch" },
    anil70: { pub: "Free Press Journal", date: "2026-12-24", url: "https://www.freepressjournal.in/lifestyle/shloka-ambanis-278-cr-watch-to-srks-555-cr-timepiece-luxury-takes-centre-stage-at-anil-kapoors-70th-birthday-bash" },
    salmanRm: { pub: "Free Press Journal", date: "2026-12-06", url: "https://www.freepressjournal.in/lifestyle/salman-khan-flaunts-46-crore-richard-mille-watch-as-he-steps-out-in-casual-blue-look" },
    ranbirJacob: { pub: ESQ, date: "2026-11-02", url: "https://www.esquireindia.co.in/style/watches-and-jewellery/ranbir-kapoor-wore-these-2-jacob-co-watches-worth-over-1-crore-during-ramayana-promotions" },
    kohliLange: { pub: "Free Press Journal", date: "2026-12-08", url: "https://www.freepressjournal.in/lifestyle/virat-kohli-flaunts-4351-lakh-luxurious-watch-in-casual-airport-look-know-more-about-his-timepiece" },
    nitaAp: { pub: "Free Press Journal", date: "2026-12-05", url: "https://www.freepressjournal.in/lifestyle/nita-ambani-pairs-jade-green-armani-ensemble-with-luxurious-watch-gifted-by-her-children" },
    sanyaRolex: { pub: "Free Press Journal", date: "2026-11-29", url: "https://www.freepressjournal.in/lifestyle/diljit-dosanjh-dons-225-crore-audemars-piguet-watch-during-mumbai-concert-sanya-malhotras-rolex-also-grabs-attention" },
    peaceHonours: { pub: "Free Press Journal", date: "2026-11-22", url: "https://www.freepressjournal.in/lifestyle/shah-rukh-khan-ranveer-singh-flaunt-luxury-watches-worth-nearly-5-crore-at-global-peace-honours-2026-in-mumbai" }
  };
  const SOUTH = new Set(["Jr NTR", "Allu Arjun", "Ram Charan", "Vijay Deverakonda", "Naga Chaitanya", "Akhil Akkineni", "Mammootty", "Samantha Ruth Prabhu", "Rashmika Mandanna"]);
  const LOOKS = [
    // ---- watches
    { who: "Virat Kohli", type: "watch", brand: "Cartier", item: "Santos de Cartier (large, steel)", price: "₹9,55,000", seen: "Part of his collection", src: S.kohli, compare: "cartier-santos-large" },
    { who: "Virat Kohli", type: "watch", brand: "Rolex", item: "Cosmograph Daytona", price: "₹16,40,000", seen: "Often seen on his wrist", src: S.kohli, img: "https://media.rolex.com/image/upload/q_auto/f_auto/c_limit,w_1000/v1/catalogue/2026/upright-c/m126500ln-0001", imgNote: "Steel model with white dial shown — the exact version wasn't reported" },
    { who: "Virat Kohli", type: "watch", brand: "Audemars Piguet", item: "Royal Oak Perpetual Calendar (ref. 15407OR)", price: "CHF 68,600 (about ₹78.3 lakh)", seen: "Instagram selfie, 2022", src: S.kohli, similar: "tissot-prx-powermatic-80" },
    { who: "Virat Kohli", type: "watch", brand: "A. Lange & Söhne", item: "Lange 1, white gold, blue dial", price: "About ₹43.51 lakh (reported)", seen: "Arriving in India ahead of the Sri Lanka ODIs, December 2026", src: S.kohliLange, img: "https://img.alange-soehne.com/open-graph-boxed-image-1/o-dpr-2/c80f95472eb39084b94f1e61acaac90258d9f53b.jpg" },
    { who: "Shubman Gill", type: "watch", brand: "Rolex", item: "Day-Date 40", price: "Over ₹44 lakh", seen: "Cricketer of the Year award and holidays", src: S.gill, img: "https://media.rolex.com/image/upload/q_auto/f_auto/c_limit,w_1000/v1/catalogue/2026/upright-c/m228238-0042", imgNote: "Yellow gold model shown — the exact version wasn't reported" },
    { who: "Shubman Gill", type: "watch", brand: "Rolex", item: "Cosmograph Daytona 'Tiffany dial' (ref. 126508)", price: "Not stated", seen: "A Nike campaign event", src: S.gill, img: "https://media.rolex.com/image/upload/q_auto/f_auto/c_limit,w_1000/v1/catalogue/2026/upright-c/m126508-0001", imgNote: "Same reference with Rolex's standard dial shown — his was reported with a 'Tiffany' dial" },
    { who: "Hardik Pandya", type: "watch", brand: "Richard Mille", item: "RM 67-02 Alexis Pinturault", price: "$380,000 (reported)", seen: "India vs Pakistan, ICC Champions Trophy, Dubai", src: S.hardik, img: "https://media.richardmille.com/wp-content/uploads/2019/01/11193419/RM-67-02-italy-667x1024.png?dpr=2&width=1000", imgNote: "Another edition of the RM 67-02 shown — his is the Alexis Pinturault edition" },
    { who: "Ranbir Kapoor", type: "watch", brand: "Jacob & Co.", item: "Epic X Ram Janmabhoomi, rose gold", price: "₹78 lakh", seen: "Ramayana event, Bengaluru", src: S.ranbir },
    { who: "Ranbir Kapoor", type: "watch", brand: "Jacob & Co.", item: "Epic X Sher-e-Punjab Edition (50 made)", price: "About ₹35,88,000", seen: "Ramayana pre-release event, Hyderabad", src: S.ranbirJacob },
    { who: "Shah Rukh Khan", type: "watch", brand: "Rolex", item: "Daytona, white gold, obsidian dial (ref. 126599TSA)", price: "About ₹13 crore (reported)", seen: "Joy Awards, Riyadh, 2026", src: S.srk },
    { who: "Shah Rukh Khan", type: "watch", brand: "Patek Philippe", item: "Grand Complication", price: "About $2.5 million (reported)", seen: "Met Gala red carpet", src: S.srk },
    { who: "Abhishek Sharma", type: "watch", brand: "Rolex", item: "Oyster Perpetual", price: "About ₹6.5 lakh", seen: "Reported to be in his collection", src: S.abhishek, img: "https://media.rolex.com/image/upload/q_auto/f_auto/c_limit,w_1000/v1/catalogue/2026/upright-c/m134300-0006", imgNote: "One Oyster Perpetual model shown — the exact version wasn't reported" },
    { who: "Abhishek Sharma", type: "watch", brand: "Audemars Piguet", item: "Royal Oak Jumbo Extra-Thin", price: "About ₹84.84 lakh", seen: "Reported to be in his collection", src: S.abhishek, similar: "tissot-prx-quartz", img: "https://dynamicmedia.audemarspiguet.com/is/image/audemarspiguet/watch-880?size=1000,0&fmt=png-alpha&dpr=off", imgNote: "Steel model shown — the exact version wasn't reported" },
    { who: "Diljit Dosanjh", type: "watch", brand: "Audemars Piguet", item: "Royal Oak, iced out (diamond-set)", price: "About ₹2.25 crore (reported)", seen: "Live show in Mumbai, 2026", src: S.watches2026, similar: "tissot-prx-powermatic-80" },
    { who: "Shah Rukh Khan", type: "watch", brand: "Patek Philippe", item: "Perpetual Calendar Chronograph, platinum with ruby bezel (ref. 5271/12P-010)", price: "About ₹5.55 crore (reported)", seen: "Anil Kapoor's 70th birthday party, Mumbai, December 2026", src: S.anil70, img: "https://patek-res.cloudinary.com/media/175566/51882" },
    { who: "Anil Kapoor", type: "watch", brand: "Audemars Piguet", item: "Royal Oak, steel, blue dial", price: "About ₹69.62 lakh (reported)", seen: "His 70th birthday party, Mumbai, December 2026", src: S.anil70, similar: "tissot-prx-powermatic-80", img: "https://dynamicmedia.audemarspiguet.com/is/image/audemarspiguet/watch-936?size=1000,0&fmt=png-alpha&dpr=off", imgNote: "Current steel model shown — the exact version wasn't reported" },
    { who: "Shloka Mehta Ambani", type: "watch", brand: "Audemars Piguet", item: "No. 1 Lady's quartz wristwatch-brooch, white gold with diamonds and rubies", price: "About ₹2.78 crore (reported)", seen: "Anil Kapoor's 70th birthday party, Mumbai, December 2026", src: S.anil70 },
    { who: "Shah Rukh Khan", type: "watch", brand: "Patek Philippe", item: "Aquanaut Travel Time, black dial", price: "About ₹1.17 crore (reported)", seen: "KING film promotions, December 2026", src: S.kingPromo, img: "https://patek-res.cloudinary.com/media/77242/51882", imgNote: "White gold model with blue-gray dial shown — the exact version wasn't reported" },
    { who: "Salman Khan", type: "watch", brand: "Richard Mille", item: "RM 67-02 'Alexis Pinturault' Quartz TPT", price: "About ₹4.66 crore (reported, from a Chrono24 listing)", seen: "Out in Mumbai, December 2026", src: S.salmanRm, img: "https://media.richardmille.com/wp-content/uploads/2019/01/11193419/RM-67-02-italy-667x1024.png?dpr=2&width=1000", imgNote: "Another edition of the RM 67-02 shown — his is the Alexis Pinturault edition" },
    { who: "Shah Rukh Khan", type: "watch", brand: "Audemars Piguet", item: "Royal Oak 'Jumbo' Extra-Thin, titanium and BMG, openworked dial", price: "About ₹3.49 crore (reported)", seen: "Global Peace Honours, Gateway of India, Mumbai, November 2026", src: S.peaceHonours, similar: "tissot-prx-powermatic-80", img: "https://dynamicmedia.audemarspiguet.com/is/image/audemarspiguet/watch-1214?size=1000,0&fmt=png-alpha&dpr=off", imgNote: "Matching model shown (ref. 16204XT) — the exact reference wasn't reported" },
    { who: "Ranveer Singh", type: "watch", brand: "Patek Philippe", item: "Aquanaut Chronograph, rose gold, brown dial (ref. 5968R-001)", price: "About ₹1.47 crore (reported)", seen: "Global Peace Honours, Gateway of India, Mumbai, November 2026", src: S.peaceHonours, img: "https://patek-res.cloudinary.com/media/5789/51882" },
    { who: "Diljit Dosanjh", type: "watch", brand: "Audemars Piguet", item: "Royal Oak Mini Frosted Gold Quartz, 23 mm, yellow gold (ref. 67630BA.GG.1312BA.01-C)", price: "US$41,100 list price (about ₹37.9 lakh)", seen: "Photos from Kolkata ahead of his Aura India Tour concert, December 2026", src: S.diljitKolkata, similar: "tissot-prx-quartz", img: "https://dynamicmedia.audemarspiguet.com/is/image/audemarspiguet/watch-1191?size=1000,0&fmt=png-alpha&dpr=off" },
    { who: "Nita Ambani", type: "watch", brand: "Audemars Piguet", item: "Rose-gold, diamond-set watch (model not named)", price: "Not stated", seen: "Audemars Piguet event, Jio World Plaza, Mumbai, December 2026", src: S.nitaAp },
    { who: "Sanya Malhotra", type: "watch", brand: "Rolex", item: "Day-Date 36", price: "About ₹16 lakh (estimate)", seen: "Diljit Dosanjh's Mumbai concert, November 2026", src: S.sanyaRolex, img: "https://media.rolex.com/image/upload/q_auto/f_auto/c_limit,w_1000/v1/catalogue/2026/upright-c/m128238-0045", imgNote: "Yellow gold model shown — the exact version wasn't reported" },
    { who: "Shah Rukh Khan", type: "watch", brand: "Ōtsuka", item: "Ōtsuka watch (model not named)", price: "Not stated", seen: "Instagram, 2026", src: S.watches2026 },
    // ---- bags
    { who: "Alia Bhatt", type: "bag", brand: "Gucci", item: "Gucci handbag (model not named)", price: "About ₹2,40,000 (estimate)", seen: "Mumbai airport, July 2026", src: S.alia },
    { who: "Ranbir Kapoor", type: "bag", brand: "Bottega Veneta", item: "Getaway Briefcase", price: "₹3,90,000", seen: "Carried with an Indian look, December 2026", src: S.bagsDec, img: "https://bottega-veneta.dam.kering.com/m/4cca1f2d74dfd960/Medium-766361V2HL18803_A.jpg?v=3", imgNote: "Black calfskin version shown — the exact colour wasn't reported" },
    { who: "Karan Aujla", type: "bag", brand: "Hermès", item: "HAC Birkin Multi Pocket bag", price: "Not stated", seen: "Instagram post", src: S.menbags },
    { who: "Karan Johar", type: "bag", brand: "Hermès", item: "HAC à Dos Multipockets backpack", price: "Not stated", seen: "Instagram, all-black look", src: S.menbags },
    { who: "Nita Ambani", type: "bag", brand: "Hermès", item: "Himalayan crocodile Birkin", price: "Launched at over $400,000", seen: "Reported to be in her collection", src: S.resale },
    // ---- shoes
    { who: "Alia Bhatt", type: "shoes", brand: "adidas x Gucci", item: "Sneakers (appear to be the adidas x Gucci collaboration)", price: "About ₹75,000 (estimate)", seen: "Mumbai airport, July 2026", src: S.alia },
    { who: "Janhvi Kapoor", type: "shoes", brand: "Balenciaga", item: "Triple S sneakers", price: "Roughly ₹95,000 in 2026", priceSrc: S.luxsneakers, seen: "Los Angeles", src: S.sneakers, img: "https://balenciaga.dam.kering.com/m/3854d991a1d9606c/Medium-524039W2FW19700_F.jpg?v=5", imgNote: "Beige shown — the colour wasn't reported" },
    { who: "Ranveer Singh", type: "shoes", brand: "adidas", item: "Dame 8", price: "Not stated", seen: "NBA All-Star game, 2022", src: S.sneakers },
    { who: "RajKummar Rao", type: "shoes", brand: "Nike", item: "Air Jordan 1 Retro High 'University Blue'", price: "Not stated", seen: "Badhaai Do promotions, 2022", src: S.sneakers },
    { who: "Diljit Dosanjh", type: "shoes", brand: "Bottega Veneta", item: "Puddle Bomber", price: "Not stated", seen: "His favourite pair (2022)", src: S.sneakers },
    { who: "Aditya Roy Kapur", type: "shoes", brand: "Dior", item: "B27 high-top sneakers", price: "Not stated", seen: "Street style (2022)", src: S.sneakers },
    // ---- South Indian cinema: watches
    { who: "Jr NTR", type: "watch", brand: "Richard Mille", item: "RM 40-01 Tourbillon McLaren Speedtail", price: "About ₹7.47 crore (reported)", seen: "Mumbai airport during the War 2 shoot, 2025", src: S.ntrRm, img: "https://media.richardmille.com/wp-content/uploads/2021/04/23170930/PWR-40-01.jpg?dpr=2&width=1000" },
    { who: "Jr NTR", type: "watch", brand: "Patek Philippe", item: "Grand Complication", price: "₹2.45 crore (reported)", seen: "Family wedding in Hyderabad, 2023", src: S.ntrPatek },
    { who: "Allu Arjun", type: "watch", brand: "Casio", item: "Vintage A700WG-9A", price: "₹5,295", seen: "Worn on many occasions", src: S.alluCasio, img: "https://www.casio.com/content/dam/casio/product-info/locales/in/en/timepiece/product/watch/A/A7/A70/A700WG-9A/assets/A700WG-9A.png" },
    { who: "Allu Arjun", type: "watch", brand: "Rolex", item: "Cosmograph Daytona, stainless steel", price: "₹7.30 lakh (reported)", seen: "Reported to be in his collection", src: S.alluCollection, img: "https://media.rolex.com/image/upload/q_auto/f_auto/c_limit,w_1000/v1/catalogue/2026/upright-c/m126500ln-0001", imgNote: "White dial shown — the dial wasn't reported" },
    { who: "Allu Arjun", type: "watch", brand: "Breitling", item: "Navitimer B01 Chronograph 43", price: "₹15.60 lakh (reported)", seen: "Reported to be in his collection", src: S.alluCollection, img: "https://www-breitling.eu.saleor.cloud/media/thumbnails/products/ab0138211b1p1-soldier_5ba1fffb_thumbnail_1024.webp", imgNote: "Black dial shown — the dial wasn't reported" },
    { who: "Allu Arjun", type: "watch", brand: "Cartier", item: "Santos 100 XL", price: "₹4.44 lakh (reported)", seen: "Reported to be in his collection", src: S.alluCollection, similar: "cartier-santos-large" },
    { who: "Ram Charan", type: "watch", brand: "Patek Philippe", item: "Nautilus Chronograph", price: "₹68 lakh (about ₹1 crore with import duty)", seen: "Reported to be in his collection", src: S.charan },
    { who: "Ram Charan", type: "watch", brand: "Audemars Piguet", item: "Royal Oak self-winding", price: "₹34 lakh (reported)", seen: "Spotted wearing it", src: S.gulte, similar: "tissot-prx-powermatic-80", img: "https://dynamicmedia.audemarspiguet.com/is/image/audemarspiguet/watch-936?size=1000,0&fmt=png-alpha&dpr=off", imgNote: "Current steel model shown — the exact version wasn't reported" },
    { who: "Vijay Deverakonda", type: "watch", brand: "Cartier", item: "Tank Must de Cartier", price: "About ₹5 lakh (reported)", seen: "Wedding reception, Hyderabad, March 2026", src: S.vd, img: "https://www.cartier.com/dam/rcq/car/23/88/11/8/2388118.jpeg.transform.carprodcard.jpeg", imgNote: "Large steel model shown — the exact version wasn't reported" },
    { who: "Naga Chaitanya", type: "watch", brand: "Audemars Piguet", item: "Royal Oak Chronograph", price: "₹41 lakh (reported)", seen: "Film promotions, 2023", src: S.gulte, similar: "tissot-prx-quartz", img: "https://dynamicmedia.audemarspiguet.com/is/image/audemarspiguet/watch-695?size=1000,0&fmt=png-alpha&dpr=off", imgNote: "Steel model with black dial shown — the exact version wasn't reported" },
    { who: "Akhil Akkineni", type: "watch", brand: "Patek Philippe", item: "Nautilus Annual Calendar (moon phase)", price: "About ₹1 crore (reported)", seen: "Reported in 2023", src: S.gulte },
    { who: "Mammootty", type: "watch", brand: "Patek Philippe", item: "Annual Calendar (ref. 5205R-011)", price: "Not stated", seen: "Associated with him in a 2026 feature", src: S.mammootty, img: "https://patek-res.cloudinary.com/media/175286/51882" },
    { who: "Mammootty", type: "watch", brand: "A. Lange & Söhne", item: "Zeitwerk Honeygold 'Lumen' (200 made)", price: "Not stated", seen: "Associated with him in a 2026 feature", src: S.mammootty, img: "https://img.alange-soehne.com/open-graph-boxed-image-1/o-dpr-2/83499aad4edb930da67c97b39a890b8d44544caa.jpg" },
    // ---- South Indian cinema: bags
    { who: "Samantha Ruth Prabhu", type: "bag", brand: "Hermès", item: "Hermès bag (model not named)", price: "₹28,66,364 (reported)", seen: "Mumbai airport, May 2025", src: S.samHermes },
    { who: "Samantha Ruth Prabhu", type: "bag", brand: "Fendi", item: "White leather tote with tortoiseshell handles", price: "About ₹2.22 lakh (RM 12,500)", seen: "Mumbai airport, September 2023", src: S.samFendi },
    { who: "Rashmika Mandanna", type: "bag", brand: "Versace", item: "Red Versace bag (model not named)", price: "₹2,74,900 (reported)", seen: "Airport look, 2025", src: S.rashmika },
    // ---- South Indian cinema: shoes
    { who: "Ram Charan", type: "shoes", brand: "Missoni", item: "Zig-zag knit slip-on shoes", price: "About ₹33,785 (US$410)", seen: "Jaipur airport, June 2023", src: S.charanShoes },
    { who: "Ram Charan", type: "shoes", brand: "Gucci", item: "Black sneakers", price: "₹72,818 (reported)", seen: "Photo shared online", src: S.charanShoes },
    { who: "Samantha Ruth Prabhu", type: "shoes", brand: "Louis Vuitton", item: "Pool Pillow sandals (monogram, mink fur)", price: "€1,490 (about ₹1.32 lakh)", seen: "Hyderabad airport, May 2023", src: S.samSandals },
    { who: "Vijay Deverakonda", type: "shoes", brand: "Gucci", item: "Chappals (worn with a blue kurta)", price: "₹45,000 (reported)", seen: "Reported in 2021", src: S.southShoes },
    { who: "Vijay Deverakonda", type: "shoes", brand: "Unbranded", item: "Basic rubber slippers", price: "₹199", seen: "Liger trailer launch, Mumbai, 2022", src: S.vdSlippers },
    { who: "Vijay Deverakonda", type: "shoes", brand: "Shutiq", item: "Tan leather Chelsea sneakers", price: "Not stated", seen: "White monochrome look, 2024", src: S.vdChelsea },
    { who: "Allu Arjun", type: "shoes", brand: "Salvatore Ferragamo", item: "Shoes (worn with a blue blazer)", price: "50,000 (as reported; currency not stated)", seen: "Reported in 2021", src: S.southShoes }
  ];
  for (const l of LOOKS) l.scene = SOUTH.has(l.who) ? "south" : "hindi";

  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u, fallback = "#") => { try { const x = new URL(u, location.href); return x.protocol === "https:" || x.origin === location.origin ? x.href : fallback; } catch { return fallback; } };
  const store = {
    get(k, d) { try { const v = localStorage.getItem("pb:" + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem("pb:" + k, JSON.stringify(v)); } catch { /* private mode */ } }
  };
  const products = Object.fromEntries(((window.PRICES || {}).products || []).map((p) => [p.id, p]));
  const fmtDate = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
  const ICON = { watch: "⌚", bag: "👜", shoes: "👟" };
  const measurable = (u) => typeof window.PB_MEASURABLE === "function" && window.PB_MEASURABLE(u);
  // Official product photo: the look's own (from the brand's site), or the photo of the identical
  // product on the main page. Never a photo of the celebrity.
  function photoHTML(l, cmp) {
    const src = l.img || (cmp && cmp.image) || "";
    return `<div class="media media--look">
      ${src ? `<img src="${esc(safeUrl(src, ""))}" alt="${esc(`${l.brand} ${l.item}`)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" ${measurable(src) ? 'crossorigin="anonymous" data-frame' : ""} data-hide-broken>` : ""}
      <div class="media__fallback"><span class="celeb__icon" aria-hidden="true">${ICON[l.type] || "✨"}</span></div>
    </div>${src && l.imgNote ? `<div class="celeb__imgnote">${esc(l.imgNote)}</div>` : ""}`;
  }
  const state = { type: "all", who: "all", scene: "all" };

  function cardHTML(l) {
    const cmp = l.compare && products[l.compare];
    const sim = l.similar && products[l.similar];
    return `<article class="card celeb" data-type="${esc(l.type)}">
      ${photoHTML(l, cmp)}
      <div class="celeb__head"><span class="celeb__icon" aria-hidden="true">${ICON[l.type] || "✨"}</span>
        <div><div class="card__brand">${esc(l.who)}</div><h3 class="card__name">${esc(l.brand)} ${esc(l.item)}</h3></div></div>
      <div class="row"><span>Reported price</span><span><b>${esc(l.price)}</b></span></div>
      <div class="row row--muted"><span>Seen</span><span>${esc(l.seen)}</span></div>
      <div class="celeb__src">Source: <a href="${esc(safeUrl(l.src.url))}" target="_blank" rel="noopener">${esc(l.src.pub)}, ${esc(fmtDate(l.src.date))} ↗</a>${l.priceSrc ? ` · price: <a href="${esc(safeUrl(l.priceSrc.url))}" target="_blank" rel="noopener">${esc(l.priceSrc.pub)} ↗</a>` : ""}</div>
      ${cmp ? `<a class="btn btn--primary btn--block" href="./#p=${encodeURIComponent(cmp.id)}">Compare India vs abroad →</a>` : ""}
      ${sim ? `<a class="btn btn--block" href="./#p=${encodeURIComponent(sim.id)}">Similar look for less: ${esc(sim.name)} →</a>` : ""}
    </article>`;
  }

  function render() {
    const list = LOOKS.filter((l) => (state.type === "all" || l.type === state.type) && (state.who === "all" || l.who === state.who) && (state.scene === "all" || l.scene === state.scene));
    $("#looks").innerHTML = list.map(cardHTML).join("");
    $("#lookCount").textContent = `${list.length} look${list.length === 1 ? "" : "s"}`;
    for (const b of document.querySelectorAll("#typeChips .chip")) b.setAttribute("aria-selected", String(b.dataset.type === state.type));
    for (const b of document.querySelectorAll("#sceneTabs .rtab")) b.setAttribute("aria-selected", String(b.dataset.scene === state.scene));
  }

  function init() {
    const counts = LOOKS.reduce((m, l) => ((m[l.type] = (m[l.type] || 0) + 1), m), {});
    $("#typeChips").innerHTML = [["all", "All", LOOKS.length], ["watch", "⌚ Watches", counts.watch], ["bag", "👜 Bags", counts.bag], ["shoes", "👟 Shoes", counts.shoes]]
      .map(([id, label, n]) => `<button class="chip" role="tab" data-type="${id}" aria-selected="false">${esc(label)}<span>${n || 0}</span></button>`).join("");
    const people = [...new Set(LOOKS.map((l) => l.who))].sort();
    $("#whoSelect").innerHTML = `<option value="all">Everyone</option>` + people.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("");
    $("#typeChips").addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (b) { state.type = b.dataset.type; render(); } });
    $("#whoSelect").addEventListener("change", (e) => { state.who = e.target.value; render(); });
    const n = (s) => LOOKS.filter((l) => l.scene === s).length;
    $("#sceneTabs").innerHTML = [["all", "🌍 All stars", LOOKS.length], ["hindi", "🎬 Bollywood & cricket", n("hindi")], ["south", "🌴 South Indian cinema", n("south")]]
      .map(([id, label, c]) => `<button class="rtab" role="tab" data-scene="${id}" aria-selected="false">${esc(label)}<span class="rtab__n">${c}</span></button>`).join("");
    $("#sceneTabs").addEventListener("click", (e) => {
      const b = e.target.closest(".rtab");
      if (!b) return;
      state.scene = b.dataset.scene;
      state.who = "all"; $("#whoSelect").value = "all";
      render();
    });
    if (location.hash === "#south") state.scene = "south";

    const savedTheme = store.get("theme", null);
    const sys = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.dataset.theme = savedTheme || sys;
    $("#themeToggle").addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      store.set("theme", next);
    });
    $("#year").textContent = new Date().getFullYear();
    render();
  }
  window.PB_LOOKS = LOOKS;   // read by the tests
  init();
})();
