// 말문클릭 신규 기능(2026-12-15) — 📝 TOPIK I·II 실전 게임 전용 i18n 키.
// 기존 locale JSON 은 수정하지 않고 locales/index.js 에서 deep-merge 한다.
// topik.entry.*  : 게임 학습 목록 상단 안내 카드
// topik.intro.*  : 게임 소개·급수 선택 화면
// p5.navGroups.topikGame : 상단 메뉴 '학습' 그룹
// game.catalog.topik_exam.name/desc : 게임 카드 이름·설명

export const P8_TRANSLATIONS = {
  ko: {
    topik: {
      entry: {
        title: '📝 TOPIK 실전 게임',
        desc: 'TOPIK I 초급 · TOPIK II 중·고급을 골라 실제 시험 유형 10문제를 풀어 보세요. 타이머·해설·오답 복습까지 한 번에.',
        cta: '지금 도전',
        aria: 'TOPIK 실전 게임 시작하기',
      },
      intro: {
        badge: 'TOPIK I · II 실전',
        heroTitle: 'TOPIK 실전 게임',
        heroDesc:
          '실제 TOPIK 읽기 시험 유형 그대로 — 어휘·문법, 빈칸, 순서 배열, 중심 생각, 내용 일치를 한 판 10문제로 풀어 보세요.',
        heroInfo: '한 판 {total}문제 · 100점 만점 · 타이머 · 해설 · 오답 복습',
        selectLevelTitle: '급수를 선택하세요',
        selectLevelDesc:
          '중·고급 학생은 TOPIK II 중·고급을 권합니다. 처음이라면 TOPIK I 초급부터 시작해 보세요.',
        level1Desc: '초급(1~2급) 수준의 짧은 지문과 기본 어휘·문법 문제입니다.',
        level2Desc: '중·고급(3~6급) 수준의 긴 지문과 추론·내용 일치 문제입니다.',
        secondsLine: '문제당 {n}초 타이머',
        poolLine: '문항 {n}개 중 {total}문제 랜덤 출제',
        start: '시작하기',
        backToLearning: '게임 학습으로',
        typesTitle: '이런 유형이 나와요',
        type: {
          vocab: '어휘와 문법을 구별해 고르는 문제',
          blank: '문맥에 맞는 말을 빈칸에 넣는 문제',
          order: '단어를 순서대로 배열해 문장을 만드는 문제',
          main: '글쓴이가 말하려는 중심 생각을 찾는 문제',
          match: '지문의 내용과 같은 것을 고르는 문제',
        },
        howTitle: '이렇게 풀어요',
        step1: '급수를 고르고 시작하세요.',
        step2: '문제마다 제한 시간이 있어요. 시간이 다 되면 자동으로 오답 처리됩니다.',
        step3: '답을 고르면 바로 정답과 해설이 나와요.',
        step4: '결과 화면에서 유형별 정확도를 보고 틀린 문제만 다시 풀 수 있어요.',
        startLevel2: 'TOPIK II 중·고급 시작',
        startLevel1: 'TOPIK I 초급 시작',
      },
    },
    p5: { navGroups: { topikGame: 'TOPIK 실전' } },
    game: {
      catalog: {
        topik_exam: {
          name: 'TOPIK 실전 게임',
          desc: '실제 TOPIK 읽기 유형(어휘·문법, 빈칸, 순서 배열, 중심 생각, 내용 일치)을 10문제로 풀어 보는 실전 게임입니다. 급수를 고르고 타이머 안에서 풀면 해설과 오답 복습까지 이어집니다.',
        },
      },
    },
  },
  en: {
    topik: {
      entry: {
        title: '📝 TOPIK Practice Game',
        desc: 'Choose TOPIK I (beginner) or TOPIK II (intermediate–advanced) and answer 10 questions in the real exam style — with a timer, explanations and wrong-answer review.',
        cta: 'Start now',
        aria: 'Start the TOPIK practice game',
      },
      intro: {
        badge: 'TOPIK I · II practice',
        heroTitle: 'TOPIK Practice Game',
        heroDesc:
          'Real TOPIK reading question types — vocabulary and grammar, fill in the blank, sentence order, main idea and content match — 10 questions per round.',
        heroInfo: '{total} questions per round · 100 points · timer · explanations · wrong-answer review',
        selectLevelTitle: 'Choose your level',
        selectLevelDesc:
          'For intermediate and advanced learners we recommend TOPIK II. If this is your first time, start with TOPIK I.',
        level1Desc: 'Short passages with basic vocabulary and grammar at the TOPIK I level (grades 1–2).',
        level2Desc: 'Longer passages with inference and content-match questions at the TOPIK II level (grades 3–6).',
        secondsLine: '{n} seconds per question',
        poolLine: '{total} questions drawn at random from {n}',
        start: 'Start',
        backToLearning: 'Back to games',
        typesTitle: 'Question types',
        type: {
          vocab: 'Choose the right vocabulary or grammar',
          blank: 'Fill in the blank that fits the context',
          order: 'Arrange the words to build a sentence',
          main: "Find the writer's main idea",
          match: 'Choose the statement that matches the passage',
        },
        howTitle: 'How to play',
        step1: 'Pick a level and start.',
        step2: 'Each question has a time limit. When time runs out, it is marked wrong automatically.',
        step3: 'As soon as you answer, the correct answer and explanation appear.',
        step4: 'On the result screen, check your accuracy by type and retry only the questions you missed.',
        startLevel2: 'Start TOPIK II',
        startLevel1: 'Start TOPIK I',
      },
    },
    p5: { navGroups: { topikGame: 'TOPIK practice' } },
    game: {
      catalog: {
        topik_exam: {
          name: 'TOPIK practice game',
          desc: 'Practise real TOPIK reading question types — vocabulary and grammar, fill in the blank, sentence order, main idea and content match — in 10 questions, with explanations and wrong-answer review.',
        },
      },
    },
  },
  ja: {
    topik: {
      entry: {
        title: '📝 TOPIK実戦ゲーム',
        desc: 'TOPIK I(初級)・TOPIK II(中上級)を選んで、実際の試験タイプ10問に挑戦しましょう。タイマー・解説・間違い直しまで一度にできます。',
        cta: '今すぐ挑戦',
        aria: 'TOPIK実戦ゲームを始める',
      },
      intro: {
        badge: 'TOPIK I · II 実戦',
        heroTitle: 'TOPIK実戦ゲーム',
        heroDesc:
          '実際のTOPIK読解の出題タイプそのまま — 語彙・文法、穴埋め、文の並べ替え、中心思想、内容一致を1回10問で解いてみましょう。',
        heroInfo: '1回{total}問 · 100点満点 · タイマー · 解説 · 間違い直し',
        selectLevelTitle: '級を選んでください',
        selectLevelDesc: '中上級の学習者にはTOPIK IIをおすすめします。初めての方はTOPIK Iから始めてみましょう。',
        level1Desc: '初級(1~2級)レベルの短い文章と基本の語彙・文法の問題です。',
        level2Desc: '中上級(3~6級)レベルの長い文章と推論・内容一致の問題です。',
        secondsLine: '1問{n}秒',
        poolLine: '{n}問の中から{total}問をランダムに出題',
        start: '始める',
        backToLearning: 'ゲーム学習へ',
        typesTitle: '出題されるタイプ',
        type: {
          vocab: '語彙や文法を選ぶ問題',
          blank: '文脈に合う言葉を空欄に入れる問題',
          order: '単語を順番に並べて文を作る問題',
          main: '書き手の中心思想を探す問題',
          match: '文章の内容と合うものを選ぶ問題',
        },
        howTitle: '解き方',
        step1: '級を選んで始めます。',
        step2: '問題ごとに制限時間があります。時間が来ると自動で不正解になります。',
        step3: '答えを選ぶと、すぐに正解と解説が出ます。',
        step4: '結果画面でタイプ別の正答率を見て、間違えた問題だけ解き直せます。',
        startLevel2: 'TOPIK IIを始める',
        startLevel1: 'TOPIK Iを始める',
      },
    },
    p5: { navGroups: { topikGame: 'TOPIK実戦' } },
    game: {
      catalog: {
        topik_exam: {
          name: 'TOPIK実戦ゲーム',
          desc: '実際のTOPIK読解の出題タイプ(語彙・文法、穴埋め、文の並べ替え、中心思想、内容一致)を10問で解く実戦ゲームです。解説と間違い直しまで一度にできます。',
        },
      },
    },
  },
  es: {
    topik: {
      entry: {
        title: '📝 Juego práctico de TOPIK',
        desc: 'Elige TOPIK I (principiante) o TOPIK II (intermedio–avanzado) y responde 10 preguntas del estilo del examen real, con temporizador, explicaciones y repaso de errores.',
        cta: 'Empezar ahora',
        aria: 'Comenzar el juego práctico de TOPIK',
      },
      intro: {
        badge: 'TOPIK I · II práctico',
        heroTitle: 'Juego práctico de TOPIK',
        heroDesc:
          'Los tipos reales de lectura del TOPIK — vocabulario y gramática, completar el espacio, ordenar la frase, idea principal y coincidencia de contenido — 10 preguntas por ronda.',
        heroInfo: '{total} preguntas por ronda · 100 puntos · temporizador · explicaciones · repaso de errores',
        selectLevelTitle: 'Elige tu nivel',
        selectLevelDesc:
          'Para estudiantes intermedios y avanzados recomendamos TOPIK II. Si es tu primera vez, empieza con TOPIK I.',
        level1Desc: 'Textos cortos y vocabulario y gramática básicos del nivel TOPIK I (niveles 1 y 2).',
        level2Desc: 'Textos más largos con preguntas de inferencia y coincidencia de contenido del nivel TOPIK II (niveles 3 a 6).',
        secondsLine: '{n} segundos por pregunta',
        poolLine: '{total} preguntas al azar entre {n}',
        start: 'Empezar',
        backToLearning: 'Volver a los juegos',
        typesTitle: 'Tipos de preguntas',
        type: {
          vocab: 'Elegir el vocabulario o la gramática correctos',
          blank: 'Completar el espacio según el contexto',
          order: 'Ordenar las palabras para formar una frase',
          main: 'Encontrar la idea principal del autor',
          match: 'Elegir la opción que coincide con el texto',
        },
        howTitle: 'Cómo se juega',
        step1: 'Elige un nivel y empieza.',
        step2: 'Cada pregunta tiene tiempo límite. Si el tiempo se acaba, cuenta como error.',
        step3: 'Al responder aparecen de inmediato la respuesta correcta y la explicación.',
        step4: 'En la pantalla de resultados ves la precisión por tipo y puedes repetir solo las preguntas falladas.',
        startLevel2: 'Empezar TOPIK II',
        startLevel1: 'Empezar TOPIK I',
      },
    },
    p5: { navGroups: { topikGame: 'TOPIK práctico' } },
    game: {
      catalog: {
        topik_exam: {
          name: 'Juego práctico de TOPIK',
          desc: 'Practica los tipos reales de lectura del TOPIK — vocabulario y gramática, completar el espacio, ordenar la frase, idea principal y coincidencia de contenido — en 10 preguntas, con explicaciones y repaso de errores.',
        },
      },
    },
  },
  vi: {
    topik: {
      entry: {
        title: '📝 Game luyện thi TOPIK',
        desc: 'Chọn TOPIK I (sơ cấp) hoặc TOPIK II (trung – cao cấp) và làm 10 câu theo đúng kiểu đề thi thật, có đồng hồ, giải thích và ôn lại câu sai.',
        cta: 'Bắt đầu ngay',
        aria: 'Bắt đầu game luyện thi TOPIK',
      },
      intro: {
        badge: 'TOPIK I · II thực chiến',
        heroTitle: 'Game luyện thi TOPIK',
        heroDesc:
          'Đúng các dạng đọc hiểu của TOPIK — từ vựng và ngữ pháp, điền chỗ trống, sắp xếp câu, ý chính, đúng nội dung — mỗi lượt 10 câu.',
        heroInfo: '{total} câu mỗi lượt · 100 điểm · đồng hồ · giải thích · ôn câu sai',
        selectLevelTitle: 'Chọn cấp độ',
        selectLevelDesc: 'Học viên trung và cao cấp nên chọn TOPIK II. Nếu lần đầu, hãy bắt đầu với TOPIK I.',
        level1Desc: 'Đoạn ngắn cùng từ vựng và ngữ pháp cơ bản ở mức TOPIK I (cấp 1~2).',
        level2Desc: 'Đoạn dài hơn với câu hỏi suy luận và đúng nội dung ở mức TOPIK II (cấp 3~6).',
        secondsLine: '{n} giây mỗi câu',
        poolLine: 'Ra ngẫu nhiên {total} câu trong {n} câu',
        start: 'Bắt đầu',
        backToLearning: 'Về phần trò chơi',
        typesTitle: 'Các dạng câu hỏi',
        type: {
          vocab: 'Chọn từ vựng hoặc ngữ pháp đúng',
          blank: 'Điền từ phù hợp với ngữ cảnh',
          order: 'Sắp xếp các từ thành câu',
          main: 'Tìm ý chính của người viết',
          match: 'Chọn ý đúng với nội dung bài đọc',
        },
        howTitle: 'Cách chơi',
        step1: 'Chọn cấp độ rồi bắt đầu.',
        step2: 'Mỗi câu có thời gian giới hạn. Hết giờ sẽ tự động tính là sai.',
        step3: 'Chọn đáp án là hiện ngay đáp án đúng và giải thích.',
        step4: 'Ở màn hình kết quả, xem độ chính xác theo dạng và làm lại riêng những câu sai.',
        startLevel2: 'Bắt đầu TOPIK II',
        startLevel1: 'Bắt đầu TOPIK I',
      },
    },
    p5: { navGroups: { topikGame: 'Luyện TOPIK' } },
    game: {
      catalog: {
        topik_exam: {
          name: 'Game luyện thi TOPIK',
          desc: 'Luyện đúng các dạng câu hỏi đọc hiểu của TOPIK — từ vựng và ngữ pháp, điền chỗ trống, sắp xếp câu, ý chính, đúng nội dung bài — với 10 câu, kèm giải thích và ôn lại câu sai.',
        },
      },
    },
  },
  id: {
    topik: {
      entry: {
        title: '📝 Game Latihan TOPIK',
        desc: 'Pilih TOPIK I (dasar) atau TOPIK II (menengah–lanjut) dan kerjakan 10 soal seperti ujian sebenarnya, dengan pengatur waktu, pembahasan, dan ulang soal salah.',
        cta: 'Mulai sekarang',
        aria: 'Mulai game latihan TOPIK',
      },
      intro: {
        badge: 'TOPIK I · II latihan',
        heroTitle: 'Game Latihan TOPIK',
        heroDesc:
          'Tipe soal membaca TOPIK yang sebenarnya — kosakata dan tata bahasa, isi rumpang, urutkan kalimat, gagasan utama, kesesuaian isi — 10 soal per sesi.',
        heroInfo: '{total} soal per sesi · 100 poin · pengatur waktu · pembahasan · ulang soal salah',
        selectLevelTitle: 'Pilih tingkat',
        selectLevelDesc: 'Untuk pelajar menengah dan lanjut kami sarankan TOPIK II. Jika baru pertama, mulai dari TOPIK I.',
        level1Desc: 'Teks pendek serta kosakata dan tata bahasa dasar setara TOPIK I (level 1~2).',
        level2Desc: 'Teks lebih panjang dengan soal penalaran dan kesesuaian isi setara TOPIK II (level 3~6).',
        secondsLine: '{n} detik per soal',
        poolLine: '{total} soal dipilih acak dari {n} soal',
        start: 'Mulai',
        backToLearning: 'Kembali ke permainan',
        typesTitle: 'Tipe soal',
        type: {
          vocab: 'Memilih kosakata atau tata bahasa yang tepat',
          blank: 'Mengisi rumpang sesuai konteks',
          order: 'Menyusun kata menjadi kalimat',
          main: 'Menemukan gagasan utama penulis',
          match: 'Memilih pernyataan yang sesuai dengan teks',
        },
        howTitle: 'Cara bermain',
        step1: 'Pilih tingkat lalu mulai.',
        step2: 'Setiap soal punya batas waktu. Jika waktu habis, otomatis dihitung salah.',
        step3: 'Setelah menjawab, jawaban benar dan pembahasan langsung muncul.',
        step4: 'Di layar hasil, lihat ketepatan per tipe dan ulangi hanya soal yang salah.',
        startLevel2: 'Mulai TOPIK II',
        startLevel1: 'Mulai TOPIK I',
      },
    },
    p5: { navGroups: { topikGame: 'Latihan TOPIK' } },
    game: {
      catalog: {
        topik_exam: {
          name: 'Game latihan TOPIK',
          desc: 'Latih tipe soal membaca TOPIK yang sebenarnya — kosakata dan tata bahasa, isi rumpang, urutkan kalimat, gagasan utama, kesesuaian isi — dalam 10 soal, lengkap dengan pembahasan dan ulang soal salah.',
        },
      },
    },
  },
  th: {
    topik: {
      entry: {
        title: '📝 เกมฝึกข้อสอบ TOPIK',
        desc: 'เลือก TOPIK I (ระดับต้น) หรือ TOPIK II (ระดับกลาง–สูง) แล้วทำ 10 ข้อในรูปแบบข้อสอบจริง มีตัวจับเวลา คำอธิบาย และทบทวนข้อผิด',
        cta: 'เริ่มเลย',
        aria: 'เริ่มเกมฝึกข้อสอบ TOPIK',
      },
      intro: {
        badge: 'TOPIK I · II ฝึกจริง',
        heroTitle: 'เกมฝึกข้อสอบ TOPIK',
        heroDesc:
          'รูปแบบการอ่าน TOPIK จริง — คำศัพท์และไวยากรณ์ เติมช่องว่าง เรียงประโยค แนวคิดหลัก ความสอดคล้องของเนื้อหา — รอบละ 10 ข้อ',
        heroInfo: 'รอบละ {total} ข้อ · เต็ม 100 คะแนน · ตัวจับเวลา · คำอธิบาย · ทบทวนข้อผิด',
        selectLevelTitle: 'เลือกระดับ',
        selectLevelDesc: 'ผู้เรียนระดับกลางและสูงแนะนำ TOPIK II ถ้าเพิ่งเริ่ม ให้เริ่มจาก TOPIK I',
        level1Desc: 'บทความสั้นกับคำศัพท์และไวยากรณ์พื้นฐานระดับ TOPIK I (ระดับ 1~2)',
        level2Desc: 'บทความยาวขึ้นพร้อมข้อสอบการอนุมานและความสอดคล้องของเนื้อหาระดับ TOPIK II (ระดับ 3~6)',
        secondsLine: '{n} วินาทีต่อข้อ',
        poolLine: 'สุ่ม {total} ข้อจากทั้งหมด {n} ข้อ',
        start: 'เริ่ม',
        backToLearning: 'กลับไปหน้าเกม',
        typesTitle: 'รูปแบบข้อสอบ',
        type: {
          vocab: 'เลือกคำศัพท์หรือไวยากรณ์ที่ถูกต้อง',
          blank: 'เติมคำให้เข้ากับบริบท',
          order: 'เรียงคำให้เป็นประโยค',
          main: 'หาแนวคิดหลักของผู้เขียน',
          match: 'เลือกข้อความที่ตรงกับเนื้อเรื่อง',
        },
        howTitle: 'วิธีเล่น',
        step1: 'เลือกระดับแล้วเริ่มได้เลย',
        step2: 'แต่ละข้อมีเวลาจำกัด หมดเวลาจะถือว่าตอบผิดอัตโนมัติ',
        step3: 'เมื่อเลือกคำตอบ จะเห็นเฉลยและคำอธิบายทันที',
        step4: 'ที่หน้าผลลัพธ์ ดูความแม่นยำแยกตามรูปแบบ และทำเฉพาะข้อที่ผิดซ้ำได้',
        startLevel2: 'เริ่ม TOPIK II',
        startLevel1: 'เริ่ม TOPIK I',
      },
    },
    p5: { navGroups: { topikGame: 'ฝึก TOPIK' } },
    game: {
      catalog: {
        topik_exam: {
          name: 'เกมฝึกข้อสอบ TOPIK',
          desc: 'ฝึกข้อสอบการอ่าน TOPIK รูปแบบจริง — คำศัพท์และไวยากรณ์ เติมช่องว่าง เรียงประโยค แนวคิดหลัก และความสอดคล้องของเนื้อหา — ครั้งละ 10 ข้อ พร้อมคำอธิบายและทบทวนข้อที่ผิด',
        },
      },
    },
  },
  hi: {
    topik: {
      entry: {
        title: '📝 TOPIK अभ्यास गेम',
        desc: 'TOPIK I (प्रारंभिक) या TOPIK II (मध्यम–उच्च) चुनें और असली परीक्षा शैली के 10 प्रश्न हल करें — टाइमर, व्याख्या और गलत उत्तर दोहराव के साथ।',
        cta: 'अभी शुरू करें',
        aria: 'TOPIK अभ्यास गेम शुरू करें',
      },
      intro: {
        badge: 'TOPIK I · II अभ्यास',
        heroTitle: 'TOPIK अभ्यास गेम',
        heroDesc:
          'TOPIK पढ़ने के असली प्रश्न प्रकार — शब्दावली और व्याकरण, रिक्त स्थान, वाक्य क्रम, मुख्य विचार और विषय-सामग्री मिलान — हर दौर में 10 प्रश्न।',
        heroInfo: 'हर दौर में {total} प्रश्न · 100 अंक · टाइमर · व्याख्या · गलत उत्तर दोहराव',
        selectLevelTitle: 'अपना स्तर चुनें',
        selectLevelDesc:
          'मध्यम और उच्च स्तर के विद्यार्थियों के लिए हम TOPIK II सुझाते हैं। पहली बार है तो TOPIK I से शुरू करें।',
        level1Desc: 'TOPIK I (स्तर 1~2) स्तर के छोटे अनुच्छेद और बुनियादी शब्दावली-व्याकरण प्रश्न।',
        level2Desc: 'TOPIK II (स्तर 3~6) स्तर के लंबे अनुच्छेद और अनुमान तथा विषय-सामग्री मिलान के प्रश्न।',
        secondsLine: 'प्रति प्रश्न {n} सेकंड',
        poolLine: '{n} प्रश्नों में से {total} प्रश्न यादृच्छिक',
        start: 'शुरू करें',
        backToLearning: 'गेम सीखने पर लौटें',
        typesTitle: 'प्रश्न के प्रकार',
        type: {
          vocab: 'सही शब्दावली या व्याकरण चुनें',
          blank: 'संदर्भ के अनुसार रिक्त स्थान भरें',
          order: 'शब्दों को क्रम में रखकर वाक्य बनाएँ',
          main: 'लेखक का मुख्य विचार खोजें',
          match: 'अनुच्छेद से मेल खाता कथन चुनें',
        },
        howTitle: 'कैसे खेलें',
        step1: 'स्तर चुनकर शुरू करें।',
        step2: 'हर प्रश्न की समय सीमा है। समय खत्म होने पर स्वतः गलत माना जाएगा।',
        step3: 'उत्तर चुनते ही सही उत्तर और व्याख्या दिखाई देती है।',
        step4: 'परिणाम स्क्रीन पर प्रकार के अनुसार सटीकता देखें और केवल गलत प्रश्न दोबारा हल करें।',
        startLevel2: 'TOPIK II शुरू करें',
        startLevel1: 'TOPIK I शुरू करें',
      },
    },
    p5: { navGroups: { topikGame: 'TOPIK अभ्यास' } },
    game: {
      catalog: {
        topik_exam: {
          name: 'TOPIK अभ्यास गेम',
          desc: 'TOPIK पढ़ने के असली प्रश्न प्रकार — शब्दावली और व्याकरण, रिक्त स्थान भरें, वाक्य क्रम, मुख्य विचार और विषय-सामग्री मिलान — 10 प्रश्नों में अभ्यास करें, व्याख्या और गलत उत्तर दोहराव के साथ।',
        },
      },
    },
  },
  my: {
    topik: {
      entry: {
        title: '📝 TOPIK လေ့ကျင့်ဂိမ်း',
        desc: 'TOPIK I (အခြေခံ) သို့မဟုတ် TOPIK II (အလယ်အလတ်–အဆင့်မြင့်) ကို ရွေးပြီး စာမေးပွဲပုံစံ မေးခွန်း ၁၀ ခုကို ဖြေပါ။ အချိန်တိုင်းတာ၊ ရှင်းလင်းချက်နှင့် မှားသည့်မေးခွန်း ပြန်လေ့ကျင့်မှု ပါဝင်သည်။',
        cta: 'ယခုစတင်ပါ',
        aria: 'TOPIK လေ့ကျင့်ဂိမ်း စတင်ရန်',
      },
      intro: {
        badge: 'TOPIK I · II လေ့ကျင့်',
        heroTitle: 'TOPIK လေ့ကျင့်ဂိမ်း',
        heroDesc:
          'TOPIK ဖတ်ရှုမေးခွန်း အမျိုးအစားအတိုင်း — ဝေါဟာရနှင့် သဒ္ဒါ၊ ကွက်လပ်ဖြည့်၊ စာကြောင်းအစီအစဉ်၊ အဓိကအယူအဆ၊ အကြောင်းအရာကိုက်ညီမှု — တစ်ကြိမ်လျှင် မေးခွန်း ၁၀ ခု။',
        heroInfo: 'တစ်ကြိမ် {total} ခု · ရမှတ် ၁၀၀ · အချိန်တိုင်းတာ · ရှင်းလင်းချက် · မှားသည့်မေးခွန်း ပြန်လေ့ကျင့်',
        selectLevelTitle: 'အဆင့်ကို ရွေးပါ',
        selectLevelDesc:
          'အလယ်အလတ်နှင့် အဆင့်မြင့် သင်ယူသူများအတွက် TOPIK II ကို အကြံပြုသည်။ ပထမဆုံးဖြစ်လျှင် TOPIK I မှ စတင်ပါ။',
        level1Desc: 'TOPIK I (အဆင့် ၁~၂) အဆင့်၏ စာပိုဒ်တိုများနှင့် အခြေခံ ဝေါဟာရ၊ သဒ္ဒါ မေးခွန်းများ။',
        level2Desc: 'TOPIK II (အဆင့် ၃~၆) အဆင့်၏ စာပိုဒ်ရှည်များနှင့် ခန့်မှန်းချက်၊ အကြောင်းအရာကိုက်ညီမှု မေးခွန်းများ။',
        secondsLine: 'မေးခွန်းတစ်ခုလျှင် {n} စက္ကန့်',
        poolLine: 'မေးခွန်း {n} ခုထဲမှ {total} ခုကို ကျပန်းထုတ်သည်',
        start: 'စတင်ပါ',
        backToLearning: 'ဂိမ်းသင်ယူမှုသို့',
        typesTitle: 'မေးခွန်း အမျိုးအစားများ',
        type: {
          vocab: 'မှန်ကန်သော ဝေါဟာရ သို့မဟုတ် သဒ္ဒါကို ရွေးပါ',
          blank: 'အကြောင်းအရာအတွက် ကွက်လပ်ဖြည့်ပါ',
          order: 'စကားလုံးများကို အစီအစဉ်ချ၍ စာကြောင်းဖွဲ့ပါ',
          main: 'စာရေးသူ၏ အဓိကအယူအဆကို ရှာပါ',
          match: 'စာပိုဒ်နှင့် ကိုက်ညီသော အချက်ကို ရွေးပါ',
        },
        howTitle: 'ကစားပုံ',
        step1: 'အဆင့်ရွေးပြီး စတင်ပါ။',
        step2: 'မေးခွန်းတစ်ခုစီတွင် အချိန်ကန့်သတ်ချက် ရှိသည်။ အချိန်ကုန်လျှင် အလိုအလျောက် မှားသည်ဟု သတ်မှတ်သည်။',
        step3: 'အဖြေရွေးသည်နှင့် အဖြေမှန်နှင့် ရှင်းလင်းချက် ချက်ချင်းပေါ်လာသည်။',
        step4: 'ရလဒ်စာမျက်နှာတွင် အမျိုးအစားအလိုက် တိကျမှုကို ကြည့်ပြီး မှားသည့်မေးခွန်းများကိုသာ ပြန်ဖြေနိုင်သည်။',
        startLevel2: 'TOPIK II စတင်ပါ',
        startLevel1: 'TOPIK I စတင်ပါ',
      },
    },
    p5: { navGroups: { topikGame: 'TOPIK လေ့ကျင့်' } },
    game: {
      catalog: {
        topik_exam: {
          name: 'TOPIK လေ့ကျင့်ဂိမ်း',
          desc: 'TOPIK ဖတ်ရှုမေးခွန်း အမျိုးအစားများ — ဝေါဟာရနှင့် သဒ္ဒါ၊ ကွက်လပ်ဖြည့်၊ စာကြောင်းအစီအစဉ်၊ အဓိကအယူအဆ၊ အကြောင်းအရာကိုက်ညီမှု — ကို မေးခွန်း ၁၀ ခုဖြင့် လေ့ကျင့်ပါ။ ရှင်းလင်းချက်နှင့် မှားသည့်မေးခွန်း ပြန်လေ့ကျင့်မှုပါဝင်သည်။',
        },
      },
    },
  },
  ar: {
    topik: {
      entry: {
        title: '📝 لعبة تدريب TOPIK',
        desc: 'اختر TOPIK I (مبتدئ) أو TOPIK II (متوسط–متقدم) وأجب عن 10 أسئلة بأسلوب الاختبار الحقيقي، مع مؤقت وشرح ومراجعة للأخطاء.',
        cta: 'ابدأ الآن',
        aria: 'ابدأ لعبة تدريب TOPIK',
      },
      intro: {
        badge: 'TOPIK I · II تدريب',
        heroTitle: 'لعبة تدريب TOPIK',
        heroDesc:
          'أنواع أسئلة القراءة الحقيقية في TOPIK — المفردات والقواعد، إكمال الفراغ، ترتيب الجملة، الفكرة الرئيسية، مطابقة المحتوى — 10 أسئلة في كل جولة.',
        heroInfo: '{total} أسئلة في الجولة · 100 درجة · مؤقت · شرح · مراجعة الأخطاء',
        selectLevelTitle: 'اختر المستوى',
        selectLevelDesc:
          'ننصح المتعلمين في المستوى المتوسط والمتقدم بـ TOPIK II. وإذا كانت هذه أول مرة فابدأ بـ TOPIK I.',
        level1Desc: 'نصوص قصيرة ومفردات وقواعد أساسية بمستوى TOPIK I (المستويان 1 و2).',
        level2Desc: 'نصوص أطول مع أسئلة استنتاج ومطابقة المحتوى بمستوى TOPIK II (المستويات 3 إلى 6).',
        secondsLine: '{n} ثانية لكل سؤال',
        poolLine: 'يُختار {total} سؤالًا عشوائيًا من {n}',
        start: 'ابدأ',
        backToLearning: 'العودة إلى تعلّم الألعاب',
        typesTitle: 'أنواع الأسئلة',
        type: {
          vocab: 'اختيار المفردات أو القواعد الصحيحة',
          blank: 'إكمال الفراغ بما يناسب السياق',
          order: 'ترتيب الكلمات لتكوين جملة',
          main: 'إيجاد الفكرة الرئيسية للكاتب',
          match: 'اختيار العبارة المطابقة للنص',
        },
        howTitle: 'طريقة اللعب',
        step1: 'اختر المستوى وابدأ.',
        step2: 'لكل سؤال وقت محدد. وإذا انتهى الوقت يُحسب خطأً تلقائيًا.',
        step3: 'بمجرد اختيار الإجابة يظهر الجواب الصحيح والشرح.',
        step4: 'في شاشة النتيجة ترى الدقة حسب النوع ويمكنك إعادة الأسئلة الخاطئة فقط.',
        startLevel2: 'ابدأ TOPIK II',
        startLevel1: 'ابدأ TOPIK I',
      },
    },
    p5: { navGroups: { topikGame: 'تدريب TOPIK' } },
    game: {
      catalog: {
        topik_exam: {
          name: 'لعبة تدريب TOPIK',
          desc: 'تدرّب على أنواع أسئلة القراءة الحقيقية في TOPIK — المفردات والقواعد، إكمال الفراغ، ترتيب الجملة، الفكرة الرئيسية، مطابقة المحتوى — في 10 أسئلة مع الشرح ومراجعة الأخطاء.',
        },
      },
    },
  },
};
