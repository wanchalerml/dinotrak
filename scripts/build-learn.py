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
    ('Vayuraptor nongbualamphuensis', 2019, 'เสาขัว', 'อุทยานแห่งชาติภูเก้า–ภูพานคำ หนองบัวลำภู', 'ราว 4.5 ม.', '', None),
    ('Minimocursor phunoiensis', 2023, 'ภูกระดึง', 'ภูน้อย กาฬสินธุ์', 'ราว 2 ม. (ตัวเต็มวัย · ตัวที่พบเป็นตัวอ่อน)', '', None),
    ('Isanosaurus attavipachi', 2000, 'น้ำพอง', 'ภูนกเขียน ชัยภูมิ', 'ราว 6.5 ม. (ตัวที่พบอาจยังไม่โตเต็มที่)', 'ตั้งชื่อให้ ปรีชา อรรถวิภัชน์ · อายุหินยังถกเถียง', 'isanosaurus'),
    ('Siamodon nimngami', 2011, 'โคกกรวด', 'บ้านสะพานหิน นครราชสีมา', 'ยังไม่ทราบ', 'ตั้งชื่อให้ วิทยา นิ่มงาม ผู้มอบฟอสซิล', None),
    ('Nagatitan chaiyaphumensis', 2026, 'โคกกรวด', 'บ้านพนังเสือ ชัยภูมิ', 'ราว 27 ม.', 'ใหญ่ที่สุดในไทยและเอเชียตะวันออกเฉียงใต้ที่พบ ณ ตอนนี้', 'nagatitan'),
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
        answer='นาคาไททัน (Nagatitan chaiyaphumensis) เป็นไดโนเสาร์ซอโรพอดกินพืชยาวราว 27 เมตร ซึ่งทีมวิจัยไทย–อังกฤษประกาศเมื่อ 14 พ.ค. 2569 ในวารสาร Scientific Reports พบที่บ้านพนังเสือ จังหวัดชัยภูมิ ในหมวดหินโคกกรวด ถือเป็นไดโนเสาร์ที่ใหญ่ที่สุดที่พบในไทยและเอเชียตะวันออกเฉียงใต้ ณ ตอนนี้',
        facts=[('ตีพิมพ์', '14 พ.ค. 2569 (2026) ในวารสาร Scientific Reports'), ('หมวดหิน', 'โคกกรวด'), ('ที่พบ', 'บ้านพนังเสือ อ.หนองบัวระเหว จังหวัดชัยภูมิ'), ('อายุ', 'ครีเทเชียสตอนต้น ราว 100–120 ล้านปี (แหล่งข่าวให้ช่วงต่างกันเล็กน้อย)'), ('ขนาด', 'ราว 27 เมตร · น้ำหนักประมาณ 26–27 ตัน'), ('อาหาร', 'พืช')],
        body=[
            ('ชื่อมาจากไหน', '“นาคา” คือพญานาคในความเชื่อของไทยและเอเชียตะวันออกเฉียงใต้ “ไททัน” คือยักษ์ในเทพปกรณัมกรีก ส่วนชื่อชนิดอ้างถึงจังหวัดชัยภูมิ'),
            ('ค้นพบได้อย่างไร', 'ชาวบ้านสังเกตเห็นก้อนหินคล้ายกระดูกที่สระน้ำสาธารณะเมื่อเดือนมีนาคม 2559 เจ้าหน้าที่ตรวจสอบและยืนยันว่าเป็นกระดูกไดโนเสาร์ ก่อนเริ่มการขุดค้นอย่างเป็นระบบ ซากที่พบมีกระดูกสันหลัง ซี่โครง กระดูกเชิงกราน และกระดูกขา รวมถึงกระดูกต้นแขนยาวราว 1.78 เมตร'),
            ('ใครวิจัย', 'ทีมจากกรมทรัพยากรธรณี ศูนย์วิจัยและการศึกษาบรรพชีวินวิทยา มหาวิทยาลัยมหาสารคาม และ University College London (UCL)'),
            ('ตัวเลขที่ควรระวัง', 'น้ำหนักและช่วงอายุที่แต่ละสื่อรายงานต่างกันเล็กน้อย (26 หรือ 27 ตัน · 100–120 หรือ 115–100 ล้านปี) เราจึงใช้คำว่า “ราว” และอ้างอิงแหล่งข่าวมหาวิทยาลัยเป็นหลัก'),
        ],
        src=['ucl', 'thaipbs', 'scinews'],
    ),
}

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

def page(path, title, desc, h1, body_html, crumbs, jsonld_extra=None, og_type='article'):
    url = SITE + path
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
<p><a href="https://aaiixz.com/">AaiixZ ค่ายเกมไทย</a> · <a href="/learn/">ความรู้ไดโนเสาร์</a> · <a href="/learn/thai-dinosaurs/">ไดโนเสาร์ไทย</a></p></footer>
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

    # --- hub
    body = ('<p class="answer"><b>หน้านี้คืออะไร</b>รวมความรู้เรื่องไดโนเสาร์ที่พบในประเทศไทย เรียบเรียงจากเอกสารวิชาการและข่าวจากมหาวิทยาลัย ทุกหน้ามีแหล่งอ้างอิง ทำโดยทีม AaiixZ ผู้สร้างเกม DinoTrak</p>'
            '<ul class="cards"><li><a href="/learn/thai-dinosaurs/"><b>ไดโนเสาร์ไทยมีกี่ชนิด?</b><span>รายชื่อ 15 ชนิด ปีที่ตั้งชื่อ แหล่งที่พบ อายุหมวดหิน</span></a></li>'
            + items + '</ul>'
            '<h2>เกี่ยวกับ DinoTrak</h2><p>DinoTrak เป็นเกมเดินสำรวจบนแผนที่จริง ตามรอยไดโนเสาร์ที่หลุดมาจากรอยแยกเวลา ขุดฟอสซิลและสะสมไดโนเสาร์ · อยู่ระหว่างพัฒนา ยังไม่เปิดให้บริการเต็มรูปแบบ · พัฒนาโดย <a href="https://aaiixz.com/">AaiixZ</a></p>')
    path = '/learn/'
    write(path, page(path, 'ความรู้ไดโนเสาร์ไทย — DinoTrak', 'รวมความรู้ไดโนเสาร์ที่พบในประเทศไทย รายชื่อ แหล่งที่พบ อายุ และที่มาของชื่อ พร้อมแหล่งอ้างอิง โดยทีมเกม DinoTrak',
                     'ความรู้ไดโนเสาร์ไทย', body, [('DinoTrak', '/'), ('ความรู้ไดโนเสาร์', path)], og_type='website'))

    # --- sitemap (only indexable pages; '/' joins once the game page drops noindex)
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u in urls:
        sm.append(f'  <url><loc>{SITE}{u}</loc><lastmod>{UPDATED}</lastmod></url>')
    sm.append('</urlset>')
    open(os.path.join(ROOT, 'web', 'sitemap.xml'), 'w', encoding='utf-8').write('\n'.join(sm) + '\n')
    print('learn pages:', len(urls))

build()
