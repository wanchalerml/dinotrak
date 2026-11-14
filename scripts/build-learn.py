#!/usr/bin/env python3
"""Builds the public, indexable knowledge pages  web/learn/**  (static HTML, no JS).
Owner: SEO chat (rrevx repo docs/handover-seo-content.md). Facts come ONLY from docs/SPECIES-SOURCES.md
(+ the extra sources listed per page). Run:  python3 scripts/build-learn.py  then  python3 scripts/bust-cache.py.
Edit the DATA below, never the generated files."""
import hashlib, html, json, os, re

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'web', 'learn')
SITE = 'https://dinotrak.com'
UPDATED = '2026-10-26'
UPDATED_TH = '26 ต.ค. 2569'

e = html.escape

# ---------- the 15 Thai species (docs/SPECIES-SOURCES.md, checked 24 Oct 2026) ----------
# (latin, year, formation, where, length_text, named_for/note)
THAI = [
    ('Phuwiangosaurus sirindhornae', 1994, 'เสาขัว', 'ภูเวียง ขอนแก่น', 'ราว 15–20 ม. (จากแหล่งรอง)', 'ตั้งชื่อถวายสมเด็จพระกนิษฐาธิราชเจ้า กรมสมเด็จพระเทพรัตนราชสุดาฯ', 'phuwiangosaurus'),
    ('Siamotyrannus isanensis', 1996, 'เสาขัว', 'ภูเวียง ขอนแก่น (หลุม 9)', 'ราว 6–7 ม.', 'กลุ่มของมันยังถกเถียง (เคยจัดเป็นไทรันโนซอร์ ภายหลังมีเสนอว่าเป็นกลุ่มอื่น)', 'siamotyrannus'),
    ('Siamosaurus suteethorni', 1986, 'เสาขัว (พบฟันในโคกกรวดด้วย)', 'ภาคอีสาน', 'ยังไม่ทราบ', 'รู้จักจากฟันเท่านั้น ตั้งชื่อให้ วราวุธ สุธีธร', None),
    ('Psittacosaurus sattayaraki', 1992, 'โคกกรวด', 'บ้านดงบังน้อย ชัยภูมิ', 'ยังไม่ทราบ', 'รู้จักจากขากรรไกร', None),
    ('Kinnareemimus khonkaenensis', 2009, 'เสาขัว', 'ภูเวียง ขอนแก่น (หลุม 5)', 'ยังไม่ทราบ', '', None),
    ('Ratchasimasaurus suranareae', 2011, 'โคกกรวด', 'ต.โคกกรวด นครราชสีมา', 'ยังไม่ทราบ', 'ตั้งชื่อให้ท้าวสุรนารี · งานวิจัยหนึ่งเห็นว่าชื่อนี้ยังไม่แน่นอน (nomen dubium)', None),
    ('Sirindhorna khoratensis', 2015, 'โคกกรวด', 'บ้านสะพานหิน นครราชสีมา', 'ยังไม่ทราบ', 'ตั้งชื่อตามสมเด็จพระกนิษฐาธิราชเจ้าฯ', None),
    ('Siamraptor suwati', 2019, 'โคกกรวด', 'บ้านสะพานหิน นครราชสีมา', 'ราว 8 ม.', 'นักล่าตัวใหญ่ ตั้งชื่อให้ สุวัจน์ ลิปตพัลลภ', None),
    ('Phuwiangvenator yaemniyomi', 2019, 'เสาขัว', 'ภูเวียง ขอนแก่น (หลุม 9B)', 'ราว 6 ม. (ตามข่าว)', 'ตั้งชื่อให้ สุธรรม แย้มนิยม ผู้พบกระดูกไดโนเสาร์ชิ้นแรกของไทย พ.ศ. 2519', None),
    ('Vayuraptor nongbualamphuensis', 2019, 'เสาขัว', 'หนองบัวลำภู (ข่าวระบุอุทยานแห่งชาติภูเก้า–ภูพานคำ)', 'ราว 4.5 ม.', '', None),
    ('Minimocursor phunoiensis', 2023, 'ภูกระดึง', 'ภูน้อย กาฬสินธุ์', 'ราว 2 ม. (ตัวเต็มวัย · ตัวที่พบเป็นตัวอ่อน)', '', None),
    ('Isanosaurus attavipachi', 2000, 'น้ำพอง', 'ภูนกเขียน ชัยภูมิ', 'ราว 6.5 ม. (ตัวที่พบอาจยังไม่โตเต็มที่)', 'ตั้งชื่อให้ ปรีชา อรรถวิภัชน์ · อายุหินยังถกเถียง', 'isanosaurus'),
    ('Siamodon nimngami', 2011, 'โคกกรวด', 'บ้านสะพานหิน นครราชสีมา', 'ยังไม่ทราบ', 'ตั้งชื่อให้ วิทยา นิ่มงาม ผู้มอบฟอสซิล', None),
    ('Nagatitan chaiyaphumensis', 2026, 'โคกกรวด', 'บ้านพนังเสื่อ ชัยภูมิ', 'ราว 27 ม.', 'ใหญ่ที่สุดในไทยและเอเชียตะวันออกเฉียงใต้ที่พบ ณ ตอนนี้', 'nagatitan'),
    ('Uragasaurus kalasinensis', 2026, 'ภูกระดึง (ตอนล่าง)', 'ภูน้อย กาฬสินธุ์', 'ยังไม่ทราบ', 'รู้จักจากกระดูกสันหลังชิ้นเดียว', None),
]

THAI_NAMES = {
    'phuwiangosaurus': 'ภูเวียงโกซอรัส',
    'siamotyrannus': 'สยามโมไทรันนัส',
    'isanosaurus': 'อีสานโนซอรัส',
    'nagatitan': 'นาคาไททัน',
}

SRC = {
    'wiki-phu': ('Phuwiangosaurus — Wikipedia', 'https://en.wikipedia.org/wiki/Phuwiangosaurus'),
    'wiki-siamotyrannus': ('Siamotyrannus — Wikipedia', 'https://en.wikipedia.org/wiki/Siamotyrannus'),
    'bonn': ('Siamotyrannus — วิทยานิพนธ์ มหาวิทยาลัยบอนน์', 'https://bonndoc.ulb.uni-bonn.de/xmlui/handle/20.500.11811/8088'),
    'wiki-isano': ('Isanosaurus — Wikipedia', 'https://en.wikipedia.org/wiki/Isanosaurus'),
    'rero': ('Buffetaut et al. 2000 — Isanosaurus (Palaeontology, doc.rero.ch)', 'https://doc.rero.ch/record/14528/files/PAL_E1730.pdf'),
    'ucl': ('UCL News: Last titan — Southeast Asia’s biggest dinosaur discovered (14 พ.ค. 2026)', 'https://www.ucl.ac.uk/news/2026/may/last-titan-southeast-asias-biggest-dinosaur-discovered'),
    'thaipbs': ('Thai PBS: รู้จัก “นาคาไททัน ชัยภูมิเอนซิส”', 'https://www.thaipbs.or.th/now/content/3969'),
    'scinews': ('Sci.News: Nagatitan chaiyaphumensis', 'https://www.sci.news/paleontology/nagatitan-chaiyaphumensis-14767.html'),
    'jcu': ('Tucker et al. 2022 — อายุหมวดหินเสาขัว (zircon)', 'https://researchonline.jcu.edu.au/75616'),
    'geolex': ('Thailand Lexicon: Phu Kradung Formation', 'https://thailex.geolex.org'),
    'pmc-sirindhorna': ('Sirindhorna khoratensis (PMC)', 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4696827'),
    'sciencedaily': ('ScienceDaily: Siamraptor (2019)', 'https://www.sciencedaily.com/releases/2019/10/191009142855.htm'),
    'app': ('Acta Palaeontologica Polonica: Phuwiangvenator / Vayuraptor', 'https://app.pan.pl/archive/published/app64/app005402018.html'),
    'msu': ('มหาวิทยาลัยมหาสารคาม: Uragasaurus', 'https://inter.msu.ac.th/?p=13292'),
    'minimo': ('Minimocursor phunoiensis (DOAJ)', 'https://doaj.org/article/c13f44f98ffe4ef99461034566dfc0db'),
}

SRC.update({
    'pbs-4071': ('Thai PBS: ไดโนเสาร์ไทย (18 มิ.ย. 2569)', 'https://www.thaipbs.or.th/now/content/4071'),
    'trueid-pw': ('TrueID Travel: พิพิธภัณฑ์ไดโนเสาร์ภูเวียง (ก.ค. 2563)', 'https://travel.trueid.net/detail/gPApBX48DxB6'),
    'dailynews-pw': ('Daily News: หลุมขุดค้นห้วยประตูตีหมา (30 ต.ค. 2567)', 'https://www.dailynews.co.th/news/4026982/'),
    'thg-pw': ('Thai Holiday Guide: Phu Wiang Dinosaur Museum', 'https://www.thaiholidayguide.com/attraction/the-dinosaur-research-centre-and-museum-or-phu-wiang-dinosaur-museum/'),
    'wiki-sdm': ('Sirindhorn Museum — Wikipedia', 'https://en.wikipedia.org/wiki/Sirindhorn_Museum'),
    'mt-sdm': ('Museum Thailand: Sirindhorn Museum', 'https://www.museumthailand.com/en/museum/Sirindhorn-Museum-'),
    'ktc-sdm': ('KTC: 5 ที่เที่ยวกาฬสินธุ์', 'https://www.ktc.co.th/article/travel-stories/thailand/th/5-kalasin-attractions'),
    'pbs-naga': ('Thai PBS: นาคาไททัน (พ.ค. 2569)', 'https://www.thaipbs.or.th/news/content/505913'),
    'matichon-naga': ('มติชน: กระดูกนาคาไททัน (20 พ.ค. 2569)', 'https://www.matichon.co.th/region/news_5725760'),
    'thg-nma': ('Thai Holiday Guide: พิพิธภัณฑ์ไม้กลายเป็นหิน ช้างดึกดำบรรพ์ และไดโนเสาร์ นครราชสีมา', 'https://www.thaiholidayguide.com/attraction/petrified-wood-museum-ancient-elephants-and-dinosaurs/'),
    'prc': ('ศูนย์วิจัยและการศึกษาบรรพชีวินวิทยา มหาวิทยาลัยมหาสารคาม', 'https://prc.msu.ac.th/eng'),
    'pbs-vaya': ('Thai PBS: Vayuraptor ภูเก้า (12 พ.ย. 2562)', 'https://www.thaipbs.or.th/news/content/286002'),
    'timeout-dmr': ('Time Out Bangkok: Thainosaur Museum กรมทรัพยากรธรณี', 'https://www.timeout.com/bangkok/th/attractions/กรมทรัพยากรธรณี-thainosaur-museum'),
    'wiki-pit': ('Paleontology in Thailand — Wikipedia', 'https://en.wikipedia.org/wiki/Paleontology_in_Thailand'),
})

SRC.update({
    'w-siamosaurus': ('Siamosaurus — Wikipedia', 'https://en.wikipedia.org/wiki/Siamosaurus'),
    'w-suteethorn': ('Varavudh Suteethorn — Wikipedia', 'https://en.wikipedia.org/wiki/Varavudh_Suteethorn'),
    'w-khokkruat': ('Khok Kruat Formation — Wikipedia', 'https://en.wikipedia.org/wiki/Khok_Kruat_Formation'),
    'palass-psitt': ('Buffetaut & Suteethorn 1992 — Palaeontology 35(4)', 'https://palass.org/publications/palaeontology-journal/archive/35/4/article_pp801-812'),
    'w-psitt': ('Psittacosaurus — Wikipedia', 'https://en.wikipedia.org/wiki/Psittacosaurus'),
    'w-kinnaree': ('Kinnareemimus — Wikipedia', 'https://en.wikipedia.org/wiki/Kinnareemimus'),
    'zootaxa-kinn': ('Samathi 2024 — Zootaxa 5448', 'https://mapress.com/zt/article/view/zootaxa.5448.1.4'),
    'w-ratcha': ('Ratchasimasaurus — Wikipedia', 'https://en.wikipedia.org/wiki/Ratchasimasaurus'),
    'w-sirindhorna': ('Sirindhorna — Wikipedia', 'https://en.wikipedia.org/wiki/Sirindhorna'),
    'plos-siamraptor': ('Chokchaloemwong et al. 2019 — PLOS ONE (Siamraptor)', 'https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0222489'),
    'w-siamraptor': ('Siamraptor — Wikipedia', 'https://en.wikipedia.org/wiki/Siamraptor'),
    'cosmos-siamraptor': ('Cosmos: Early Cretaceous predator discovered in Thailand', 'https://cosmosmagazine.com/palaeontology/early-cretaceous-predator-discovered-in-thailand'),
    'w-phuwvenator': ('Phuwiangvenator — Wikipedia', 'https://en.wikipedia.org/wiki/Phuwiangvenator'),
    'w-vayuraptor': ('Vayuraptor — Wikipedia', 'https://en.wikipedia.org/wiki/Vayuraptor'),
    'khaosod-vaya': ('Khaosod English: new carnivorous dinosaur in Nong Bua Lamphu (2019)', 'https://www.khaosodenglish.com/news/2019/11/14/new-species-of-carnivorous-dinosaur-identified-in-nong-bua-lamphu/'),
    'mdpi-minimo': ('Manitkoon et al. 2023 — Diversity 15(7):851 (Minimocursor)', 'https://www.mdpi.com/1424-2818/15/7/851'),
    'w-minimo': ('Minimocursor — Wikipedia', 'https://en.wikipedia.org/wiki/Minimocursor'),
    'w-siamodon': ('Siamodon — Wikipedia', 'https://en.wikipedia.org/wiki/Siamodon'),
    'scinews-uraga': ('Sci.News: Uragasaurus kalasinensis', 'https://www.sci.news/paleontology/uragasaurus-kalasinensis-14906.html'),
    'msu-uraga': ('Mahasarakham University: Uragasaurus kalasinensis', 'https://inter.msu.ac.th/msu-led-team-names-uragasaurus-kalasinensis-thailands-first-formally-named-mamenchisaurid-dinosaur/'),
    'khaosod-uraga': ('Khaosod English: new long-necked dinosaur from Kalasin (9 ก.ค. 2026)', 'https://www.khaosodenglish.com/featured/2026/07/09/thailand-names-new-long-necked-dinosaur-from-kalasin/'),
})

THAI_SRC_KEYS = ['wiki-phu', 'wiki-siamotyrannus', 'wiki-isano', 'rero', 'pmc-sirindhorna', 'sciencedaily', 'app', 'minimo', 'ucl', 'thaipbs', 'msu', 'jcu', 'geolex']

# ---------- species pages ----------
SPECIES = {
    'phuwiangosaurus': dict(
        latin='Phuwiangosaurus sirindhornae', th=THAI_NAMES['phuwiangosaurus'],
        title='ภูเวียงโกซอรัส (Phuwiangosaurus) ไดโนเสาร์คอยาวแห่งภูเวียง ขอนแก่น',
        desc='ภูเวียงโกซอรัส สิรินธรนี ไดโนเสาร์กินพืชคอยาวจากหมวดหินเสาขัว ภูเวียง ขอนแก่น ตั้งชื่อปี 2537 — อายุ ที่พบ ขนาด และที่มาของชื่อ พร้อมแหล่งอ้างอิง',
        answer='ภูเวียงโกซอรัส (Phuwiangosaurus sirindhornae) เป็นไดโนเสาร์กินพืชคอยาวที่พบในหมวดหินเสาขัว ที่ภูเวียง จังหวัดขอนแก่น ตั้งชื่อในปี 1994 (พ.ศ. 2537) ถวายสมเด็จพระกนิษฐาธิราชเจ้า กรมสมเด็จพระเทพรัตนราชสุดาฯ มีอายุราว 134–132 ล้านปี',
        facts=[('ตั้งชื่อ', '1994 (พ.ศ. 2537)'), ('หมวดหิน', 'เสาขัว'), ('ที่พบ', 'ภูเวียง จังหวัดขอนแก่น'), ('อายุ', 'ครีเทเชียสตอนต้น ราว 134–132 ล้านปี'), ('ขนาด', 'ราว 15–20 เมตร (ตัวเลขจากแหล่งรอง ไม่ใช่ข้อมูลจากเอกสารตั้งชื่อ)'), ('อาหาร', 'พืช')],
        body=[
            ('ชื่อนี้มาจากไหน', 'ชื่อสกุลมาจาก “ภูเวียง” แหล่งที่พบ ส่วนชื่อชนิด sirindhornae ตั้งถวายสมเด็จพระกนิษฐาธิราชเจ้า กรมสมเด็จพระเทพรัตนราชสุดาฯ'),
            ('พบที่ไหน อายุเท่าไร', 'ฟอสซิลพบในหมวดหินเสาขัว บริเวณภูเวียง ขอนแก่น ซึ่งเป็นแหล่งไดโนเสาร์สำคัญของไทย อายุหมวดหินเสาขัวจากการหาอายุแร่เพทาย (zircon) อยู่ที่ราว 134–132 ล้านปี ในยุคครีเทเชียสตอนต้น'),
            ('ขนาดจริงเท่าไร', 'ตัวเลขความยาว 15–20 เมตรที่เห็นตามสื่อมาจากแหล่งรอง เราจึงระบุเป็น “ราว” เท่านั้น ถ้าเอกสารวิชาการให้ตัวเลขใหม่ เราจะแก้หน้านี้'),
        ],
        src=['wiki-phu', 'jcu'],
    ),
    'siamotyrannus': dict(
        latin='Siamotyrannus isanensis', th=THAI_NAMES['siamotyrannus'],
        title='สยามโมไทรันนัส (Siamotyrannus) ไดโนเสาร์นักล่าจากภูเวียง ที่นักวิทยาศาสตร์ยังถกเถียง',
        desc='สยามโมไทรันนัส อีสานเอนซิส ไดโนเสาร์เนื้อจากหมวดหินเสาขัว ภูเวียง ขอนแก่น ตั้งชื่อปี 2539 — ทำไมกลุ่มของมันยังถกเถียง พร้อมแหล่งอ้างอิง',
        answer='สยามโมไทรันนัส (Siamotyrannus isanensis) เป็นไดโนเสาร์กินเนื้อขนาดราว 6–7 เมตร พบที่ภูเวียง ขอนแก่น (หลุม 9) ในหมวดหินเสาขัว ตั้งชื่อปี 1996 (พ.ศ. 2539) เดิมจัดเป็นไทรันโนซอร์ แต่ภายหลังนักวิจัยเสนอว่าอาจเป็นกลุ่มอื่น จึงยังไม่มีข้อสรุป',
        facts=[('ตั้งชื่อ', '1996 (พ.ศ. 2539)'), ('หมวดหิน', 'เสาขัว'), ('ที่พบ', 'ภูเวียง จังหวัดขอนแก่น (หลุม 9)'), ('ขนาด', 'ราว 6–7 เมตร'), ('อาหาร', 'เนื้อ'), ('สถานะ', 'การจัดกลุ่มยังถกเถียง')],
        body=[
            ('ทำไมถึงถกเถียง', 'เมื่อตั้งชื่อ มันถูกจัดเป็นไทรันโนซอร์ยุคแรกสุดตัวหนึ่ง ต่อมามีงานที่เสนอให้ย้ายไปอยู่กลุ่มเมทริแอแคนโทซอร์หรือกลุ่มอื่น ซึ่งหมายความว่าภาพ “ญาติไทรันโนซอรัสในไทย” อาจไม่ถูกต้องทั้งหมด'),
            ('พบที่ไหน', 'ที่ภูเวียง ขอนแก่น หลุมขุดค้นที่ 9 ในหมวดหินเสาขัว ซึ่งมีอายุราว 134–132 ล้านปี'),
        ],
        src=['wiki-siamotyrannus', 'bonn', 'jcu'],
    ),
    'isanosaurus': dict(
        latin='Isanosaurus attavipachi', th=THAI_NAMES['isanosaurus'],
        title='อีสานโนซอรัส (Isanosaurus) ซอโรพอดยุคแรกของไทย จากภูนกเขียน ชัยภูมิ',
        desc='อีสานโนซอรัส อัตถวิภัชน์ติ ซอโรพอดไดโนเสาร์คอยาวจากหมวดหินน้ำพอง ภูนกเขียน ชัยภูมิ ตั้งชื่อปี 2543 — ขนาด อายุที่ยังถกเถียง และแหล่งอ้างอิง',
        answer='อีสานโนซอรัส (Isanosaurus attavipachi) เป็นไดโนเสาร์กินพืชคอยาวที่พบในหมวดหินน้ำพอง ที่ภูนกเขียน จังหวัดชัยภูมิ ตั้งชื่อปี 2000 (พ.ศ. 2543) ตามชื่อ ปรีชา อรรถวิภัชน์ ตัวที่พบอาจยังไม่โตเต็มที่ (ราว 6.5 เมตร) และอายุของหินยังถกเถียงระหว่างปลายไทรแอสซิกกับต้นจูแรสซิก',
        facts=[('ตั้งชื่อ', '2000 (พ.ศ. 2543)'), ('หมวดหิน', 'น้ำพอง'), ('ที่พบ', 'ภูนกเขียน จังหวัดชัยภูมิ'), ('อายุ', 'ราว 210 ล้านปี (เดิม) หรือราว 195 ล้านปี — ยังถกเถียง'), ('ขนาด', 'ราว 6.5 เมตร (ตัวที่พบอาจยังไม่โตเต็มที่)'), ('อาหาร', 'พืช')],
        body=[
            ('ทำไมเก่าแก่', 'หมวดหินน้ำพองเก่ากว่าหมวดหินเสาขัวมาก ถ้าอายุไทรแอสซิกตอนปลายถูกต้อง อีสานโนซอรัสจะเป็นหนึ่งในซอโรพอดยุคแรก ๆ แต่งานวิจัยบางชิ้นให้อายุที่อ่อนกว่า (ต้นจูแรสซิก) จึงต้องอ่านตัวเลขอายุอย่างระมัดระวัง'),
            ('ที่มาของชื่อ', 'ชื่อสกุลมาจาก “อีสาน” ภาคที่พบ ส่วนชื่อชนิดตั้งให้ ปรีชา อรรถวิภัชน์ อดีตอธิบดีกรมทรัพยากรธรณี'),
        ],
        src=['wiki-isano', 'rero'],
    ),
    'nagatitan': dict(
        latin='Nagatitan chaiyaphumensis', th=THAI_NAMES['nagatitan'],
        title='นาคาไททัน (Nagatitan) ไดโนเสาร์ที่ใหญ่ที่สุดในไทย พบที่ชัยภูมิ',
        desc='นาคาไททัน ชัยภูมิเอนซิส ไดโนเสาร์ซอโรพอดยาวราว 27 เมตร พบที่บ้านพนังเสือ ชัยภูมิ ตีพิมพ์ใน Scientific Reports พ.ค. 2569 — อายุ ขนาด ที่มาของชื่อ และแหล่งอ้างอิง',
        answer='นาคาไททัน (Nagatitan chaiyaphumensis) เป็นไดโนเสาร์ซอโรพอดกินพืชยาวราว 27 เมตร ซึ่งทีมวิจัยไทย–อังกฤษประกาศเมื่อ 14 พ.ค. 2569 ในวารสาร Scientific Reports พบที่บ้านพนังเสื่อ (บางแหล่งสะกด พนังเสือ) จังหวัดชัยภูมิ ในหมวดหินโคกกรวด ถือเป็นไดโนเสาร์ที่ใหญ่ที่สุดที่พบในไทยและเอเชียตะวันออกเฉียงใต้ ณ ตอนนี้',
        facts=[('ตีพิมพ์', '14 พ.ค. 2569 (2026) ในวารสาร Scientific Reports'), ('หมวดหิน', 'โคกกรวด'), ('ที่พบ', 'บ้านพนังเสื่อ (บางแหล่งสะกด พนังเสือ) อ.หนองบัวระเหว จังหวัดชัยภูมิ'), ('อายุ', 'ครีเทเชียสตอนต้น ราว 100–120 ล้านปี (แหล่งข่าวให้ช่วงต่างกันเล็กน้อย)'), ('ขนาด', 'ราว 27 เมตร · น้ำหนักประมาณ 26–27 ตัน'), ('อาหาร', 'พืช')],
        body=[
            ('ชื่อมาจากไหน', '“นาคา” คือพญานาคในความเชื่อของไทยและเอเชียตะวันออกเฉียงใต้ “ไททัน” คือยักษ์ในเทพปกรณัมกรีก ส่วนชื่อชนิดอ้างถึงจังหวัดชัยภูมิ'),
            ('ค้นพบได้อย่างไร', 'ชาวบ้านสังเกตเห็นก้อนหินคล้ายกระดูกที่สระน้ำสาธารณะเมื่อเดือนมีนาคม 2559 เจ้าหน้าที่ตรวจสอบและยืนยันว่าเป็นกระดูกไดโนเสาร์ ก่อนเริ่มการขุดค้นอย่างเป็นระบบ ซากที่พบมีกระดูกสันหลัง ซี่โครง กระดูกเชิงกราน และกระดูกขา รวมถึงกระดูกต้นแขนยาวราว 1.78 เมตร'),
            ('ใครวิจัย', 'ทีมจากกรมทรัพยากรธรณี ศูนย์วิจัยและการศึกษาบรรพชีวินวิทยา มหาวิทยาลัยมหาสารคาม และ University College London (UCL)'),
            ('ตัวเลขที่ควรระวัง', 'น้ำหนักและช่วงอายุที่แต่ละสื่อรายงานต่างกันเล็กน้อย (26 หรือ 27 ตัน · 100–120 หรือ 115–100 ล้านปี) เราจึงใช้คำว่า “ราว” และอ้างอิงแหล่งข่าวมหาวิทยาลัยเป็นหลัก'),
        ],
        src=['ucl', 'thaipbs', 'scinews'],
    ),
}

SITES = [
    ('ขอนแก่น', 'อุทยานแห่งชาติภูเวียง และศูนย์วิจัยและพิพิธภัณฑ์ไดโนเสาร์ภูเวียง', [
        'ภูเวียงคือแหล่งที่พบกระดูกไดโนเสาร์ชิ้นแรกของไทย ในปี พ.ศ. 2519 โดยทีมสำรวจแร่ยูเรเนียมของกรมทรัพยากรธรณี',
        'ไดโนเสาร์ที่เชื่อมกับภูเวียง ได้แก่ Phuwiangosaurus, Siamotyrannus, Siamosaurus, Kinnareemimus และ Phuwiangvenator',
        'พิพิธภัณฑ์จัดแสดงเรื่องวิวัฒนาการ ไดโนเสาร์ภูเวียงพร้อมหุ่นขนาดจริง ห้องปฏิบัติการมองผ่านกระจก และสวนไดโนเสาร์จำลอง (ตามบทความท่องเที่ยวปี 2563 โซนอาจเปลี่ยนไป)',
        'ปี 2567 มีรายงานว่ามีหลุมขุดค้นในอุทยานให้ชมการขุดได้ — สถานะปัจจุบันต้องถามอุทยานก่อน'],
        ['pbs-4071', 'trueid-pw', 'dailynews-pw', 'thg-pw', 'wiki-pit']),
    ('กาฬสินธุ์', 'พิพิธภัณฑ์สิรินธร และแหล่งภูกุ้มข้าว (อ.สหัสขันธ์)', [
        'ตั้งอยู่ที่ ต.นนบุรี อ.สหัสขันธ์ ใกล้แหล่งขุดค้นภูกุ้มข้าว ซึ่งพบซากไดโนเสาร์ในปี พ.ศ. 2537 และกรมทรัพยากรธรณีเริ่มขุดค้นในปีถัดมา',
        'ภูกุ้มข้าวเป็นแหล่งไดโนเสาร์กินพืชขนาดใหญ่ ส่วนใหญ่เป็นซอโรพอด พบซากเกือบ 700 ชิ้น รวมถึง Phuwiangosaurus ที่สมบูรณ์ที่สุดในเอเชียตะวันออกเฉียงใต้ (ตามรายงาน Thai PBS)',
        'พิพิธภัณฑ์มีนิทรรศการหลายโซนตั้งแต่กำเนิดโลกถึงไดโนเสาร์ไทย และมีโครงกระดูกหรือหุ่นขนาดเท่าจริง · มีรายงานว่าจัดแสดงกระดูกต้นขา Isanosaurus ด้วย',
        'กระดูกนาคาไททันที่ใช้ศึกษาเก็บอยู่ที่พิพิธภัณฑ์นี้ (ตามมติชน 20 พ.ค. 2569)',
        'แหล่งภูน้อยในกาฬสินธุ์ซึ่งพบ Minimocursor และ Uragasaurus เป็นแหล่งวิจัย ยังไม่ยืนยันว่าเปิดให้เข้าชม'],
        ['wiki-sdm', 'mt-sdm', 'ktc-sdm', 'pbs-4071', 'matichon-naga']),
    ('กรุงเทพมหานคร', 'พิพิธภัณฑ์ธรณีวิทยา กรมทรัพยากรธรณี (ถนนพระราม 6)', [
        'อยู่ที่ 75/10 ถ.พระราม 6 เขตราชเทวี มีโครงกระดูกและแบบจำลองฟอสซิลไดโนเสาร์ไทย โดยเฉพาะ Phuwiangosaurus และ Siamotyrannus',
        'อย่าสับสนกับพิพิธภัณฑสถานแห่งชาติธรณีวิทยาเฉลิมพระเกียรติ ที่ปทุมธานี'],
        ['timeout-dmr']),
    ('นครราชสีมา', 'พิพิธภัณฑ์ไม้กลายเป็นหิน ช้างดึกดำบรรพ์ และไดโนเสาร์ (ต.สุรนารี อ.เมือง)', [
        'มี 3 อาคาร: ไม้กลายเป็นหิน ช้างดึกดำบรรพ์ และห้องไดโนเสาร์ที่มีหุ่นจำลองขนาดเท่าจริงของไดโนเสาร์จากอีสาน (ตามข้อมูลจากเว็บท่องเที่ยว ก.ค. 2569)',
        'ไดโนเสาร์ที่พบในจังหวัดนี้ ได้แก่ Siamodon, Ratchasimasaurus, Sirindhorna และ Siamraptor — ยังไม่ยืนยันว่าฟอสซิลจริงของแต่ละชนิดเก็บที่ไหน'],
        ['thg-nma', 'wiki-pit']),
    ('หนองบัวลำภู', 'อุทยานแห่งชาติภูเก้า–ภูพานคำ', [
        'แหล่งที่พบ Vayuraptor (ขุดครั้งแรกปี 2531 ประกาศชนิดใหม่ 12 พ.ย. 2562)',
        'กรมทรัพยากรธรณีสร้างพิพิธภัณฑ์และอาคารคลุมหลุมขุดค้นในอุทยาน แล้วมอบให้อุทยานดูแล (ตามรายงาน Thai PBS ปี 2562)'],
        ['pbs-vaya']),
    ('ชัยภูมิ', 'แหล่งขุดค้นนาคาไททัน (บ้านพนังเสื่อ อ.หนองบัวระเหว)', [
        'ชาวบ้านสังเกตเห็นฟอสซิลที่สระน้ำสาธารณะเมื่อปี 2559 โครงการวิจัยเคยจัดนิทรรศการและค่ายเรียนรู้ที่หลุมขุดค้น แต่ไม่ใช่สถานที่ท่องเที่ยวเปิดถาวร (ชื่อหมู่บ้านบางแหล่งสะกด “พนังเสือ”)',
        'ถ้าอยากเห็นกระดูกของจริง ให้ดูที่พิพิธภัณฑ์สิรินธรและติดตามกิจกรรมของกรมทรัพยากรธรณี'],
        ['pbs-naga', 'matichon-naga', 'thaipbs']),
    ('มหาสารคาม', 'ศูนย์วิจัยและการศึกษาบรรพชีวินวิทยา มหาวิทยาลัยมหาสารคาม', [
        'เป็นศูนย์วิจัย ไม่ใช่พิพิธภัณฑ์เปิดทั่วไป นักวิจัยของศูนย์เป็นผู้ขุดพบ Vayuraptor ที่ภูเก้า และร่วมวิจัยนาคาไททัน',
        'ที่อยู่ ต.ขามเรียง อ.กันทรวิชัย จ.มหาสารคาม 44150 · ติดต่อสอบถามก่อนเข้าชม'],
        ['prc', 'pbs-vaya', 'ucl']),
]

# curated from the research notes of 26 Oct 2026 (every field is from the sources listed; numbers marked "ประมาณ" are estimates)
SPECIES2 = {
    'siamosaurus': dict(latin='Siamosaurus suteethorni', kind='ไดโนเสาร์กินเนื้อกลุ่มสไปโนซอร์ ซึ่งเป็นสไปโนซอร์ชนิดแรกที่รายงานในเอเชีย',
        title='Siamosaurus สไปโนซอร์ตัวแรกของเอเชีย พบฟันที่ภูเวียง',
        size='ประมาณ 5–9 เมตร (ช่วงประมาณการจากซากที่ไม่สมบูรณ์ ไม่แน่นอน) · ฟันต้นแบบยาว 62.5 มม.', diet='เนื้อ/ปลา (อนุมานจากรูปฟันทรงกรวย)',
        origin='Siam คือชื่อเดิมของประเทศไทย ส่วน sauros แปลว่ากิ้งก่า (กรีก) ชื่อชนิด suteethorni ตั้งเป็นเกียรติแก่ ดร.วราวุธ สุธีธร นักบรรพชีวินวิทยาไทย',
        material='รู้จักจากฟันเป็นหลัก (ฟันต้นแบบกับฟันอีก 8 ซี่) มีโครงกระดูกบางส่วนจากหมวดหินโคกกรวดที่อาจเป็นสกุลเดียวกัน แต่ยังไม่แน่ใจ ตัวอย่างต้นแบบมาจากหมวดหินเสาขัว (ภูเวียง ขอนแก่น)',
        notable='ฟันมีผิวเคลือบเป็นริ้วคล้ายสไปโนซอร์ Baryonyx · ตั้งชื่อปี 1986 โดย Buffetaut และ Ingavat · เคยขึ้นแสตมป์ไทยปี 1997',
        disputed='บางงานมองว่าฟันแยกจากสไปโนซอร์อื่นได้ยาก และมีความเห็นส่วนน้อยว่าอาจไม่ใช่ไดโนเสาร์ แต่งานปี 2025 สนับสนุนว่าชื่อนี้ใช้ได้ · เอกสารปี 1986 เดิมระบุอายุจูแรสซิกตอนปลาย ภายหลังแก้เป็นครีเทเชียสตอนต้น',
        src=['w-siamosaurus', 'w-suteethorn', 'w-khokkruat']),
    'psittacosaurus-sattayaraki': dict(latin='Psittacosaurus sattayaraki', kind='ไดโนเสาร์กินพืชกลุ่มเซอราทอปเซีย (ญาติไดโนเสาร์มีเขา) สกุลซิตตาโคซอรัส “กิ้งก่าปากแก้ว”',
        title='Psittacosaurus sattayaraki ไดโนเสาร์ปากแก้วจากชัยภูมิ ที่ยังถกเถียงสถานะ',
        size='ยังไม่ทราบ (รู้จักจากขากรรไกรล่างยาวราว 53 มม.)', diet='พืช (อนุมานจากสกุล ไม่ได้ระบุเฉพาะชนิดนี้)',
        origin='ชื่อชนิดตั้งเป็นเกียรติแก่ นเรศ สัตยารักษ์ (Nares Sattayarak) ผู้พบตัวอย่างต้นแบบตามเอกสารต้นฉบับ ส่วน Psittacosaurus แปลว่ากิ้งก่าปากแก้ว',
        material='ขากรรไกรล่างด้านขวา (dentary) ยาวราว 53 มม. มีช่องฟัน 7 ช่อง กับชิ้นส่วนกระดูกขากรรไกรบนชิ้นเล็ก จากหมวดหินโคกกรวด บ้านดงบังน้อย ชัยภูมิ',
        notable='ตั้งชื่อปี 1992 โดย Buffetaut และ Suteethorn ในวารสาร Palaeontology · เป็นรายงานซิตตาโคซอรัสนอกจีน มองโกเลีย และรัสเซีย และผู้ตั้งชื่อใช้ชี้ว่าอินโดไชนาชนกับแผ่นดินเอเชียแล้วในยุคนั้น',
        disputed='สถานะถูกโต้แย้ง: Sereno (2000, 2010) สงสัยความถูกต้องของชื่อ และเสนอให้จัดเป็นเซอราทอปเซียที่ไม่ระบุกลุ่ม แต่บางคนยังปกป้อง จึงควรอ่านว่า “เชื่อกันว่า/ถูกจัดไว้ใน”',
        src=['palass-psitt', 'w-psitt', 'w-khokkruat']),
    'kinnareemimus': dict(latin='Kinnareemimus khonkaenensis', kind='ไดโนเสาร์ตัวเล็กกลุ่มออร์นิโทไมโมซอร์ (คล้ายนกกระจอกเทศ) ตามผู้ตั้งชื่อ',
        title='Kinnareemimus ไดโนเสาร์เท้าเหมือนนกจากภูเวียง',
        size='ผู้ตั้งชื่อไม่ได้ให้ขนาด · มีผู้ประมาณภายหลังราว 1.8 เมตร หนัก 13 กก. ซึ่งไม่แน่นอนมาก', diet='ไม่ชัดเจน',
        origin='ชื่อสกุลมาจากกินนรี สัตว์ในเทพนิยายไทยที่ท่อนบนเป็นหญิง ท่อนล่างเป็นนก เลือกเพราะเท้าคล้ายนก ส่วน khonkaenensis หมายถึงจังหวัดขอนแก่น',
        material='ต้นแบบคือกระดูกฝ่าเท้าท่อนที่ 3 บางส่วน และมีตัวอย่างอ้างอิงอีกกว่า 30 ชิ้น ส่วนใหญ่เป็นกระดูกฝ่าเท้า จากหลุมที่ 5 ภูเวียง หมวดหินเสาขัว กระจายอยู่ในหลายตัว',
        notable='ถูกกล่าวถึงว่าเป็น “ออร์นิโทไมโมซอร์ไทย” ตั้งแต่ปี 1997 ก่อนตั้งชื่อในปี 2009',
        disputed='ตำแหน่งในวงศ์วานยังไม่แน่นอน: ผู้ตั้งชื่อจัดเป็นออร์นิโทไมโมซอร์ แต่งานอื่นจัดเป็นเซลูโรซอร์ฐาน ไทแรนโนซอร์ หรืออัลวาเรซซอร์ และงานปี 2024 (Zootaxa 5448) สรุปได้เพียงว่าไม่ใช่ออร์นิโทไมมิด · จึงไม่ควรบอกว่า “วิ่งเร็ว” หรือเป็นออร์นิโทไมมิดแน่นอน',
        src=['w-kinnaree', 'zootaxa-kinn']),
    'ratchasimasaurus': dict(latin='Ratchasimasaurus suranareae', kind='ไดโนเสาร์กินพืชกลุ่มอิกัวโนดอนเชียน (ออร์นิโทพอด)',
        title='Ratchasimasaurus ไดโนเสาร์อิกัวโนดอนจากโคราช ตั้งชื่อตามท้าวสุรนารี',
        size='ยังไม่ทราบความยาวตัว (ขากรรไกรล่างยาว 198.1 มม.)', diet='พืช (อนุมานจากกลุ่ม)',
        origin='Ratchasima มาจากนครราชสีมา ส่วนชื่อชนิด suranareae ตั้งเป็นเกียรติแก่ท้าวสุรนารี (ย่าโม) วีรสตรีแห่งโคราช (ตามที่ Wikipedia อธิบาย)',
        material='ขากรรไกรล่างซ้ายสมบูรณ์ไม่มีฟัน 1 ชิ้น เก็บที่สถาบันวิจัยไม้กลายเป็นหินและทรัพยากรธรณี นครราชสีมา จากหมวดหินโคกกรวด',
        notable='ตั้งชื่อปี 2011 โดย Shibata, Jintasakul และ Azuma · เป็นไดโนเสาร์ตระกูลอิกัวโนดอนชนิดแรก ๆ ของไทย จุดเด่นคือกระดูกขากรรไกรล่างยาวและแบน · มีโครงจำลองตั้งแสดงที่ริเวอร์ซิตี้ กรุงเทพฯ (ตาม Wikipedia)',
        disputed='มีงานหนึ่งเสนอว่าเป็น nomen dubium (ชื่อน่าสงสัย) เพราะลักษณะที่ใช้จำแนกพบได้ทั่วไปในกลุ่มสไตราโคสเตอร์แนน',
        src=['w-ratcha', 'w-khokkruat']),
    'sirindhorna': dict(latin='Sirindhorna khoratensis', kind='ไดโนเสาร์กินพืชกลุ่มออร์นิโทพอด ตระกูลแฮโดรซอรอยด์ (ญาติไดโนเสาร์ปากเป็ด)',
        title='Sirindhorna ไดโนเสาร์ปากเป็ดญาติใกล้ชิดจากโคราช กะโหลกสมบูรณ์ที่สุดในอาเซียน',
        size='ยังไม่ทราบ', diet='พืช (อนุมานจากกลุ่ม)',
        origin='ชื่อสกุลตั้งเป็นเกียรติแก่สมเด็จพระกนิษฐาธิราชเจ้า กรมสมเด็จพระเทพรัตนราชสุดาฯ ผู้ทรงสนับสนุนงานบรรพชีวินวิทยาของไทย ส่วน khoratensis มาจาก “โคราช”',
        material='ต้นแบบคือกล่องสมองต่อเนื่อง 1 ชิ้น กับกล่องสมองบางส่วนอีก 3 ชิ้น และกระดูกกะโหลก ขากรรไกร ฟันอื่น ๆ จากบ้านสะพานหิน หมวดหินโคกกรวด',
        notable='ตั้งชื่อปี 2015 ในวารสาร PLOS ONE · เป็นไดโนเสาร์กลุ่มอิกัวโนดอนตัวที่ 3 ของไทย และเป็นออร์นิโทพอดจากเอเชียตะวันออกเฉียงใต้ตัวแรกที่กะโหลกเก็บรักษาได้ดี',
        disputed='อายุหมวดหินโคกกรวดไม่แน่นอนเพราะมีฟอสซิลดัชนีน้อย (ราว 125–112 ล้านปี) · กระดูกเชิงกรานยังไม่ได้บรรยาย',
        src=['w-sirindhorna', 'pmc-sirindhorna', 'w-khokkruat']),
    'siamraptor': dict(latin='Siamraptor suwati', kind='ไดโนเสาร์กินเนื้อกลุ่มคาร์โครดอนโตซอร์ (ญาติอัลโลซอร์ฟันคล้ายฉลาม)',
        title='Siamraptor นักล่าคาร์โครดอนโตซอร์จากโคราช',
        size='ประมาณเกือบ 8 เมตร (จากข่าวและภาพจำลอง ไม่ใช่ตัวเลขจากบทความวิชาการ)', diet='เนื้อ (ตามรายงานข่าว)',
        origin='Siam คือสยาม ส่วน raptor แปลว่าผู้ปล้น/นักล่า (ละติน) ชื่อชนิด suwati ตั้งเป็นเกียรติแก่ สุวัจน์ ลิปตพัลลภ ผู้สนับสนุนสถาบันวิจัยไม้กลายเป็นหินและทรัพยากรธรณี (ชื่อไทยสะกดต่างกันตามแหล่งข่าว)',
        material='ต้นแบบคือกระดูกขากรรไกรล่างด้านหลังขวา กับชิ้นส่วนกะโหลก ขากรรไกร กระดูกสันหลัง กรงเล็บมือ เชิงกราน กระดูกแข้ง ฯลฯ จากอย่างน้อย 3 ตัว ที่บ้านสะพานหิน หมวดหินโคกกรวด',
        notable='ตั้งชื่อปี 2019 (PLOS ONE) · ฟันและขากรรไกรมีระบบโพรงอากาศกว้างขวาง และเป็นคาร์โครดอนโตซอร์ที่เก็บรักษาดีที่สุดในเอเชียตะวันออกเฉียงใต้ · ข่าวนับเป็นไดโนเสาร์ชนิดที่ 12 ของไทย',
        disputed='ส่วนใหญ่จัดเป็นคาร์โครดอนโตซอร์ แต่งานปี 2024 จัดเป็นเตตานูรันใกล้ Siamotyrannus และงานปี 2025 จัดเป็นญาติ Concavenator · ขนาดเป็นเพียงการประมาณ',
        src=['plos-siamraptor', 'w-siamraptor', 'cosmos-siamraptor', 'sciencedaily']),
    'phuwiangvenator': dict(latin='Phuwiangvenator yaemniyomi', kind='ไดโนเสาร์กินเนื้อกลุ่มเมกะแรปเตอร์ (megaraptoran) ตามผู้ตั้งชื่อ',
        title='Phuwiangvenator นักล่าแห่งภูเวียง ตั้งชื่อให้ผู้พบกระดูกไดโนเสาร์ชิ้นแรกของไทย',
        size='ผู้ตั้งชื่อประมาณความยาวราว 6 เมตร', diet='เนื้อ (สันนิษฐาน ไม่พบกะโหลก)',
        origin='Phuwiang คือภูเวียง ส่วน venator แปลว่านักล่า (ละติน) “นักล่าแห่งภูเวียง” ชื่อชนิดตั้งเป็นเกียรติแก่ สุธรรม แย้มนิยม อดีตนักธรณีวิทยากรมทรัพยากรธรณี ผู้พบกระดูกไดโนเสาร์ชิ้นแรกของไทยที่ภูเวียงในปี พ.ศ. 2519',
        material='โครงกระดูกบางส่วน: กระดูกสันหลังหลัง 1 ชิ้น กระดูกก้นกบ 3 ชิ้นที่เชื่อมกัน กระดูกมือและกรงเล็บ กระดูกแข้ง ข้อเท้า ฝ่าเท้า และนิ้วเท้า จากหลุม 9B ภูเวียง หมวดหินเสาขัว',
        notable='กระดูกฝ่าเท้าชิ้นหนึ่งมีรอยหักที่ติดสนิทแล้ว แสดงว่าตัวนี้รอดชีวิตและอาจเดินกะเผลก · ผู้ตั้งชื่อเสนอว่ากลุ่มเมกะแรปเตอร์อาจกำเนิดในเอเชีย · ตั้งชื่อปี 2019 ในวารสาร Acta Palaeontologica Polonica',
        disputed='งานปี 2024 วิเคราะห์ใหม่และจัดไว้ในวงศ์ Coeluridae ซึ่งต่างจากการจัดเป็นเมกะแรปเตอร์ · ซากยังไม่สมบูรณ์',
        src=['app', 'w-phuwvenator']),
    'vayuraptor': dict(latin='Vayuraptor nongbualamphuensis', kind='ไดโนเสาร์กินเนื้อกลุ่มเซลูโรซอร์ฐาน อาจเป็นเมกะแรปเตอร์ (ยังไม่ชัด)',
        title='Vayuraptor นักล่าแห่งสายลมจากหนองบัวลำภู',
        size='ผู้ตั้งชื่อประมาณความยาวราว 4–4.5 เมตร', diet='เนื้อ (สันนิษฐาน)',
        origin='Vayu คือเทพแห่งลมในสันสกฤต ส่วน raptor แปลว่าผู้ปล้น/นักล่า “นักล่าแห่งสายลม” เพราะกระดูกแข้งยาวเรียวบ่งถึงการวิ่งเร็ว ชื่อชนิดมาจากจังหวัดหนองบัวลำภู',
        material='ต้นแบบคือกระดูกแข้งซ้ายพร้อมกระดูกข้อเท้า กับชิ้นส่วนอ้างอิง เช่น กระดูกไหปลาร้า ชิ้นส่วนกระดูกน่อง ซี่โครง เชิงกราน และกระดูกนิ้ว ที่ จ.หนองบัวลำภู หมวดหินเสาขัว',
        notable='ตัวอย่างต้นแบบถูกเก็บตั้งแต่เดือน ส.ค. 1988 ก่อนได้ชื่อ 31 ปี (ตั้งชื่อปี 2019 ในเรื่องเดียวกับ Phuwiangvenator) · ข่าวไทยนับเป็นไดโนเสาร์ชนิดที่ 11 ของไทย',
        disputed='ตำแหน่งวงศ์วานไม่แน่นอน (เมกะแรปเตอร์ “น่าจะ”) · ชิ้นส่วนอ้างอิงบางชิ้นเป็นเพียงการสันนิษฐาน',
        src=['app', 'w-vayuraptor', 'khaosod-vaya', 'pbs-vaya']),
    'minimocursor': dict(latin='Minimocursor phunoiensis', kind='ไดโนเสาร์กินพืชตัวเล็กกลุ่มนีออร์นิทิสเชียนฐาน ตัวแรกในเอเชียตะวันออกเฉียงใต้',
        title='Minimocursor ไดโนเสาร์ตัวจิ๋วนักวิ่งจากภูน้อย กาฬสินธุ์',
        size='ตัวต้นแบบ (ยังไม่โตเต็มที่) ยาวประมาณ 0.6 เมตร · ผู้เขียนเสนอว่าตัวเต็มวัยอาจยาวราว 2 เมตร', diet='พืช (อนุมานจากกลุ่ม)',
        origin='minimus แปลว่าเล็กที่สุด ส่วน cursor แปลว่านักวิ่ง (ละติน) ชื่อชนิด phunoiensis มาจากแหล่งขุดค้นภูน้อย',
        material='ต้นแบบเป็นโครงกระดูกต่อเนื่องบางส่วนเกินครึ่งตัว ขุดเมื่อปี 2012 จากหมวดหินภูกระดึง ภูน้อย ต.ดินจี่ อ.คำม่วง กาฬสินธุ์',
        notable='ตั้งชื่อปี 2023 ในวารสาร Diversity · บทความอธิบายว่าเป็นหนึ่งในไดโนเสาร์ที่เก็บรักษาดีที่สุดในเอเชียตะวันออกเฉียงใต้ อยู่ร่วมยุคกับสเตโกซอร์ เมริอาแคนโทซอริด และมาเมนชิซอริด',
        disputed='ตัวต้นแบบเป็นตัวอ่อน (กระดูกสันหลังยังไม่เชื่อม) ขนาดตัวเต็มวัยจึงเป็นการอนุมาน · ยังมีตัวอย่างอีกหลายชิ้นรอการเตรียม',
        src=['mdpi-minimo', 'w-minimo', 'minimo']),
    'siamodon': dict(latin='Siamodon nimngami', kind='ไดโนเสาร์กินพืชกลุ่มอิกัวโนดอนเชียน (ออร์นิโทพอด) ที่ผู้ตั้งชื่อจัดว่าก้าวหน้ากว่า Iguanodon แต่ฐานกว่าแฮโดรซอร์',
        title='Siamodon ไดโนเสาร์ฟันสยามจากโคราช',
        size='ยังไม่ทราบความยาวตัว (ขากรรไกรบนยาวราว 230 มม.)', diet='พืช (อนุมานจากกลุ่ม)',
        origin='Siam คือสยาม ส่วน odous แปลว่าฟัน (กรีก) ชื่อชนิด nimngami ตั้งเป็นเกียรติแก่ วิทยา นิ่มงาม ผู้บริจาคตัวอย่างให้ผู้ตั้งชื่อ (ชื่อไทยสะกดต่างกันตามแหล่ง)',
        material='ต้นแบบคือกระดูกขากรรไกรบนซ้ายสมบูรณ์ดี มีตัวอย่างอ้างอิงเป็นฟัน 1 ซี่และกล่องสมอง 1 ชิ้น จากหมวดหินโคกกรวด',
        notable='ตั้งชื่อปี 2011 โดย Buffetaut และ Suteethorn · ขากรรไกรบนรูปสามเหลี่ยมมีช่องฟันอย่างน้อย 25 ช่อง ฟันมีสันกลางชัดเจนต่างจากอิกัวโนดอนในยุโรป',
        disputed='ตำแหน่งวงศ์วานยังชั่วคราว และข้อมูลมีน้อย (ขากรรไกรเดียว ฟันเดียว กล่องสมองเดียว) บางงานจัดอยู่ในสไตราโคสเตอร์แนน',
        src=['w-siamodon', 'w-khokkruat', 'w-suteethorn']),
    'uragasaurus': dict(latin='Uragasaurus kalasinensis', kind='ไดโนเสาร์กินพืชคอยาวกลุ่มซอโรพอด วงศ์มาเมนชิซอริดี (ญาติที่พบมากในจีน) มาเมนชิซอริดชื่อทางการตัวแรกของไทย',
        title='Uragasaurus ซอโรพอดคองูจากกาฬสินธุ์ ชนิดใหม่ปี 2569',
        size='ยังไม่ทราบ · ข่าวรายงานราว 18–20 เมตร แต่มหาวิทยาลัยมหาสารคามระบุว่าตัวเลขนี้ไม่ได้มาจากบทความวิชาการ', diet='พืช',
        origin='uraga แปลว่างู (สันสกฤต) ส่วน sauros แปลว่ากิ้งก่า (กรีก) “กิ้งก่างู” หมายถึงคอยาว ชื่อชนิด kalasinensis หมายถึงจังหวัดกาฬสินธุ์',
        material='กระดูกสันหลังส่วนหน้าของแผ่นหลัง 1 ชิ้น เก็บที่ศูนย์วิจัยและการศึกษาบรรพชีวินวิทยา มหาวิทยาลัยมหาสารคาม จากหมวดหินภูกระดึงตอนล่าง ภูน้อย กาฬสินธุ์',
        notable='ตีพิมพ์ใน Scientific Reports (เผยแพร่ออนไลน์ 8 ก.ค. 2026) · กระดูกมีโครงสร้างรูพรุนแบบรังผึ้งและโพรงอากาศรูปหยดน้ำ · ขยายถิ่นที่พบของมาเมนชิซอริดเข้าสู่แผ่นดินใหญ่เอเชียตะวันออกเฉียงใต้',
        disputed='รู้จักจากกระดูกชิ้นเดียว จึงยืนยันตำแหน่งในวงศ์ได้ไม่ละเอียด · อายุชั้นหินไม่แน่นอน · ลำดับ “ชนิดที่ 15 ของไทย” มาจากข่าวเพียงแหล่งเดียว',
        src=['msu-uraga', 'scinews-uraga', 'khaosod-uraga']),
}
# Thai names of SPECIES2 (same spelling as the game, web/*.js) — people search both Thai and Latin names (GSC 1 Nov 2026)
TH2 = {'siamosaurus': 'สยามโมซอรัส', 'psittacosaurus-sattayaraki': 'ซิตตาโคซอรัส', 'kinnareemimus': 'กินรีมิมัส',
       'ratchasimasaurus': 'ราชสีมาซอรัส', 'sirindhorna': 'สิรินธรนา', 'siamraptor': 'สยามแรปเตอร์',
       'phuwiangvenator': 'ภูเวียงเวเนเตอร์', 'vayuraptor': 'วายุแรปเตอร์', 'minimocursor': 'มินิโมเคอร์เซอร์',
       'siamodon': 'สยามโมดอน', 'uragasaurus': 'อุรคาซอรัส'}
# map each curated species to its row in THAI (for year / formation / where)
for k, v in SPECIES2.items():
    for i, r in enumerate(THAI):
        if r[0] == v['latin']:
            THAI[i] = r[:6] + (k,)

FAQ_THAI = [
    ('ไดโนเสาร์ไทยมีกี่ชนิด?',
     'ตามรายการที่เราตรวจแหล่งอ้างอิงล่าสุดเมื่อ 24 ต.ค. 2569 มี 15 ชนิดที่ได้รับการตั้งชื่อ ชนิดที่ 14 คือนาคาไททัน (พ.ค. 2569) และชนิดที่ 15 คือ Uragasaurus kalasinensis (ก.ค. 2569) แต่ตัวเลขนี้เปลี่ยนได้เมื่อมีการค้นพบใหม่ และบางชื่อ (เช่น Ratchasimasaurus) ยังมีนักวิจัยตั้งข้อสงสัยเรื่องความถูกต้องของชื่อ'),
    ('ไดโนเสาร์ตัวใหญ่ที่สุดของไทยคือตัวไหน?',
     'นาคาไททัน ชัยภูมิเอนซิส ยาวราว 27 เมตร พบที่บ้านพนังเสือ จังหวัดชัยภูมิ ตีพิมพ์ใน Scientific Reports เมื่อ 14 พ.ค. 2569'),
    ('พบกระดูกไดโนเสาร์ชิ้นแรกของไทยเมื่อไร?',
     'ตามข้อมูลที่เราอ้างอิง สุธรรม แย้มนิยม พบกระดูกไดโนเสาร์ชิ้นแรกของไทยในปี พ.ศ. 2519 ที่ภูเวียง ขอนแก่น และต่อมามีไดโนเสาร์ชนิด Phuwiangvenator yaemniyomi ตั้งชื่อให้ท่าน'),
    ('ไดโนเสาร์ไทยพบมากที่ภาคไหน?',
     'ภาคตะวันออกเฉียงเหนือ (อีสาน) ทั้ง 15 ชนิดในรายการนี้พบจากหมวดหินกลุ่มโคราชและหมวดหินใกล้เคียงในอีสาน เช่น ขอนแก่น ชัยภูมิ นครราชสีมา กาฬสินธุ์ และหนองบัวลำภู'),
]

FORMATIONS = [
    ('น้ำพอง', 'ไทรแอสซิกตอนปลาย ราว 210 ล้านปี (เดิม) หรือจูแรสซิกตอนต้น ราว 195 ล้านปี — ยังถกเถียง'),
    ('ภูกระดึง', 'จูแรสซิกตอนปลาย ราว 150 ล้านปี — ยังถกเถียง'),
    ('เสาขัว', 'ครีเทเชียสตอนต้น ราว 134–132 ล้านปี'),
    ('โคกกรวด', 'ครีเทเชียสตอนต้น ราว 125–113 ล้านปี — ยังไม่แน่นอน'),
]

# ---------- html helpers ----------
CSS_REL = '/learn/learn.css'

def css_version():
    p = os.path.join(OUT, 'learn.css')
    return hashlib.sha256(open(p, 'rb').read()).hexdigest()[:8]

LLMS = {}  # path -> (title, desc), filled by page() for /llms.txt

# Hand-made indexable pages under web/learn/ that this script does not generate (kept in sitemap + llms.txt).
# Title/description are read from the page itself.
EXTRA_PAGES = ['/learn/how-to-play/']

def page_meta(path):
    f = os.path.join(ROOT, 'web', path.strip('/'), 'index.html')
    t = open(f, encoding='utf-8').read()
    title = html.unescape(re.search(r'<title>(.*?)</title>', t, re.S).group(1).strip())
    desc = html.unescape(re.search(r'<meta name="description" content="(.*?)">', t, re.S).group(1).strip())
    return title, desc

def page(path, title, desc, h1, body_html, crumbs, jsonld_extra=None, og_type='article'):
    url = SITE + path
    LLMS[path] = (title, desc)
    ld = [{
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': SITE + u} for i, (n, u) in enumerate(crumbs)],
    }]
    if og_type == 'article':
        ld.append({
            '@context': 'https://schema.org', '@type': 'Article', 'headline': h1, 'description': desc,
            'inLanguage': 'th', 'dateModified': UPDATED, 'mainEntityOfPage': url,
            'author': {'@type': 'Organization', 'name': 'AaiixZ', 'url': 'https://aaiixz.com/'},
            'publisher': {'@type': 'Organization', 'name': 'AaiixZ', 'url': 'https://aaiixz.com/', 'logo': {'@type': 'ImageObject', 'url': SITE + '/icons/icon-512.png'}},
            'image': SITE + '/icons/icon-512.png',
        })
    ld += jsonld_extra or []
    crumbs_html = ' › '.join(f'<a href="{e(u)}">{e(n)}</a>' for n, u in crumbs[:-1]) + (' › ' if len(crumbs) > 1 else '') + f'<span>{e(crumbs[-1][0])}</span>'
    return f'''<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="theme-color" content="#0b1026">
<meta property="og:type" content="{og_type}">
<meta property="og:site_name" content="AaiixZ : DinoTrak">
<meta property="og:locale" content="th_TH">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/icons/icon-512.png">
<meta name="twitter:card" content="summary">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="stylesheet" href="{CSS_REL}?v={css_version()}">
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body>
<header class="top"><a class="brand" href="/learn/"><img src="/icons/icon-192.png" width="32" height="32" alt="" loading="lazy"> <b>DinoTrak</b> <span>ความรู้ไดโนเสาร์</span></a>
<a class="play" href="/">เล่นเกม</a></header>
<main>
<nav class="crumbs" aria-label="breadcrumb">{crumbs_html}</nav>
<h1>{e(h1)}</h1>
{body_html}
<aside class="cta"><b>ตามรอยไดโนเสาร์บนแผนที่จริง</b><p>DinoTrak เกมเดินสำรวจ ขุดฟอสซิล ปลุกชีพไดโนเสาร์ มีไดโนเสาร์ไทย 15 ชนิดและไดโนเสาร์จากทั่วโลก 20 ชนิด · อยู่ระหว่างพัฒนา ยังไม่เปิดให้บริการเต็มรูปแบบ</p><a class="btn" href="/">เปิดเกม DinoTrak</a></aside>
</main>
<footer><p>ข้อมูลในหน้านี้เรียบเรียงจากเอกสารและข่าวตามรายการอ้างอิง ปรับปรุงล่าสุด {UPDATED_TH} · รูปไดโนเสาร์ในเกมเป็นการ์ตูน ไม่ใช่ข้อมูลทางวิทยาศาสตร์ · พบข้อมูลผิด แจ้ง <a href="mailto:support@aaiixz.com">support@aaiixz.com</a></p>
<p><a href="https://aaiixz.com/">AaiixZ ค่ายเกมไทย</a> · <a href="/learn/">ความรู้ไดโนเสาร์</a> · <a href="/learn/thai-dinosaurs/">ไดโนเสาร์ไทย</a> · <a href="/learn/fossil-sites/">แหล่งฟอสซิล</a></p></footer>
</body>
</html>
'''

def sources_html(keys):
    lis = ''.join(f'<li><a href="{e(SRC[k][1])}" rel="noopener nofollow">{e(SRC[k][0])}</a></li>' for k in keys)
    return f'<h2>แหล่งอ้างอิง</h2><ul class="src">{lis}</ul>'

def write(path, content):
    fp = os.path.join(ROOT, 'web', path.strip('/'), 'index.html')
    os.makedirs(os.path.dirname(fp), exist_ok=True)
    open(fp, 'w', encoding='utf-8').write(content)

CSS = '''
:root { color-scheme: dark; --bg: #0b1026; --ink: #eef1ff; --muted: #aab4ea; --card: #1b2350; --line: #3a4590; --accent: #35f2ff; --amber: #ffc94d; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.75 "IBM Plex Sans Thai", "Noto Sans Thai", "Sarabun", system-ui, sans-serif; }
a { color: var(--accent); }
.top { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 16px; border-bottom: 1px solid var(--line); background: #0e1535; position: sticky; top: 0; z-index: 2; }
.brand { display: flex; align-items: center; gap: 8px; color: #fff; text-decoration: none; min-width: 0; }
.brand img { border-radius: 8px; }
.brand span { color: var(--muted); font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.play, .btn { display: inline-block; background: linear-gradient(#6ff8ff, #17a9d1); color: #04304a; font-weight: 700; text-decoration: none; padding: 8px 16px; border-radius: 12px; }
main { max-width: 760px; margin: 0 auto; padding: 16px 16px 40px; }
.crumbs { font-size: 14px; color: var(--muted); margin-bottom: 8px; overflow-wrap: anywhere; }
h1 { font-size: 26px; line-height: 1.35; margin: 4px 0 14px; }
h2 { font-size: 20px; margin: 28px 0 8px; line-height: 1.4; }
p { margin: 0 0 12px; }
.answer { background: var(--card); border-left: 4px solid var(--accent); border-radius: 10px; padding: 12px 14px; margin: 0 0 18px; }
.answer b { display: block; color: var(--accent); font-size: 14px; margin-bottom: 2px; }
dl.facts { display: grid; grid-template-columns: max-content 1fr; gap: 6px 14px; background: var(--card); border-radius: 10px; padding: 12px 14px; margin: 0 0 18px; font-size: 16px; }
dl.facts dt { color: var(--muted); }
dl.facts dd { margin: 0; }
.scroll { overflow-x: auto; margin: 0 0 14px; }
table { width: 100%; border-collapse: collapse; font-size: 15px; min-width: 640px; background: var(--card); border-radius: 10px; overflow: hidden; }
th, td { text-align: left; vertical-align: top; padding: 8px 10px; border-bottom: 1px solid var(--line); }
th { background: #232d6a; }
td i { white-space: nowrap; }
ul.src { padding-left: 20px; font-size: 15px; overflow-wrap: anywhere; }
.cards { list-style: none; padding: 0; display: grid; gap: 10px; }
.cards li a { display: block; background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; text-decoration: none; color: var(--ink); }
.cards li a b { display: block; color: var(--accent); }
.cards li a span { color: var(--muted); font-size: 15px; }
.draft { background: #3a2f10; border-left: 4px solid var(--amber); border-radius: 10px; padding: 10px 14px; font-size: 15px; }
.cta { margin-top: 32px; background: linear-gradient(#232d6a, #1b2350); border: 2px solid var(--accent); border-radius: 14px; padding: 14px 16px; }
.cta p { color: var(--muted); font-size: 15px; margin: 4px 0 12px; }
details { background: var(--card); border-radius: 10px; padding: 10px 14px; margin: 0 0 8px; }
summary { cursor: pointer; font-weight: 600; }
footer { border-top: 1px solid var(--line); padding: 16px; color: var(--muted); font-size: 14px; text-align: center; }
@media (max-width: 480px) { h1 { font-size: 23px; } dl.facts { grid-template-columns: 1fr; gap: 0; } dl.facts dt { margin-top: 8px; } }
'''

def build():
    os.makedirs(OUT, exist_ok=True)
    open(os.path.join(OUT, 'learn.css'), 'w', encoding='utf-8').write(CSS.strip() + '\n')
    urls = ['/learn/', '/learn/thai-dinosaurs/']

    # --- species pages
    for slug, s in SPECIES.items():
        path = f'/learn/thai-dinosaurs/{slug}/'
        urls.append(path)
        facts = ''.join(f'<dt>{e(k)}</dt><dd>{e(v)}</dd>' for k, v in s['facts'])
        secs = ''.join(f'<h2>{e(h)}</h2><p>{e(t)}</p>' for h, t in s['body'])
        others = ''.join(f'<li><a href="/learn/thai-dinosaurs/{k}/"><b>{e(v["th"])}</b><span>{e(v["latin"])}</span></a></li>' for k, v in SPECIES.items() if k != slug)
        body = (f'<p class="answer"><b>คำตอบสั้น</b>{e(s["answer"])}</p>'
                f'<dl class="facts">{facts}</dl>{secs}'
                f'<h2>ตามรอยตัวนี้ในเกม</h2><p>{e(s["th"])} เป็นหนึ่งในไดโนเสาร์ไทยที่ DinoTrak ใส่ไว้ในเกม ผู้เล่นเดินสำรวจตามแผนที่จริงเพื่อขุดฟอสซิลและสะสมไดโนเสาร์ (ภาพในเกมเป็นการ์ตูน) · <a href="/learn/thai-dinosaurs/">ดูไดโนเสาร์ไทยทั้ง 15 ชนิด</a></p>'
                f'<h2>ไดโนเสาร์ไทยตัวอื่น</h2><ul class="cards">{others}</ul>'
                + sources_html(s['src']))
        crumbs = [('DinoTrak', '/'), ('ความรู้ไดโนเสาร์', '/learn/'), ('ไดโนเสาร์ไทย', '/learn/thai-dinosaurs/'), (s['th'], path)]
        write(path, page(path, s['title'], s['desc'], f'{s["th"]} ({s["latin"].split()[0]})', body, crumbs))

    for slug, v in SPECIES2.items():
        row = next(r for r in THAI if r[0] == v['latin'])
        _, yr, fm, where, _ln, _note, _slug = row
        path = f'/learn/thai-dinosaurs/{slug}/'
        urls.append(path)
        genus = v['latin'].split()[0]
        th = TH2[slug]
        rest = v['title'].split(' ', 2 if slug == 'psittacosaurus-sattayaraki' else 1)[-1]
        title = f'{th} ({v["latin"] if slug == "psittacosaurus-sattayaraki" else genus}) {rest}'
        answer = f'{th} ({v["latin"]}) เป็น{v["kind"]} พบที่{where} ในหมวดหิน{fm} ตั้งชื่อปี {yr}'
        facts = ''.join(f'<dt>{e(a)}</dt><dd>{e(b)}</dd>' for a, b in [('ตั้งชื่อ', str(yr)), ('หมวดหิน', fm), ('ที่พบ', where), ('ขนาด', v['size']), ('อาหาร', v['diet'])])
        secs = (f'<h2>ซากที่พบ</h2><p>{e(v["material"])}</p><h2>ชื่อมาจากไหน</h2><p>{e(v["origin"])}</p>'
                f'<h2>ข้อควรรู้</h2><p>{e(v["notable"])}</p><h2>ที่ยังถกเถียงหรือไม่แน่นอน</h2><p>{e(v["disputed"])}</p>')
        others = ''.join(f'<li><a href="/learn/thai-dinosaurs/{k}/"><b>{e(o["latin"].split()[0])}</b><span>{e(o["latin"])}</span></a></li>' for k, o in list(SPECIES2.items())[:0])
        body = (f'<p class="answer"><b>คำตอบสั้น</b>{e(answer)}</p><dl class="facts">{facts}</dl>{secs}'
                f'<h2>ตามรอยตัวนี้ในเกม</h2><p>{e(genus)} เป็นหนึ่งในไดโนเสาร์ไทยที่ DinoTrak ใส่ไว้ในเกม ผู้เล่นเดินสำรวจตามแผนที่จริงเพื่อขุดฟอสซิลและสะสมไดโนเสาร์ (ภาพในเกมเป็นการ์ตูน) · <a href="/learn/thai-dinosaurs/">ดูไดโนเสาร์ไทยทั้ง 15 ชนิด</a> · <a href="/learn/fossil-sites/">แหล่งฟอสซิลและพิพิธภัณฑ์</a></p>'
                + sources_html(v['src'] + ['jcu'] if fm.startswith('เสาขัว') else v['src']))
        crumbs = [('DinoTrak', '/'), ('ความรู้ไดโนเสาร์', '/learn/'), ('ไดโนเสาร์ไทย', '/learn/thai-dinosaurs/'), (genus, path)]
        write(path, page(path, title, f'{th} ({v["latin"]}) {v["kind"]} ตั้งชื่อปี {yr} พบที่{where} — ขนาด ที่มาของชื่อ และข้อถกเถียง พร้อมแหล่งอ้างอิง', f'{th} ({v["latin"]})', body, crumbs))

    # --- thai dinosaurs list
    rows = ''
    for latin, yr, fm, where, ln, note, slug in sorted(THAI, key=lambda r: r[1]):
        name = f'<i>{e(latin)}</i>'
        if slug:
            name = f'<a href="/learn/thai-dinosaurs/{slug}/">{name}</a>'
        rows += f'<tr><td>{name}</td><td>{yr}</td><td>{e(fm)}</td><td>{e(where)}</td><td>{e(ln)}</td><td>{e(note)}</td></tr>'
    fm_rows = ''.join(f'<tr><td>{e(a)}</td><td>{e(b)}</td></tr>' for a, b in FORMATIONS)
    faq_html = ''.join(f'<details><summary>{e(q)}</summary><p>{e(a)}</p></details>' for q, a in FAQ_THAI)
    faq_ld = {'@context': 'https://schema.org', '@type': 'FAQPage',
              'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in FAQ_THAI]}
    items = ''.join(f'<li><a href="/learn/thai-dinosaurs/{k}/"><b>{e(v["th"])}</b><span>{e(v["latin"])}</span></a></li>' for k, v in SPECIES.items())
    items += ''.join(f'<li><a href="/learn/thai-dinosaurs/{k}/"><b>{e(TH2[k])}</b><span>{e(v["latin"])}</span></a></li>' for k, v in SPECIES2.items())
    answer = FAQ_THAI[0][1]
    body = (f'<p class="answer"><b>คำตอบสั้น</b>{e(answer)}</p>'
            f'<p>ไดโนเสาร์ไทยทั้งหมดพบในภาคตะวันออกเฉียงเหนือ จากหมวดหินในกลุ่มโคราช ตารางด้านล่างเรียงตามปีที่ตั้งชื่อ</p>'
            f'<h2>รายชื่อไดโนเสาร์ไทย 15 ชนิด</h2><div class="scroll"><table><thead><tr><th>ชื่อวิทยาศาสตร์</th><th>ปีตั้งชื่อ</th><th>หมวดหิน</th><th>ที่พบ</th><th>ความยาว</th><th>หมายเหตุ</th></tr></thead><tbody>{rows}</tbody></table></div>'
            f'<p>ความยาวคือค่าโดยประมาณจากเอกสารหรือข่าวที่อ้างอิง ชนิดที่รู้จักจากฟันหรือกระดูกเพียงบางชิ้นจึงยังไม่ทราบขนาด</p>'
            f'<h2>หน้าละชนิด</h2><ul class="cards">{items}</ul>'
            f'<h2>หมวดหินที่พบไดโนเสาร์ไทย และอายุ</h2><div class="scroll"><table style="min-width:0"><thead><tr><th>หมวดหิน</th><th>อายุ</th></tr></thead><tbody>{fm_rows}</tbody></table></div>'
            f'<h2>คำถามที่พบบ่อย</h2>{faq_html}'
            f'<h2>ตามรอยไดโนเสาร์ไทยในเกม</h2><p>DinoTrak ใส่ไดโนเสาร์ไทยครบทั้ง 15 ชนิดไว้ให้ผู้เล่นตามหาจากรอยแยกเวลาบนแผนที่จริง (ภาพในเกมเป็นการ์ตูน) · <a href="/">เปิดเกม</a></p>'
            + sources_html(THAI_SRC_KEYS))
    path = '/learn/thai-dinosaurs/'
    crumbs = [('DinoTrak', '/'), ('ความรู้ไดโนเสาร์', '/learn/'), ('ไดโนเสาร์ไทย', path)]
    write(path, page(path, 'ไดโนเสาร์ไทยมีกี่ชนิด? รายชื่อ 15 ชนิด พร้อมที่พบและอายุ (อัปเดต 2569)',
                     'ไดโนเสาร์ไทยที่ตั้งชื่อแล้ว 15 ชนิด ตั้งแต่ภูเวียงโกซอรัสถึงนาคาไททันและอุรากาซอรัส — ปีที่ตั้งชื่อ หมวดหิน แหล่งที่พบ ขนาด พร้อมแหล่งอ้างอิง',
                     'ไดโนเสาร์ไทยมีกี่ชนิด? รายชื่อ 15 ชนิด', body, crumbs, [faq_ld]))

    # --- fossil sites
    cards = ''
    keys = []
    for prov, name, facts, ks in SITES:
        cards += f'<h2>{e(prov)} — {e(name)}</h2><ul>' + ''.join(f'<li>{e(f)}</li>' for f in facts) + '</ul>'
        keys += [k for k in ks if k not in keys]
    body = ('<p class="answer"><b>คำตอบสั้น</b>แหล่งไดโนเสาร์สำคัญของไทยอยู่ในภาคอีสาน ที่ภูเวียง (ขอนแก่น) และภูกุ้มข้าว (กาฬสินธุ์) ซึ่งมีพิพิธภัณฑ์ให้เข้าชม ส่วนแหล่งขุดค้นใหม่ เช่น ชัยภูมิและภูน้อย ส่วนใหญ่เป็นแหล่งวิจัย ยังไม่ใช่ที่เที่ยวเปิดถาวร</p>'
            '<p class="draft">เวลาเปิด ราคา และการปิดปรับปรุงเปลี่ยนได้ เราไม่ลงตัวเลขที่ยืนยันกับเว็บทางการไม่ได้ — ตรวจกับต้นทางก่อนเดินทางทุกครั้ง</p>'
            + cards + '<h2>ตามรอยในเกม</h2><p>DinoTrak ให้ผู้เล่นเดินสำรวจบนแผนที่จริงเพื่อตามหาไดโนเสาร์ไทยที่พบในแหล่งเหล่านี้ (ภาพในเกมเป็นการ์ตูน) · <a href="/">เปิดเกม</a> · <a href="/learn/thai-dinosaurs/">ดูไดโนเสาร์ไทยทั้ง 15 ชนิด</a></p>'
            + sources_html(keys))
    path = '/learn/fossil-sites/'
    urls.append(path)
    crumbs = [('DinoTrak', '/'), ('ความรู้ไดโนเสาร์', '/learn/'), ('แหล่งฟอสซิล', path)]
    write(path, page(path, 'แหล่งฟอสซิลและพิพิธภัณฑ์ไดโนเสาร์ในไทย: ภูเวียง ภูกุ้มข้าว พิพิธภัณฑ์สิรินธร', 'รวมแหล่งขุดค้นและพิพิธภัณฑ์ไดโนเสาร์ในประเทศไทยรายจังหวัด ภูเวียง กาฬสินธุ์ ชัยภูมิ นครราชสีมา หนองบัวลำภู มหาสารคาม กรุงเทพฯ พร้อมแหล่งอ้างอิง',
                     'แหล่งฟอสซิลและพิพิธภัณฑ์ไดโนเสาร์ในไทย', body, crumbs))

    # --- hub
    body = ('<p class="answer"><b>หน้านี้คืออะไร</b>รวมความรู้เรื่องไดโนเสาร์ที่พบในประเทศไทย เรียบเรียงจากเอกสารวิชาการและข่าวจากมหาวิทยาลัย ทุกหน้ามีแหล่งอ้างอิง ทำโดยทีม AaiixZ ผู้สร้างเกม DinoTrak</p>'
            '<ul class="cards"><li><a href="/learn/thai-dinosaurs/"><b>ไดโนเสาร์ไทยมีกี่ชนิด?</b><span>รายชื่อ 15 ชนิด ปีที่ตั้งชื่อ แหล่งที่พบ อายุหมวดหิน</span></a></li>'
            '<li><a href="/learn/fossil-sites/"><b>แหล่งฟอสซิลและพิพิธภัณฑ์ไดโนเสาร์ในไทย</b><span>ภูเวียง ภูกุ้มข้าว พิพิธภัณฑ์สิรินธร และอื่น ๆ รายจังหวัด</span></a></li>'
            '<li><a href="/learn/how-to-play/"><b>วิธีเล่น DinoTrak</b><span>คู่มือพร้อมภาพจากเกม ตั้งแต่เริ่มเล่นจนถึง AR</span></a></li>'
            + items + '</ul>'
            '<h2>เกี่ยวกับ DinoTrak</h2><p>DinoTrak เป็นเกมเดินสำรวจบนแผนที่จริง ตามรอยไดโนเสาร์ที่หลุดมาจากรอยแยกเวลา ขุดฟอสซิลและสะสมไดโนเสาร์ · อยู่ระหว่างพัฒนา ยังไม่เปิดให้บริการเต็มรูปแบบ · พัฒนาโดย <a href="https://aaiixz.com/">AaiixZ</a></p>')
    path = '/learn/'
    write(path, page(path, 'ความรู้ไดโนเสาร์ไทย — DinoTrak', 'รวมความรู้ไดโนเสาร์ที่พบในประเทศไทย รายชื่อ แหล่งที่พบ อายุ และที่มาของชื่อ พร้อมแหล่งอ้างอิง โดยทีมเกม DinoTrak',
                     'ความรู้ไดโนเสาร์ไทย', body, [('DinoTrak', '/'), ('ความรู้ไดโนเสาร์', path)], og_type='website'))

    # --- hand-made pages (exist only if someone made them)
    for path in EXTRA_PAGES:
        if os.path.exists(os.path.join(ROOT, 'web', path.strip('/'), 'index.html')):
            urls.append(path)
            LLMS[path] = page_meta(path)

    # --- sitemap (only indexable pages; the game page '/' is indexable since 26 Oct 2026)
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u in ['/'] + urls:
        sm.append(f'  <url><loc>{SITE}{u}</loc><lastmod>{UPDATED}</lastmod></url>')
    sm.append('</urlset>')
    open(os.path.join(ROOT, 'web', 'sitemap.xml'), 'w', encoding='utf-8').write('\n'.join(sm) + '\n')
    write_llms()
    print('learn pages:', len(urls))

def write_llms():
    """/llms.txt (llmstxt.org): plain markdown map of the indexable pages, for AI search/answer engines."""
    def item(path):
        t, d = LLMS[path]
        return f'- [{t}]({SITE}{path}): {d}'
    species = sorted(p for p in LLMS if p.startswith('/learn/thai-dinosaurs/') and p != '/learn/thai-dinosaurs/')
    guides = [p for p in ['/learn/', '/learn/thai-dinosaurs/', '/learn/fossil-sites/'] + EXTRA_PAGES if p in LLMS]
    out = [
        '# AaiixZ : DinoTrak',
        '',
        '> เกมเดินสำรวจโลกจริงด้วย GPS บนเว็บมือถือ ตามรอยไดโนเสาร์ที่หลุดมาจากรอยแยกเวลา ขุดฟอสซิล และสะสมไดโนเสาร์ไทย 15 ชนิดกับไดโนเสาร์ทั่วโลก 20 ชนิด · เล่นฟรี · อยู่ระหว่างพัฒนา ยังไม่เปิดให้บริการเต็มรูปแบบ · พัฒนาโดย AaiixZ ค่ายเกมไทย (https://aaiixz.com/)',
        '',
        '- เว็บหลักของเกมคือ https://dinotrak.com เท่านั้น',
        '- ภาษาในเกม: ไทย อังกฤษ ลาว',
        '- ภาพไดโนเสาร์ในเกมเป็นการ์ตูน ไม่ใช่ข้อมูลทางวิทยาศาสตร์ ข้อเท็จจริงเรื่องไดโนเสาร์ไทยอยู่ในหน้าความรู้ด้านล่าง ซึ่งทุกหน้ามีแหล่งอ้างอิง',
        '- ติดต่อ / แจ้งข้อมูลผิด: support@aaiixz.com',
        '',
        '## เกม',
        '',
        f'- [DinoTrak — เกมตามรอยไดโนเสาร์บนแผนที่จริง]({SITE}/): หน้าเกม (ต้องเปิด JavaScript และ GPS)',
        '',
        '## คู่มือและความรู้ไดโนเสาร์ไทย',
        '',
        *[item(p) for p in guides],
        '',
        '## ไดโนเสาร์ไทยรายชนิด',
        '',
        *[item(p) for p in species],
        '',
        '## Optional',
        '',
        f'- [ข้อกำหนดการใช้งาน]({SITE}/terms.html)',
        f'- [นโยบายความเป็นส่วนตัว]({SITE}/privacy.html)',
        '',
    ]
    open(os.path.join(ROOT, 'web', 'llms.txt'), 'w', encoding='utf-8').write('\n'.join(out))

build()
