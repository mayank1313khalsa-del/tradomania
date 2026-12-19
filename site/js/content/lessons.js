// The Learn academy: twelve short lessons in English, Hindi and Hinglish. Every example uses
// made-up numbers and says so. Badges reward learning and careful risk habits, never trading
// more, trading bigger or making money.
import {store} from '../core/store.js';

const EX = ['Example with made-up numbers', 'काल्पनिक अंकों वाला उदाहरण', 'Made-up numbers wala example'];
export const EXAMPLE = EX;

export const LESSONS = [
  {id: 'stock', icon: 'portfolio', mins: 3,
    title: ['What is a stock?', 'शेयर क्या है?', 'Stock kya hai?'],
    blurb: ['Owning a small piece of a company', 'कंपनी का छोटा-सा हिस्सा', 'Company ka chhota sa hissa'],
    slides: [
      {h: ['A company split into pieces', 'टुकड़ों में बँटी कंपनी', 'Tukdon mein bati company'],
        p: ['A company like Reliance or TCS is divided into crores of equal pieces called shares. Buy one share and you own one tiny piece of the business.', 'रिलायंस या TCS जैसी कंपनी करोड़ों बराबर टुकड़ों में बँटी होती है, जिन्हें शेयर कहते हैं। एक शेयर ख़रीदें तो आप उस कारोबार के एक छोटे-से हिस्से के मालिक बन जाते हैं।', 'Reliance ya TCS jaisi company crores barabar tukdon mein bati hoti hai, inhe shares kehte hain. Ek share kharido to aap us business ke ek chhote hisse ke maalik ban jaate ho.'],
        widget: 'ownership'},
      {h: ['Why do prices move?', 'भाव क्यों बदलते हैं?', 'Price kyun badalta hai?'],
        p: ['The price is simply the last price a buyer and a seller agreed on. When more people want to buy than sell, the price rises; when more want to sell, it falls. News, results and mood all change how many people want to buy.', 'भाव बस वह आख़िरी क़ीमत है जिस पर ख़रीदार और विक्रेता राज़ी हुए। ख़रीदने वाले ज़्यादा हों तो भाव बढ़ता है; बेचने वाले ज़्यादा हों तो गिरता है। ख़बरें, नतीजे और मूड यह बदलते हैं कि कितने लोग ख़रीदना चाहते हैं।', 'Price bas woh last price hai jis pe buyer aur seller raazi hue. Kharidne wale zyada hon to price badhta hai; bechne wale zyada hon to girta hai. News, results aur mood se demand badalti hai.']},
      {h: ['Where shares trade in India', 'भारत में शेयर कहाँ बिकते हैं', 'India mein shares kahan trade hote hain'],
        p: ['Most trading happens on the NSE (National Stock Exchange), Monday to Friday, 9:15 AM to 3:30 PM IST, except exchange holidays. You need a broker and a demat account to trade for real. Here you only practise.', 'ज़्यादातर ट्रेडिंग NSE (नेशनल स्टॉक एक्सचेंज) पर होती है, सोमवार से शुक्रवार, सुबह 9:15 से दोपहर 3:30 IST, छुट्टियों को छोड़कर। असली ट्रेडिंग के लिए ब्रोकर और डीमैट खाता चाहिए। यहाँ आप सिर्फ़ अभ्यास करते हैं।', 'Zyada tar trading NSE (National Stock Exchange) pe hoti hai, Monday se Friday, 9:15 AM se 3:30 PM IST, holidays chhodkar. Real trading ke liye broker aur demat account chahiye. Yahan aap sirf practice karte ho.']}
    ],
    quiz: [
      {q: ['If you own 10 shares of a company with 1,000 shares in total, how much of it do you own?', '1,000 शेयरों वाली कंपनी के 10 शेयर आपके पास हों, तो आप कितने हिस्से के मालिक हैं?', '1,000 shares wali company ke 10 shares aapke paas hon, to aap kitne hisse ke maalik ho?'],
        a: [['10%', '10%', '10%'], ['1%', '1%', '1%'], ['0.1%', '0.1%', '0.1%']], right: 1,
        why: ['10 ÷ 1,000 = 0.01, which is 1%.', '10 ÷ 1,000 = 0.01, यानी 1%।', '10 ÷ 1,000 = 0.01, matlab 1%.']},
      {q: ['What usually makes a share price go up?', 'शेयर का भाव आमतौर पर किससे बढ़ता है?', 'Share ka price usually kis wajah se badhta hai?'],
        a: [['More people want to buy than sell', 'बेचने से ज़्यादा लोग ख़रीदना चाहें', 'Bechne se zyada log kharidna chahein'], ['The exchange decides it each morning', 'एक्सचेंज हर सुबह तय करता है', 'Exchange har subah decide karta hai'], ['The company sets it', 'कंपनी तय करती है', 'Company set karti hai']], right: 0,
        why: ['Prices come from trades between buyers and sellers. Nobody sets them.', 'भाव ख़रीदार-विक्रेता के सौदों से बनते हैं। कोई इन्हें तय नहीं करता।', 'Prices buyers aur sellers ke trades se bante hain. Koi inhe set nahi karta.']}
    ]},
  {id: 'crypto', icon: 'block', mins: 3,
    title: ['What is crypto?', 'क्रिप्टो क्या है?', 'Crypto kya hai?'],
    blurb: ['Digital coins that trade 24/7', '24/7 चलने वाले डिजिटल कॉइन', '24/7 chalne wale digital coins'],
    slides: [
      {h: ['Digital money on a public ledger', 'सार्वजनिक बहीखाते पर डिजिटल पैसा', 'Public ledger pe digital paisa'],
        p: ['Bitcoin, Ethereum and other coins are recorded on blockchains: shared ledgers that many computers keep in sync. A coin is not a share of a company: there are no profits or dividends behind it, so its price depends only on what people will pay.', 'बिटकॉइन, एथेरियम जैसे कॉइन ब्लॉकचेन पर दर्ज होते हैं: एक साझा बहीखाता जिसे कई कंप्यूटर एक साथ रखते हैं। कॉइन किसी कंपनी का हिस्सा नहीं है: इसके पीछे मुनाफ़ा या डिविडेंड नहीं होता, इसलिए भाव सिर्फ़ इस पर टिका है कि लोग कितना देंगे।', 'Bitcoin, Ethereum jaise coins blockchain pe record hote hain: ek shared ledger jo kai computers sync mein rakhte hain. Coin company ka share nahi hai: iske peeche profit ya dividend nahi hota, isliye price sirf is pe tika hai ki log kitna denge.']},
      {h: ['Open all day, every day', 'हर दिन, हर समय खुला', 'Har din, har waqt open'],
        p: ['Unlike the NSE, crypto markets never close. Prices can move sharply at 3 AM on a Sunday. Here, crypto prices come live from Binance and are quoted in USDT, a coin meant to stay near 1 US dollar.', 'NSE के उलट, क्रिप्टो बाज़ार कभी बंद नहीं होता। रविवार रात 3 बजे भी भाव तेज़ी से हिल सकते हैं। यहाँ क्रिप्टो भाव Binance से लाइव आते हैं और USDT में होते हैं, जो लगभग 1 अमेरिकी डॉलर के बराबर रहने वाला कॉइन है।', 'NSE ke ulta, crypto market kabhi band nahi hota. Sunday raat 3 baje bhi price tezi se hil sakta hai. Yahan crypto prices Binance se live aate hain aur USDT mein hote hain, jo lagbhag 1 US dollar ke barabar rehta hai.'],
        widget: 'clock24'},
      {h: ['Bigger swings, bigger risk', 'बड़े झटके, बड़ा जोखिम', 'Bade jhatke, bada risk'],
        p: ['A 5% move in a day is ordinary for many coins and rare for a big Indian company. That is why a stop-loss and a small position matter even more in crypto. Crypto in India is taxed heavily and is not regulated like shares.', 'कई कॉइन में एक दिन में 5% की चाल आम है, जबकि बड़ी भारतीय कंपनी में दुर्लभ। इसीलिए क्रिप्टो में स्टॉप-लॉस और छोटी पोज़िशन और भी ज़रूरी हैं। भारत में क्रिप्टो पर भारी टैक्स है और यह शेयरों जैसा नियंत्रित नहीं है।', 'Kai coins mein ek din mein 5% move normal hai, badi Indian company mein rare. Isliye crypto mein stop-loss aur chhoti position aur bhi zaroori hai. India mein crypto pe heavy tax hai aur ye shares jaisa regulated nahi hai.']}
    ],
    quiz: [
      {q: ['When is the crypto market open?', 'क्रिप्टो बाज़ार कब खुला रहता है?', 'Crypto market kab open rehta hai?'],
        a: [['9:15 AM to 3:30 PM on weekdays', 'कार्यदिवस में 9:15 से 3:30', 'Weekdays 9:15 se 3:30'], ['All day, every day', 'हर दिन, हर समय', 'Har din, har waqt'], ['Only on weekends', 'सिर्फ़ सप्ताहांत', 'Sirf weekend']], right: 1,
        why: ['Crypto trades 24/7, so prices can move while you sleep.', 'क्रिप्टो 24/7 चलता है, इसलिए आपके सोते समय भी भाव बदल सकते हैं।', 'Crypto 24/7 chalta hai, isliye aapke sote waqt bhi price badal sakta hai.']},
      {q: ['What is USDT?', 'USDT क्या है?', 'USDT kya hai?'],
        a: [['A coin meant to stay near 1 US dollar', 'लगभग 1 डॉलर पर रहने वाला कॉइन', 'Lagbhag 1 dollar pe rehne wala coin'], ['A share of Binance', 'Binance का शेयर', 'Binance ka share'], ['Indian rupees', 'भारतीय रुपये', 'Indian rupees']], right: 0,
        why: ['USDT is a stablecoin. It usually trades very close to 1 US dollar, but it is not exactly a dollar.', 'USDT एक स्टेबलकॉइन है। यह आमतौर पर 1 डॉलर के बहुत क़रीब रहता है, पर ठीक डॉलर नहीं है।', 'USDT ek stablecoin hai. Usually 1 dollar ke bahut kareeb rehta hai, par exactly dollar nahi hai.']}
    ]},
  {id: 'buysell', icon: 'swap', mins: 3,
    title: ['Buying and selling', 'ख़रीदना और बेचना', 'Buying aur selling'],
    blurb: ['Bid, ask and the spread', 'बिड, आस्क और स्प्रेड', 'Bid, ask aur spread'],
    slides: [
      {h: ['Two prices, not one', 'एक नहीं, दो भाव', 'Ek nahi, do price'],
        p: ['At any moment there is a best price someone will pay (the bid) and a best price someone will sell at (the ask). You buy at the ask and sell at the bid. The small gap between them is called the spread.', 'हर पल एक सबसे अच्छा भाव होता है जो कोई देगा (बिड) और एक जिस पर कोई बेचेगा (आस्क)। आप आस्क पर ख़रीदते हैं और बिड पर बेचते हैं। इनके बीच का छोटा अंतर स्प्रेड कहलाता है।', 'Har pal ek best price hota hai jo koi dega (bid) aur ek jis pe koi bechega (ask). Aap ask pe kharidte ho aur bid pe bechte ho. Inke beech ka chhota gap spread kehlata hai.'],
        widget: 'orderbook'},
      {h: ['Every round trip costs something', 'हर आने-जाने की लागत', 'Har round trip ki cost'],
        p: ['If you buy and sell straight away you lose the spread, plus brokerage, taxes and fees. A trade has to move in your favour by more than these costs just to break even.', 'अगर आप तुरंत ख़रीदकर बेच दें तो स्प्रेड के साथ ब्रोकरेज, टैक्स और फ़ीस भी जाते हैं। बराबरी पर आने के लिए भी भाव को इन लागतों से ज़्यादा आपके पक्ष में चलना होगा।', 'Agar aap turant kharid ke bech do to spread ke saath brokerage, tax aur fees bhi jaati hai. Break-even ke liye bhi price ko in costs se zyada aapke favour mein chalna hoga.']}
    ],
    quiz: [
      {q: ['At which price does a market buy order usually fill?', 'मार्केट बाय ऑर्डर आमतौर पर किस भाव पर भरता है?', 'Market buy order usually kis price pe fill hota hai?'],
        a: [['The bid', 'बिड', 'Bid'], ['The ask', 'आस्क', 'Ask'], ['Halfway between', 'बीच में', 'Beech mein']], right: 1,
        why: ['You buy from the cheapest seller, who is asking the ask price.', 'आप सबसे सस्ते विक्रेता से ख़रीदते हैं, जो आस्क भाव माँग रहा है।', 'Aap sabse saste seller se kharidte ho, jo ask price maang raha hai.']},
      {q: ['You buy at ₹100.10 and sell at once at ₹100.00. What did you lose before fees?', '₹100.10 पर ख़रीदा, तुरंत ₹100.00 पर बेचा। फ़ीस से पहले कितना गया?', '₹100.10 pe kharida, turant ₹100.00 pe becha. Fees se pehle kitna gaya?'],
        a: [['Nothing', 'कुछ नहीं', 'Kuch nahi'], ['₹0.10 a share, the spread', 'प्रति शेयर ₹0.10, स्प्रेड', '₹0.10 per share, spread'], ['₹100', '₹100', '₹100']], right: 1,
        why: ['The spread is a real cost on every round trip.', 'स्प्रेड हर आने-जाने की असली लागत है।', 'Spread har round trip ki real cost hai.']}
    ]},
  {id: 'candles', icon: 'candle', mins: 4,
    title: ['Reading candlesticks', 'कैंडलस्टिक पढ़ना', 'Candlestick padhna'],
    blurb: ['Open, high, low, close in one shape', 'एक आकार में ओपन, हाई, लो, क्लोज़', 'Ek shape mein open, high, low, close'],
    slides: [
      {h: ['One candle = one period', 'एक कैंडल = एक समय', 'Ek candle = ek time period'],
        p: ['Each candle shows a period, here 5 minutes. The thick body runs from the open to the close. The thin wicks show the highest and lowest prices. Green means it closed higher than it opened; red means lower. Try the sliders.', 'हर कैंडल एक समय दिखाती है, यहाँ 5 मिनट। मोटा हिस्सा (बॉडी) ओपन से क्लोज़ तक जाता है। पतली लकीरें (विक) सबसे ऊँचा और सबसे नीचा भाव दिखाती हैं। हरा यानी खुलने से ऊपर बंद; लाल यानी नीचे। स्लाइडर चलाकर देखें।', 'Har candle ek time period dikhati hai, yahan 5 minute. Mota hissa (body) open se close tak jaata hai. Patli lines (wick) high aur low dikhati hain. Green matlab open se upar band; red matlab neeche. Sliders chala ke dekho.'],
        widget: 'candle'},
      {h: ['What a chart cannot tell you', 'चार्ट क्या नहीं बता सकता', 'Chart kya nahi bata sakta'],
        p: ['Candles describe what already happened. Patterns can help you plan, but no pattern tells you what the next candle will do. Treat every setup as a maybe.', 'कैंडल बताती हैं कि क्या हो चुका है। पैटर्न योजना में मदद कर सकते हैं, पर कोई पैटर्न अगली कैंडल नहीं बताता। हर सेटअप को "शायद" मानें।', 'Candles batati hain kya ho chuka hai. Patterns planning mein help kar sakte hain, par koi pattern agli candle nahi batata. Har setup ko "shayad" maano.']}
    ],
    quiz: [
      {q: ['A candle opened at ₹100 and closed at ₹97. What colour is it?', 'कैंडल ₹100 पर खुली और ₹97 पर बंद हुई। रंग क्या होगा?', 'Candle ₹100 pe khuli aur ₹97 pe band hui. Rang kya hoga?'],
        a: [['Green', 'हरा', 'Green'], ['Red', 'लाल', 'Red']], right: 1,
        why: ['It closed below its open, so it is red.', 'यह खुलने से नीचे बंद हुई, इसलिए लाल है।', 'Open se neeche band hui, isliye red hai.']},
      {q: ['What do the thin wicks show?', 'पतली लकीरें क्या दिखाती हैं?', 'Patli wicks kya dikhati hain?'],
        a: [['The volume', 'वॉल्यूम', 'Volume'], ['The highest and lowest prices in that period', 'उस समय का सबसे ऊँचा और नीचा भाव', 'Us period ka high aur low'], ['The next price', 'अगला भाव', 'Agla price']], right: 1,
        why: ['Wicks mark the high and the low of the period.', 'विक उस समय का हाई और लो दिखाती हैं।', 'Wicks period ka high aur low dikhati hain.']}
    ]},
  {id: 'pnl', icon: 'calc', mins: 3,
    title: ['Profit and loss', 'मुनाफ़ा और नुकसान', 'Profit aur loss'],
    blurb: ['What you keep after costs', 'लागत के बाद क्या बचता है', 'Costs ke baad kya bachta hai'],
    slides: [
      {h: ['The simple sum', 'सीधा हिसाब', 'Seedha hisaab'],
        p: ['Profit or loss = (sell price − buy price) × quantity − costs. Costs include brokerage, STT, exchange and SEBI fees, stamp duty and GST. Change the numbers and watch the result.', 'मुनाफ़ा या नुकसान = (बिक्री भाव − ख़रीद भाव) × मात्रा − लागत। लागत में ब्रोकरेज, STT, एक्सचेंज और SEBI फ़ीस, स्टांप ड्यूटी और GST आते हैं। अंक बदलकर नतीजा देखें।', 'Profit ya loss = (sell price − buy price) × quantity − costs. Costs mein brokerage, STT, exchange aur SEBI fees, stamp duty aur GST aate hain. Numbers badal ke result dekho.'],
        widget: 'pnl'},
      {h: ['Realised and unrealised', 'रियलाइज़्ड और अनरियलाइज़्ड', 'Realised aur unrealised'],
        p: ['While you still hold a position, its profit or loss is "unrealised": it changes with every price. Once you sell, it becomes "realised" and is locked in.', 'जब तक पोज़िशन आपके पास है, उसका मुनाफ़ा/नुकसान "अनरियलाइज़्ड" है: हर भाव के साथ बदलता है। बेचते ही यह "रियलाइज़्ड" होकर पक्का हो जाता है।', 'Jab tak position aapke paas hai, uska P&L "unrealised" hai: har price ke saath badalta hai. Bechte hi "realised" hoke pakka ho jaata hai.']}
    ],
    quiz: [
      {q: ['Buy 10 shares at ₹200, sell at ₹210, costs ₹30. Net result?', '₹200 पर 10 शेयर ख़रीदे, ₹210 पर बेचे, लागत ₹30। शुद्ध नतीजा?', '₹200 pe 10 shares kharide, ₹210 pe beche, cost ₹30. Net result?'],
        a: [['+₹100', '+₹100', '+₹100'], ['+₹70', '+₹70', '+₹70'], ['+₹130', '+₹130', '+₹130']], right: 1,
        why: ['(210 − 200) × 10 = ₹100, minus ₹30 costs = ₹70.', '(210 − 200) × 10 = ₹100, लागत ₹30 घटाकर = ₹70।', '(210 − 200) × 10 = ₹100, cost ₹30 minus = ₹70.']},
      {q: ['Is a gain on a position you still hold locked in?', 'जो पोज़िशन अभी है उसका फ़ायदा पक्का है?', 'Jo position abhi hai uska gain pakka hai?'],
        a: [['Yes', 'हाँ', 'Haan'], ['No, it is unrealised until you sell', 'नहीं, बेचने तक अनरियलाइज़्ड है', 'Nahi, bechne tak unrealised hai']], right: 1,
        why: ['Only selling locks in a result.', 'सिर्फ़ बेचने से नतीजा पक्का होता है।', 'Sirf bechne se result pakka hota hai.']}
    ]},
  {id: 'stoploss', icon: 'stop', mins: 4,
    title: ['Stop-loss', 'स्टॉप-लॉस', 'Stop-loss'],
    blurb: ['Deciding your exit before you enter', 'घुसने से पहले निकलना तय करना', 'Entry se pehle exit decide karna'],
    slides: [
      {h: ['Decide the exit first', 'पहले निकलना तय करें', 'Pehle exit decide karo'],
        p: ['A stop-loss is a price, chosen before you buy, where you will sell to keep a loss small. Drag the stop and see where this example path would have taken you out.', 'स्टॉप-लॉस ख़रीदने से पहले चुना गया भाव है जहाँ आप नुकसान छोटा रखने के लिए बेच देंगे। स्टॉप खिसकाएँ और देखें यह उदाहरण आपको कहाँ बाहर करता।', 'Stop-loss kharidne se pehle chuna gaya price hai jahan aap loss chhota rakhne ke liye bech doge. Stop ko drag karo aur dekho example kahan bahar karta.'],
        widget: 'stoploss'},
      {h: ['A stop is not a promise', 'स्टॉप वादा नहीं है', 'Stop promise nahi hai'],
        p: ['If the price jumps past your stop (a gap, for example after bad news overnight), the order fills at the next available price, which can be much worse. Switch on "gap" in the example above to see it.', 'अगर भाव आपके स्टॉप को लाँघ जाए (गैप, जैसे रात में बुरी ख़बर के बाद), तो ऑर्डर अगले उपलब्ध भाव पर भरता है, जो बहुत ख़राब हो सकता है। ऊपर के उदाहरण में "गैप" चालू करके देखें।', 'Agar price stop ko jump kar jaaye (gap, jaise raat mein buri news ke baad), to order agle available price pe fill hota hai, jo bahut bura ho sakta hai. Upar example mein "gap" on karke dekho.']},
      {h: ['How big should the stop be?', 'स्टॉप कितना दूर हो?', 'Stop kitna door ho?'],
        p: ['Too close and ordinary wiggles knock you out; too far and each loss is large. A common approach: put the stop where your idea is clearly wrong, then buy fewer shares so the loss stays within your limit.', 'बहुत पास हो तो सामान्य हलचल में ही बाहर; बहुत दूर हो तो हर नुकसान बड़ा। एक आम तरीक़ा: स्टॉप वहाँ रखें जहाँ आपका विचार साफ़ ग़लत साबित हो, फिर कम शेयर लें ताकि नुकसान सीमा में रहे।', 'Bahut paas ho to normal hilne mein hi bahar; bahut door ho to har loss bada. Common tareeka: stop wahan rakho jahan idea clearly galat ho, phir kam shares lo taaki loss limit mein rahe.']}
    ],
    quiz: [
      {q: ['You buy at ₹500 with a stop at ₹490. Overnight bad news opens the stock at ₹470. Where does the stop fill?', '₹500 पर ख़रीदा, स्टॉप ₹490। रात की बुरी ख़बर से शेयर ₹470 पर खुला। स्टॉप कहाँ भरेगा?', '₹500 pe kharida, stop ₹490. Raat ki buri news se stock ₹470 pe khula. Stop kahan fill hoga?'],
        a: [['₹490', '₹490', '₹490'], ['Around ₹470', 'लगभग ₹470', 'Lagbhag ₹470'], ['₹500', '₹500', '₹500']], right: 1,
        why: ['A stop becomes a sell order once touched; after a gap the next price is around ₹470.', 'छूते ही स्टॉप बिक्री ऑर्डर बन जाता है; गैप के बाद अगला भाव लगभग ₹470 है।', 'Touch hote hi stop sell order ban jaata hai; gap ke baad agla price lagbhag ₹470 hai.']},
      {q: ['Your stop is too far for your loss limit. What is the careful fix?', 'आपका स्टॉप नुकसान-सीमा के लिए बहुत दूर है। सावधानी वाला उपाय?', 'Aapka stop loss limit ke liye bahut door hai. Careful fix?'],
        a: [['Move the stop closer', 'स्टॉप पास कर दें', 'Stop paas kar do'], ['Buy fewer shares, or skip the trade', 'कम शेयर लें, या ट्रेड छोड़ दें', 'Kam shares lo, ya trade skip karo'], ['Remove the stop', 'स्टॉप हटा दें', 'Stop hata do']], right: 1,
        why: ['The stop belongs where the idea is wrong. Size the position to the stop, not the stop to the position.', 'स्टॉप वहीं हो जहाँ विचार ग़लत हो। पोज़िशन को स्टॉप के हिसाब से छोटा करें, स्टॉप को पोज़िशन के हिसाब से नहीं।', 'Stop wahin ho jahan idea galat ho. Position ko stop ke hisaab se chhota karo, stop ko position ke hisaab se nahi.']}
    ]},
  {id: 'target', icon: 'target', mins: 3,
    title: ['Setting a target', 'टारगेट तय करना', 'Target set karna'],
    blurb: ['Planning where to take profit', 'मुनाफ़ा कहाँ लें, इसकी योजना', 'Profit kahan lena hai, plan'],
    slides: [
      {h: ['A plan, not a forecast', 'योजना, भविष्यवाणी नहीं', 'Plan, forecast nahi'],
        p: ['A target is the price where you plan to sell for a profit. Setting it in advance stops you from selling too early out of fear or holding too long out of hope. Drag the target to see whether this example path reached it before the close.', 'टारगेट वह भाव है जहाँ आप मुनाफ़े के लिए बेचने की योजना बनाते हैं। पहले से तय करने से डर में जल्दी बेचना या उम्मीद में ज़्यादा देर रुकना रुकता है। टारगेट खिसकाकर देखें कि यह उदाहरण बंद होने से पहले पहुँचा या नहीं।', 'Target woh price hai jahan aap profit ke liye bechne ka plan banate ho. Pehle se set karne se dar mein jaldi bechna ya umeed mein zyada rukna band hota hai. Target drag karke dekho example close se pehle pahuncha ya nahi.'],
        widget: 'target'},
      {h: ['Further is not always better', 'ज़्यादा दूर हमेशा बेहतर नहीं', 'Zyada door hamesha better nahi'],
        p: ['A distant target pays more when it is hit, but it is hit less often. A close one is hit more often but pays less. Many intraday trades end at neither, closed at the end of the day.', 'दूर का टारगेट लगने पर ज़्यादा देता है, पर कम बार लगता है। पास का ज़्यादा बार लगता है पर कम देता है। कई इंट्राडे ट्रेड किसी पर नहीं पहुँचते, दिन के अंत में बंद होते हैं।', 'Door ka target lagne pe zyada deta hai, par kam baar lagta hai. Paas ka zyada baar lagta hai par kam deta hai. Kai intraday trades kisi pe nahi pahunchte, din ke end mein band hote hain.']}
    ],
    quiz: [
      {q: ['Moving a target further away usually…', 'टारगेट दूर करने से आमतौर पर…', 'Target door karne se usually…'],
        a: [['Makes it hit more often', 'ज़्यादा बार लगता है', 'Zyada baar lagta hai'], ['Makes it hit less often but pay more', 'कम बार लगता है पर ज़्यादा देता है', 'Kam baar lagta hai par zyada deta hai'], ['Changes nothing', 'कुछ नहीं बदलता', 'Kuch nahi badalta']], right: 1,
        why: ['Bigger moves are rarer. That trade-off is why we look at reward and risk together.', 'बड़ी चालें कम होती हैं। इसीलिए हम रिवॉर्ड और रिस्क साथ देखते हैं।', 'Badi moves kam hoti hain. Isliye reward aur risk saath dekhte hain.']},
      {q: ['An intraday trade hits neither stop nor target. What happens?', 'इंट्राडे ट्रेड न स्टॉप, न टारगेट छुए। क्या होगा?', 'Intraday trade na stop, na target chhue. Kya hoga?'],
        a: [['It is closed near the end of the day', 'दिन के अंत के पास बंद हो जाता है', 'Din ke end ke paas band ho jaata hai'], ['It stays open forever', 'हमेशा खुला रहता है', 'Hamesha open rehta hai']], right: 0,
        why: ['Brokers square off intraday positions around 3:20 PM; here practice trades do the same.', 'ब्रोकर इंट्राडे पोज़िशन लगभग 3:20 PM पर बंद करते हैं; यहाँ अभ्यास ट्रेड भी ऐसे ही।', 'Brokers intraday positions 3:20 PM ke aas-paas band karte hain; yahan practice trades bhi.']}
    ]},
  {id: 'riskreward', icon: 'scale', mins: 4,
    title: ['Risk and reward', 'जोखिम और फ़ायदा', 'Risk aur reward'],
    blurb: ['R, reward-to-risk and break-even', 'R, रिवॉर्ड-टू-रिस्क और ब्रेक-ईवन', 'R, reward-to-risk aur break-even'],
    slides: [
      {h: ['Measure everything in R', 'हर चीज़ R में नापें', 'Sab kuch R mein naapo'],
        p: ['R is the amount you risk: entry minus stop, times quantity. Losing at the stop is −1R. A target twice that distance is +2R. Reward-to-risk compares them.', 'R वह रक़म है जो आप जोखिम में डालते हैं: एंट्री माइनस स्टॉप, गुणा मात्रा। स्टॉप पर हारना −1R। उससे दोगुनी दूरी का टारगेट +2R। रिवॉर्ड-टू-रिस्क दोनों की तुलना है।', 'R woh amount hai jo aap risk karte ho: entry minus stop, into quantity. Stop pe haarna −1R. Usse double door target +2R. Reward-to-risk dono ka comparison hai.'],
        widget: 'riskreward'},
      {h: ['Break-even win rate', 'ब्रेक-ईवन जीत दर', 'Break-even win rate'],
        p: ['With a 2R target and a 1R stop, you break even (before costs) if you win 1 trade in 3: 1 ÷ (1 + 2) ≈ 33%. A good-looking reward-to-risk says nothing about how often the target is actually reached.', '2R टारगेट और 1R स्टॉप के साथ, 3 में 1 ट्रेड जीतने पर (लागत से पहले) बराबरी: 1 ÷ (1 + 2) ≈ 33%। अच्छा रिवॉर्ड-टू-रिस्क यह नहीं बताता कि टारगेट असल में कितनी बार लगता है।', '2R target aur 1R stop ke saath, 3 mein 1 trade jeetne pe (costs se pehle) break-even: 1 ÷ (1 + 2) ≈ 33%. Achha reward-to-risk ye nahi batata ki target actually kitni baar lagta hai.']}
    ],
    quiz: [
      {q: ['Entry ₹100, stop ₹98, target ₹106. What is the reward-to-risk?', 'एंट्री ₹100, स्टॉप ₹98, टारगेट ₹106। रिवॉर्ड-टू-रिस्क?', 'Entry ₹100, stop ₹98, target ₹106. Reward-to-risk?'],
        a: [['1', '1', '1'], ['3', '3', '3'], ['6', '6', '6']], right: 1,
        why: ['Reward 6 ÷ risk 2 = 3.', 'फ़ायदा 6 ÷ जोखिम 2 = 3।', 'Reward 6 ÷ risk 2 = 3.']},
      {q: ['With a 1:1 reward-to-risk, what win rate breaks even before costs?', '1:1 रिवॉर्ड-टू-रिस्क पर लागत से पहले बराबरी किस जीत दर पर?', '1:1 reward-to-risk pe costs se pehle break-even kis win rate pe?'],
        a: [['50%', '50%', '50%'], ['33%', '33%', '33%'], ['10%', '10%', '10%']], right: 0,
        why: ['1 ÷ (1 + 1) = 50%. After costs you need a little more.', '1 ÷ (1 + 1) = 50%। लागत के बाद थोड़ा और चाहिए।', '1 ÷ (1 + 1) = 50%. Costs ke baad thoda aur chahiye.']}
    ]},
  {id: 'volatility', icon: 'wave', mins: 3,
    title: ['Volatility', 'उतार-चढ़ाव', 'Volatility'],
    blurb: ['How much prices usually swing', 'भाव आमतौर पर कितना हिलते हैं', 'Price usually kitna hilta hai'],
    slides: [
      {h: ['Calm and wild', 'शांत और तेज़', 'Shaant aur tez'],
        p: ['Two made-up prices with the same average drift: one calm, one wild. Watch how often a 1% stop gets hit in each. Volatile names need wider stops and therefore smaller positions.', 'एक जैसी औसत चाल वाले दो काल्पनिक भाव: एक शांत, एक तेज़। देखें 1% का स्टॉप हर एक में कितनी बार लगता है। तेज़ उतार-चढ़ाव वालों में स्टॉप दूर और इसलिए पोज़िशन छोटी चाहिए।', 'Same average drift wale do made-up prices: ek shaant, ek tez. Dekho 1% stop har ek mein kitni baar lagta hai. Volatile stocks mein stop door aur isliye position chhoti chahiye.'],
        widget: 'volatility'},
      {h: ['How we measure it', 'हम इसे कैसे नापते हैं', 'Hum ise kaise naapte hain'],
        p: ['ATR % is the average daily high-to-low range over 14 days, as a share of the price. India VIX estimates how much the Nifty is expected to move over the next 30 days.', 'ATR % पिछले 14 दिनों की औसत दैनिक हाई-लो रेंज है, भाव के प्रतिशत में। इंडिया VIX अनुमान लगाता है कि अगले 30 दिनों में निफ़्टी कितना हिल सकता है।', 'ATR % pichhle 14 din ki average daily high-low range hai, price ke % mein. India VIX estimate karta hai ki agle 30 din mein Nifty kitna hil sakta hai.']}
    ],
    quiz: [
      {q: ['A very volatile stock usually needs…', 'बहुत उतार-चढ़ाव वाले शेयर में आमतौर पर चाहिए…', 'Bahut volatile stock mein usually chahiye…'],
        a: [['A tighter stop and more shares', 'पास का स्टॉप और ज़्यादा शेयर', 'Paas ka stop aur zyada shares'], ['A wider stop and fewer shares', 'दूर का स्टॉप और कम शेयर', 'Door ka stop aur kam shares']], right: 1,
        why: ['Wider swings need room, so you buy less to keep the same rupee risk.', 'बड़ी हलचल को जगह चाहिए, इसलिए उतना ही रुपया-जोखिम रखने के लिए कम ख़रीदें।', 'Badi swings ko jagah chahiye, isliye same rupee risk ke liye kam kharido.']},
      {q: ['What does ATR % measure?', 'ATR % क्या नापता है?', 'ATR % kya naapta hai?'],
        a: [['The average daily range', 'औसत दैनिक रेंज', 'Average daily range'], ['The chance of profit', 'मुनाफ़े की संभावना', 'Profit ka chance'], ['The company size', 'कंपनी का आकार', 'Company ka size']], right: 0,
        why: ['It describes size of moves, not their direction.', 'यह चाल का आकार बताता है, दिशा नहीं।', 'Ye move ka size batata hai, direction nahi.']}
    ]},
  {id: 'orders', icon: 'summary', mins: 4,
    title: ['Market and limit orders', 'मार्केट और लिमिट ऑर्डर', 'Market aur limit orders'],
    blurb: ['Speed versus price control', 'तेज़ी बनाम भाव पर नियंत्रण', 'Speed vs price control'],
    slides: [
      {h: ['Market order: now, at whatever price', 'मार्केट ऑर्डर: अभी, जो भी भाव', 'Market order: abhi, jo bhi price'],
        p: ['A market order fills immediately at the best price available, which may be a little worse than the last price you saw (slippage).', 'मार्केट ऑर्डर तुरंत सबसे अच्छे उपलब्ध भाव पर भरता है, जो आपके देखे आख़िरी भाव से थोड़ा ख़राब हो सकता है (स्लिपेज)।', 'Market order turant best available price pe fill hota hai, jo dekhe hue last price se thoda bura ho sakta hai (slippage).']},
      {h: ['Limit order: your price or better', 'लिमिट ऑर्डर: आपका भाव या बेहतर', 'Limit order: aapka price ya better'],
        p: ['A buy limit only fills at your price or lower. You control the price, but if the market never comes to you, nothing happens. Move the limit and watch this example.', 'बाय लिमिट सिर्फ़ आपके भाव या उससे कम पर भरता है। भाव आपके हाथ में, पर बाज़ार वहाँ न आए तो कुछ नहीं होता। लिमिट खिसकाकर यह उदाहरण देखें।', 'Buy limit sirf aapke price ya usse kam pe fill hota hai. Price aapke control mein, par market wahan na aaye to kuch nahi hota. Limit move karke ye example dekho.'],
        widget: 'orders'},
      {h: ['Partial fills and expiry', 'आंशिक भराई और समाप्ति', 'Partial fill aur expiry'],
        p: ['If there are not enough sellers at your price, only part of the order may fill. Day orders on the NSE expire at 3:30 PM if they have not filled.', 'आपके भाव पर पर्याप्त विक्रेता न हों तो ऑर्डर का कुछ ही हिस्सा भर सकता है। NSE पर दिन के ऑर्डर न भरें तो 3:30 PM पर समाप्त हो जाते हैं।', 'Aapke price pe kaafi sellers na hon to order ka kuch hi hissa fill ho sakta hai. NSE pe day orders fill na hon to 3:30 PM pe expire ho jaate hain.']}
    ],
    quiz: [
      {q: ['You must sell right now, whatever happens. Which order?', 'अभी तुरंत बेचना ही है। कौन-सा ऑर्डर?', 'Abhi turant bechna hi hai. Kaunsa order?'],
        a: [['Market', 'मार्केट', 'Market'], ['Limit far above the price', 'भाव से बहुत ऊपर लिमिट', 'Price se bahut upar limit']], right: 0,
        why: ['A market order trades straight away; a high sell limit may never fill.', 'मार्केट ऑर्डर तुरंत होता है; ऊँची सेल लिमिट शायद कभी न भरे।', 'Market order turant hota hai; high sell limit shayad kabhi fill na ho.']},
      {q: ['A buy limit at ₹95 while the price is ₹100. When can it fill?', 'भाव ₹100 है, बाय लिमिट ₹95। कब भरेगा?', 'Price ₹100 hai, buy limit ₹95. Kab fill hoga?'],
        a: [['Straight away', 'तुरंत', 'Turant'], ['Only if the price falls to ₹95 or lower', 'सिर्फ़ जब भाव ₹95 या नीचे आए', 'Sirf jab price ₹95 ya neeche aaye'], ['At ₹100', '₹100 पर', '₹100 pe']], right: 1,
        why: ['A buy limit never pays more than its limit.', 'बाय लिमिट अपनी सीमा से ज़्यादा कभी नहीं देता।', 'Buy limit apni limit se zyada kabhi nahi deta.']}
    ]},
  {id: 'simulation', icon: 'dice', mins: 4,
    title: ['How simulations work', 'सिमुलेशन कैसे काम करते हैं', 'Simulation kaise kaam karta hai'],
    blurb: ['Thousands of what-ifs, not a prediction', 'हज़ारों "क्या-अगर", भविष्यवाणी नहीं', 'Hazaron what-ifs, prediction nahi'],
    slides: [
      {h: ['Replaying the past, reshuffled', 'फेंटा हुआ अतीत दोबारा', 'Shuffle kiya hua past dobara'],
        p: ['The Time Machine takes a stock\'s own past 5-minute moves from the same time of day, shuffles them, and plays the rest of the day thousands of times. It counts how often the target or the stop came first. Run your own small one below, and change the seed.', 'टाइम मशीन शेयर की अपनी पुरानी 5-मिनट की चालें (दिन के उसी समय की) लेकर फेंटती है और बाकी दिन को हज़ारों बार चलाती है। फिर गिनती है कि टारगेट या स्टॉप कितनी बार पहले आया। नीचे अपना छोटा सिमुलेशन चलाएँ और सीड बदलें।', 'Time Machine stock ke apne purane 5-minute moves (din ke same time ke) leke shuffle karti hai aur baaki din hazaron baar chalati hai. Phir ginti hai target ya stop kitni baar pehle aaya. Neeche apna chhota simulation chalao aur seed badlo.'],
        widget: 'montecarlo'},
      {h: ['What it cannot do', 'यह क्या नहीं कर सकता', 'Ye kya nahi kar sakta'],
        p: ['It assumes the future looks like a shuffled past. Real markets have news, trends and sudden shocks that the past may not contain. It also checks the same rule on real past days and on recent days the model never saw, to keep it honest. Use the results as a range of possibilities, never as a promise.', 'यह मानता है कि भविष्य फेंटे हुए अतीत जैसा होगा। असली बाज़ार में ख़बरें, रुझान और अचानक झटके होते हैं जो शायद अतीत में न हों। ईमानदारी के लिए यह उसी नियम को असली पिछले दिनों और उन हाल के दिनों पर भी जाँचता है जो मॉडल ने नहीं देखे। नतीजों को संभावनाओं का दायरा मानें, वादा कभी नहीं।', 'Ye maanta hai ki future shuffled past jaisa hoga. Real market mein news, trends aur achanak shocks hote hain jo shayad past mein na hon. Honest rehne ke liye ye same rule ko asli past days aur un recent days pe bhi check karta hai jo model ne nahi dekhe. Results ko possibilities ka range maano, promise kabhi nahi.']}
    ],
    quiz: [
      {q: ['A simulation says "target first in 45% of replays". What does that mean?', 'सिमुलेशन कहता है "45% रीप्ले में टारगेट पहले"। मतलब?', 'Simulation kehta hai "45% replays mein target pehle". Matlab?'],
        a: [['There is a 45% chance of profit tomorrow', 'कल 45% मुनाफ़े की संभावना है', 'Kal 45% profit ka chance hai'], ['In reshuffled versions of the past, 45% reached the target first', 'अतीत के फेंटे रूपों में 45% पहले टारगेट पर पहुँचे', 'Past ke shuffled versions mein 45% pehle target pe pahunche'], ['The engine is 45% sure', 'इंजन 45% पक्का है', 'Engine 45% sure hai']], right: 1,
        why: ['It describes the model, not the future. Real outcomes can differ a lot.', 'यह मॉडल बताता है, भविष्य नहीं। असली नतीजे बहुत अलग हो सकते हैं।', 'Ye model batata hai, future nahi. Real results bahut alag ho sakte hain.']},
      {q: ['Why does the same seed give the same result?', 'वही सीड वही नतीजा क्यों देता है?', 'Same seed same result kyun deta hai?'],
        a: [['So anyone can reproduce and check it', 'ताकि कोई भी दोहराकर जाँच सके', 'Taaki koi bhi repeat karke check kar sake'], ['Because the future is fixed', 'क्योंकि भविष्य तय है', 'Kyunki future fixed hai']], right: 0,
        why: ['The random draws come from the seed, so a seed makes a run reproducible.', 'रैंडम चुनाव सीड से आते हैं, इसलिए सीड से रन दोहराया जा सकता है।', 'Random draws seed se aate hain, isliye seed se run repeat ho sakta hai.']}
    ]},
  {id: 'mistakes', icon: 'warn', mins: 4,
    title: ['Common beginner mistakes', 'शुरुआती लोगों की आम ग़लतियाँ', 'Beginners ki common galtiyan'],
    blurb: ['And what to do instead', 'और उनकी जगह क्या करें', 'Aur unki jagah kya karein'],
    slides: [
      {h: ['Six traps', 'छह जाल', 'Chhe traps'],
        p: ['Tap each card to see the habit that replaces it.', 'हर कार्ड पर टैप करके उसकी जगह की अच्छी आदत देखें।', 'Har card pe tap karke uski jagah ki achhi aadat dekho.'],
        widget: 'mistakes'},
      {h: ['The honest numbers', 'सच्चे आँकड़े', 'Sachche aankde'],
        p: ['SEBI\'s studies of Indian traders found that most individuals who trade frequently lose money after costs. Practising with paper money, small sizes and written plans is how you learn without paying for every lesson.', 'SEBI के अध्ययनों में पाया गया कि बार-बार ट्रेड करने वाले ज़्यादातर व्यक्ति लागत के बाद पैसा गँवाते हैं। नकली पैसे, छोटे आकार और लिखी योजनाओं के साथ अभ्यास करके आप हर सबक़ की क़ीमत चुकाए बिना सीखते हैं।', 'SEBI ki studies mein paaya gaya ki baar-baar trade karne wale zyada tar log costs ke baad paisa gawaate hain. Paper money, chhote size aur likhe plans ke saath practice karke aap har lesson ki keemat chukaye bina seekhte ho.']}
    ],
    quiz: [
      {q: ['After two losing trades you feel like "winning it back" with a bigger trade. Best move?', 'दो हार के बाद बड़े ट्रेड से "वापस जीतने" का मन है। सबसे अच्छा क़दम?', 'Do losses ke baad bade trade se "wapas jeetne" ka mann hai. Best move?'],
        a: [['Double the size', 'आकार दोगुना करें', 'Size double karo'], ['Stop for the day and write down what happened', 'आज के लिए रुकें और लिखें क्या हुआ', 'Aaj ke liye ruko aur likho kya hua'], ['Remove your stop-loss', 'स्टॉप-लॉस हटा दें', 'Stop-loss hata do']], right: 1,
        why: ['Revenge trading turns small losses into big ones. A daily loss limit exists for this moment.', 'बदले की ट्रेडिंग छोटे नुकसान को बड़ा बना देती है। दैनिक नुकसान सीमा इसी पल के लिए है।', 'Revenge trading chhote loss ko bada bana deti hai. Daily loss limit isi pal ke liye hai.']},
      {q: ['A stock already jumped 8% today. What is the risk of buying it now?', 'शेयर आज पहले ही 8% उछल चुका है। अभी ख़रीदने का जोखिम?', 'Stock aaj pehle hi 8% uchhal chuka hai. Abhi kharidne ka risk?'],
        a: [['None, it will keep rising', 'कोई नहीं, बढ़ता रहेगा', 'Koi nahi, badhta rahega'], ['The move may be mostly over and the stop far away', 'चाल शायद ज़्यादातर हो चुकी और स्टॉप दूर है', 'Move shayad zyada tar ho chuka aur stop door hai']], right: 1,
        why: ['Chasing means a worse entry and a bigger risk for the same idea.', 'पीछा करने का मतलब ख़राब एंट्री और उसी विचार पर बड़ा जोखिम।', 'Chase karne ka matlab bura entry aur same idea pe bada risk.']}
    ]}
];

export const BADGES = [
  {id: 'first', icon: 'flag', name: ['First lesson', 'पहला पाठ', 'Pehla lesson'], desc: ['Finished your first lesson', 'पहला पाठ पूरा किया', 'Pehla lesson poora kiya'], test: s => Object.keys(s.done).length >= 1},
  {id: 'basics', icon: 'book', name: ['Market basics', 'बाज़ार की बुनियाद', 'Market basics'], desc: ['Stocks, crypto, orders, candles and P&L', 'शेयर, क्रिप्टो, ऑर्डर, कैंडल और P&L', 'Stocks, crypto, orders, candles aur P&L'], test: s => ['stock', 'crypto', 'buysell', 'candles', 'pnl'].every(k => s.done[k])},
  {id: 'risk', icon: 'shield', name: ['Risk aware', 'जोखिम के प्रति सजग', 'Risk aware'], desc: ['All stop-loss, target and risk/reward questions right', 'स्टॉप-लॉस, टारगेट और रिस्क/रिवॉर्ड के सभी सवाल सही', 'Stop-loss, target aur risk/reward ke saare sawal sahi'], test: s => ['stoploss', 'target', 'riskreward'].every(k => s.quiz[k] === 2)},
  {id: 'sim', icon: 'dice', name: ['Simulation literate', 'सिमुलेशन की समझ', 'Simulation literate'], desc: ['Know what a simulation can and cannot say', 'सिमुलेशन क्या कह सकता है और क्या नहीं, यह जानते हैं', 'Simulation kya keh sakta hai aur kya nahi, jaante ho'], test: s => s.quiz.simulation === 2},
  {id: 'orders', icon: 'summary', name: ['Order smart', 'ऑर्डर की समझ', 'Order smart'], desc: ['Market vs limit, partial fills, expiry', 'मार्केट बनाम लिमिट, आंशिक भराई, समाप्ति', 'Market vs limit, partial fill, expiry'], test: s => !!s.done.orders},
  {id: 'mistakes', icon: 'warn', name: ['Trap spotter', 'जाल पहचानने वाले', 'Trap spotter'], desc: ['Know the common beginner traps', 'आम शुरुआती जाल जानते हैं', 'Common beginner traps jaante ho'], test: s => !!s.done.mistakes},
  {id: 'protected', icon: 'lock', name: ['Protected practice', 'सुरक्षित अभ्यास', 'Protected practice'], desc: ['Placed a practice trade with a stop-loss, within your loss rule', 'स्टॉप-लॉस वाला, नियम के भीतर अभ्यास ट्रेड किया', 'Stop-loss wala, rule ke andar practice trade kiya'], test: (s, x) => !!x?.protectedTrade},
  {id: 'journal', icon: 'pencil', name: ['Reflective trader', 'सोच-विचार करने वाले', 'Reflective trader'], desc: ['Wrote a journal note on a practice trade', 'अभ्यास ट्रेड पर डायरी नोट लिखा', 'Practice trade pe journal note likha'], test: (s, x) => !!x?.journaled},
  {id: 'all', icon: 'learn', name: ['Course complete', 'कोर्स पूरा', 'Course complete'], desc: ['All twelve lessons', 'सभी बारह पाठ', 'Saare baarah lessons'], test: s => LESSONS.every(l => s.done[l.id])}
];

export function learnState() { return {done: {}, quiz: {}, seen: {}, ...store.get('learn', {})}; }
export function saveLesson(id, score) { const s = learnState(); s.done[id] = Date.now(); s.quiz[id] = Math.max(s.quiz[id] ?? 0, score); store.set('learn', s); return s; }
export function badgeState(extra) { const s = learnState(); return BADGES.map(b => ({...b, on: !!b.test(s, extra)})); }
