/**
 * 메인(랜딩) 후기 영역에서 사용하던 실제 설문 후기 데이터 — 공통화.
 *
 * 설문 홍보동의가 확인된 실제 학습자 리뷰 (내용이 충분한 리뷰만 선별).
 * 이름·개인식별정보는 표시하지 않고 국가 · 연령대 · 한국어 수준만 노출한다.
 *
 * ※ 이 파일은 "화면 표시용 공개 데이터"이며 DB 저장·migration 대상이 아니다.
 *   후기 문구·별점·국가·연령·레벨은 메인에서 사용하던 원본 그대로 유지한다.
 *   id는 렌더링 안정성을 위한 고정 값이며, 내용과는 무관하다.
 *
 * 다국어 표시 정책:
 * - text: 원문(한국어). 절대 변경·삭제하지 않는다.
 * - translations: UI 언어별 표시문(의미만 동일, 과장·추가 없음). ko는 원문 text를 사용한다.
 * - 후기 수(12개)·별점·국가·연령·레벨 원본 값은 그대로 유지하며, 표시 시에만
 *   언어별 label로 변환한다(랜딩 컴포넌트에서 처리).
 */

export const PUBLIC_SURVEY_REVIEWS = [
  {
    id: "survey-review-01",
    flag: "🇱🇾",
    country: "리비아",
    age: "35~44세",
    level: "중급",
    text: "게임들이 정말 재미있고 한국어 공부에도 많은 도움이 돼요.",
    translations: {
      en: "The games are really fun and they help a lot with studying Korean.",
      my: "ဂိမ်းများ တကယ် စိတ်ဝင်စားဖွယ်ကောင်းပြီး ကိုရီးယားစာ လေ့လာရာတွင် အထောက်အကူ များစွာ ဖြစ်စေသည်။",
      hi: "गेम बहुत मज़ेदार हैं और कोरियाई सीखने में बहुत मदद करते हैं।",
      vi: "Các trò chơi rất thú vị và giúp tôi học tiếng Hàn rất nhiều.",
      id: "Game-game ini sangat menyenangkan dan sangat membantu belajar bahasa Korea.",
      th: "เกมสนุกมาก และช่วยในการเรียนภาษาเกาหลีได้มาก",
      es: "Los juegos son muy divertidos y ayudan mucho a estudiar coreano.",
      ar: "الألعاب ممتعة حقًا وتساعد كثيرًا في تعلم الكورية.",
      ja: "ゲームが本当に楽しく、韓国語の勉強にもとても役立ちます。",
    },
  },
  {
    id: "survey-review-02",
    flag: "🇳🇬",
    country: "나이지리아",
    age: "18~24세",
    level: "초급",
    text: "게임이 재미있고 효과적이에요. 한국어 실력뿐 아니라 빠르게 생각하고 답하는 능력도 좋아지는 것 같아요.",
    translations: {
      en: "The games are fun and effective. It feels like not only my Korean but also my ability to think and answer quickly is improving.",
      my: "ဂိမ်းသည် စိတ်ဝင်စားဖွယ်ကောင်းပြီး ထိရောက်သည်။ ကိုရီးယားစာ ကျွမ်းကျင်မှုသာမက လျင်မြန်စွာ တွေးတောပြီး အဖြေပေးနိုင်စွမ်းလည်း တိုးတက်လာသည်။",
      hi: "गेम मज़ेदार और प्रभावी हैं। लगता है कोरियाई के साथ-साथ जल्दी सोचने और जवाब देने की क्षमता भी सुधर रही है।",
      vi: "Trò chơi vui và hiệu quả. Tôi thấy không chỉ tiếng Hàn mà cả khả năng nghĩ và trả lời nhanh cũng tiến bộ.",
      id: "Gamenya menyenangkan dan efektif. Tidak hanya kemampuan bahasa Korea, kemampuan berpikir dan menjawab dengan cepat juga terasa membaik.",
      th: "เกมสนุกและได้ผลจริง รู้สึกว่าไม่ใช่แค่ภาษาเกาหลี แต่ความสามารถในการคิดและตอบอย่างรวดเร็วก็ดีขึ้นด้วย",
      es: "Los juegos son divertidos y efectivos. Siento que no solo mejora mi coreano, sino también mi capacidad de pensar y responder rápido.",
      ar: "الألعاب ممتعة وفعّالة. يبدو أن مستواي في الكورية وكذلك قدرتي على التفكير والإجابة بسرعة يتحسنان.",
      ja: "ゲームが楽しくて効果的です。韓国語の実力だけでなく、すばやく考えて答える力も良くなっている気がします。",
    },
  },
  {
    id: "survey-review-03",
    flag: "🇬🇭",
    country: "가나",
    age: "25~34세",
    level: "초급",
    text: "한국어에 자연스럽게 몰입하면서 공부할 수 있어서 정말 좋아요.",
    translations: {
      en: "I love that I can study while naturally immersing myself in Korean.",
      my: "ကိုရီးယားစာတွင် သဘာဝကျစွာ နစ်မြုပ်လျက် လေ့လာနိုင်သည်မှာ တကယ် ကောင်းမွန်သည်။",
      hi: "मैं कोरियाई में स्वाभाविक रूप से डूबकर पढ़ाई कर सकता हूँ, यह बहुत अच्छा लगता है।",
      vi: "Tôi rất thích vì có thể học tiếng Hàn một cách tự nhiên và đắm chìm.",
      id: "Saya suka karena bisa belajar sambil terjun langsung ke bahasa Korea secara alami.",
      th: "ดีมากที่สามารถเรียนไปพร้อมกับการดำดิ่งสู่ภาษาเกาหลีอย่างเป็นธรรมชาติ",
      es: "Me encanta que puedo estudiar sumergiéndome de forma natural en el coreano.",
      ar: "يعجبني جدًا أن أستطيع الدراسة بينما أنغمس في الكورية بشكل طبيعي.",
      ja: "韓国語に自然に没入しながら勉強できるのが本当に好きです。",
    },
  },
  {
    id: "survey-review-04",
    flag: "🇲🇲",
    country: "미얀마",
    age: "18~24세",
    level: "초급",
    text: "그냥 공부하는 것보다 게임을 하면서 공부하니까 훨씬 재미있고 흥미로워요.",
    translations: {
      en: "Studying through games is much more fun and interesting than just studying.",
      my: "ပုံမှန်လေ့လာခြင်းထက် ဂိမ်းကစားရင်း လေ့လာရတာ ပိုစိတ်ဝင်စားဖွယ်ကောင်းပါတယ်။",
      hi: "सिर्फ़ पढ़ाई करने से गेम खेलते हुए पढ़ाई करना कहीं ज़्यादा मज़ेदार और दिलचस्प है।",
      vi: "Học bằng trò chơi vui và thú vị hơn nhiều so với chỉ học thông thường.",
      id: "Belajar sambil bermain game jauh lebih menyenangkan dan menarik daripada belajar biasa.",
      th: "การเรียนผ่านเกมสนุกและน่าสนใจกว่าการเรียนแบบปกติมาก",
      es: "Estudiar jugando es mucho más divertido e interesante que estudiar de la forma tradicional.",
      ar: "الدراسة عبر الألعاب أكثر متعة وإثارة بكثير من الدراسة العادية.",
      ja: "普通に勉強するより、ゲームをしながら勉強するほうがずっと楽しくて面白いです。",
    },
  },
  {
    id: "survey-review-05",
    flag: "🇲🇲",
    country: "미얀마",
    age: "18~24세",
    level: "초급",
    text: "한국어를 재미있게 공부할 수 있고, 문장과 단어가 머리에 더 잘 남아서 좋아요.",
    translations: {
      en: "I can study Korean in a fun way, and the sentences and words stick in my head better.",
      my: "ကိုရီးယားစာကို စိတ်ဝင်စားစွာ လေ့လာနိုင်ပြီး ဝါကျနှင့် စကားလုံးများ မှတ်မိလွယ်လာသည်။",
      hi: "कोरियाई मज़ेदार तरीके से सीख सकता हूँ और वाक्य व शब्द दिमाग में बेहतर याद रहते हैं।",
      vi: "Tôi có thể học tiếng Hàn vui vẻ, và các câu cùng từ vựng nhớ lâu hơn.",
      id: "Saya bisa belajar bahasa Korea dengan cara yang menyenangkan, dan kalimat serta kosakata lebih mudah melekat di ingatan.",
      th: "เรียนภาษาเกาหลีได้อย่างสนุกสนาน และประโยคกับคำศัพท์จำได้ดีขึ้น",
      es: "Puedo estudiar coreano de forma divertida y las frases y palabras se me quedan mejor en la cabeza.",
      ar: "أستطيع دراسة الكورية بطريقة ممتعة، والجمل والكلمات ترسخ في ذهني بشكل أفضل.",
      ja: "韓国語を楽しく勉強できて、文や単語が頭に残りやすいので良いです。",
    },
  },
  {
    id: "survey-review-06",
    flag: "🇳🇬",
    country: "나이지리아",
    age: "25~34세",
    level: "초급",
    text: "말문클릭 덕분에 어휘력이 좋아졌고 새로운 단어를 배우고 기억하는 데도 도움이 됐어요.",
    translations: {
      en: "Thanks to MalmoonClick, my vocabulary has improved, and it has also helped me learn and remember new words.",
      my: "MalmoonClick ကြောင့် စကားလုံးအသုံးပြုမှု တိုးတက်ပြီး စကားလုံးအသစ်များကို သင်ယူမှတ်သားရာတွင်လည်း အထောက်အကူ ဖြစ်ခဲ့သည်။",
      hi: "MalmoonClick की वजह से मेरी शब्दावली सुधरी है और नए शब्द सीखने और याद रखने में भी मदद मिली है।",
      vi: "Nhờ MalmoonClick, vốn từ vựng của tôi tiến bộ và việc học cùng ghi nhớ từ mới cũng dễ hơn.",
      id: "Berkat MalmoonClick, kosakata saya membaik, dan ini juga membantu saya mempelajari serta mengingat kata-kata baru.",
      th: "MalmoonClick ทำให้คลังคำศัพท์ของฉันดีขึ้น และช่วยให้เรียนรู้และจำคำศัพท์ใหม่ๆ ได้ด้วย",
      es: "Gracias a MalmoonClick mi vocabulario ha mejorado y también me ayuda a aprender y recordar palabras nuevas.",
      ar: "بفضل MalmoonClick تحسّن مفرداتي، وساعدني أيضًا في تعلم الكلمات الجديدة وتذكرها.",
      ja: "MalmoonClickのおかげで語彙力が上がり、新しい単語を学んで覚えるのにも役立ちました。",
    },
  },
  {
    id: "survey-review-07",
    flag: "🇳🇬",
    country: "나이지리아",
    age: "18~24세",
    level: "초급",
    text: "게임이 재미있고 이해하기 쉬워서 짧은 시간에도 실력이 좋아졌어요. 하루에 2~3게임씩 하려고 해요. ❤️",
    translations: {
      en: "The games are fun and easy to understand, so my skills improved in a short time. I try to play 2–3 games a day. ❤️",
      my: "ဂိမ်းသည် စိတ်ဝင်စားဖွယ်ကောင်းပြီး နားလည်ရလွယ်ကူသောကြောင့် အချိန်တိုအတွင်း ကျွမ်းကျင်မှု တိုးတက်လာသည်။ တစ်ရက်လျှင် ၂−၃ ကြိမ် ကစားရန် ကြိုးစားသည်။ ❤️",
      hi: "गेम मज़ेदार और समझने में आसान हैं, इसलिए कम समय में भी मेरी क्षमता सुधरी। मैं रोज़ 2–3 गेम खेलने की कोशिश करता हूँ। ❤️",
      vi: "Trò chơi vui và dễ hiểu nên tôi tiến bộ chỉ trong thời gian ngắn. Tôi cố gắng chơi 2–3 trò mỗi ngày. ❤️",
      id: "Gamenya menyenangkan dan mudah dipahami, jadi kemampuan saya membaik dalam waktu singkat. Saya berusaha main 2–3 game sehari. ❤️",
      th: "เกมสนุกและเข้าใจง่าย ทำให้ทักษะดีขึ้นในเวลาไม่นาน พยายามเล่นวันละ 2–3 เกม ❤️",
      es: "Los juegos son divertidos y fáciles de entender, así que mejoré en poco tiempo. Intento jugar de 2 a 3 juegos al día. ❤️",
      ar: "الألعاب ممتعة وسهلة الفهم، لذا تحسّن مستواي في وقت قصير. أحاول اللعب من 2 إلى 3 ألعاب يوميًا. ❤️",
      ja: "ゲームが楽しくてわかりやすいので、短い時間でも実力が上がりました。1日に2〜3ゲームずつやろうと思っています。❤️",
    },
  },
  {
    id: "survey-review-08",
    flag: "🇵🇪",
    country: "페루",
    age: "25~34세",
    level: "중급",
    text: "게임을 하면서 새로운 단어를 배우는 데 정말 많은 도움이 됐어요.",
    translations: {
      en: "It has really helped me learn new words while playing games.",
      my: "ဂိမ်းကစားရင်း စကားလုံးအသစ်များကို သင်ယူရာတွင် အထောက်အကူ များစွာ ဖြစ်ခဲ့သည်။",
      hi: "गेम खेलते हुए नए शब्द सीखने में यह वाकई बहुत मददगार रहा है।",
      vi: "Việc học từ mới khi chơi trò chơi đã thực sự giúp tôi rất nhiều.",
      id: "Sangat membantu saya mempelajari kata-kata baru sambil bermain game.",
      th: "ช่วยในการเรียนรู้คำศัพท์ใหม่ๆ ขณะเล่นเกมได้จริงมาก",
      es: "Me ha ayudado muchísimo a aprender palabras nuevas mientras juego.",
      ar: "ساعدني كثيرًا في تعلم كلمات جديدة أثناء اللعب.",
      ja: "ゲームをしながら新しい単語を学ぶのに本当にたくさんの助けになりました。",
    },
  },
  {
    id: "survey-review-09",
    flag: "🇳🇬",
    country: "나이지리아",
    age: "18~24세",
    level: "중급",
    text: "게임을 재미있게 즐기면서 한국어를 암기하고 새로운 표현을 배우는 데 도움이 됩니다.",
    translations: {
      en: "It helps me memorize Korean and learn new expressions while enjoying the games.",
      my: "ဂိမ်းကို ပျော်ရွှင်စွာ ကစားရင်း ကိုရီးယားစာကို မှတ်မိပြီး အသုံးအနှုန်းအသစ်များ သင်ယူရာတွင် အထောက်အကူ ဖြစ်သည်။",
      hi: "गेम का मज़ा लेते हुए कोरियाई याद करने और नई अभिव्यक्तियाँ सीखने में मदद करता है।",
      vi: "Nó giúp tôi ghi nhớ tiếng Hàn và học cách diễn đạt mới trong khi chơi trò chơi vui vẻ.",
      id: "Ini membantu saya menghafal bahasa Korea dan mempelajari ekspresi baru sambil menikmati gamenya.",
      th: "ช่วยในการจำภาษาเกาหลีและเรียนรู้วลีใหม่ๆ ไปพร้อมกับความสนุกจากเกม",
      es: "Me ayuda a memorizar coreano y aprender nuevas expresiones mientras disfruto de los juegos.",
      ar: "يساعدني على حفظ الكورية وتعلم تعبيرات جديدة بينما أستمتع بالألعاب.",
      ja: "ゲームを楽しみながら韓国語を暗記し、新しい表現を学ぶのに役立ちます。",
    },
  },
  {
    id: "survey-review-10",
    flag: "🇲🇲",
    country: "미얀마",
    age: "25~34세",
    level: "고급",
    text: "게임으로 재미있게 배우고 랭킹도 확인할 수 있어서 한국어를 공부하는 외국인들에게 정말 도움이 된다고 생각해요.",
    translations: {
      en: "You can learn in a fun way through games and also check your ranking, so I think it is really helpful for foreigners studying Korean.",
      my: "ဂိမ်းဖြင့် ပျော်ရွှင်စွာ သင်ယူနိုင်ပြီး အဆင့်သတ်မှတ်ချက်ကိုပါ စစ်ဆေးနိုင်သောကြောင့် ကိုရီးယားစာ လေ့လာနေသော နိုင်ငံခြားသားများအတွက် အထောက်အကူ များစွာ ဖြစ်စေမည်ဟု ထင်မြင်သည်။",
      hi: "गेम के ज़रिए मज़ेदार तरीके से सीख भी सकते हैं और रैंकिंग भी देख सकते हैं, इसलिए मुझे लगता है कि यह कोरियाई पढ़ने वाले विदेशियों के लिए वाकई मददगार है।",
      vi: "Có thể học vui vẻ qua trò chơi và còn xem được bảng xếp hạng, nên tôi nghĩ nó thực sự hữu ích cho người nước ngoài đang học tiếng Hàn.",
      id: "Bisa belajar dengan cara yang menyenangkan lewat game dan juga melihat peringkat, jadi menurut saya sangat membantu bagi orang asing yang belajar bahasa Korea.",
      th: "เรียนรู้ได้อย่างสนุกสนานผ่านเกมและยังดูอันดับได้ จึงคิดว่าช่วยผู้เรียนต่างชาติที่เรียนภาษาเกาหลีได้จริง",
      es: "Se aprende de forma divertida con los juegos y también puedes ver tu ranking, así que creo que es muy útil para los extranjeros que estudian coreano.",
      ar: "يمكنك التعلم بطريقة ممتعة عبر الألعاب ومشاهدة ترتيبك أيضًا، لذا أعتقد أنه مفيد حقًا للأجانب الذين يدرسون الكورية.",
      ja: "ゲームで楽しく学べてランキングも確認できるので、韓国語を勉強している外国人にとって本当に役立つと思います。",
    },
  },
  {
    id: "survey-review-11",
    flag: "🇲🇲",
    country: "미얀마",
    age: "25~34세",
    level: "고급",
    text: "게임이 정말 재미있어요. 앞으로 고급 학습자를 위한 게임도 더 많아졌으면 좋겠습니다.",
    translations: {
      en: "The games are really fun. I hope there will be more games for advanced learners in the future.",
      my: "ဂိမ်းသည် တကယ် စိတ်ဝင်စားဖွယ်ကောင်းသည်။ အနာဂတ်တွင် အဆင့်မြင့် သင်ယူသူများအတွက် ဂိမ်းများ ပိုမိုများပြားလာပါစေ။",
      hi: "गेम वाकई मज़ेदार हैं। आशा है कि आगे उन्नत सीखने वालों के लिए और गेम आएंगे।",
      vi: "Trò chơi rất vui. Tôi mong sau này sẽ có thêm nhiều trò chơi cho người học nâng cao.",
      id: "Gamenya benar-benar menyenangkan. Semoga ke depannya ada lebih banyak game untuk pelajar tingkat lanjut.",
      th: "เกมสนุกมาก หวังว่าจะมีเกมสำหรับผู้เรียนระดับสูงเพิ่มขึ้นในอนาคต",
      es: "Los juegos son muy divertidos. Espero que en el futuro haya más juegos para estudiantes avanzados.",
      ar: "الألعاب ممتعة حقًا. آمل أن تتوفر ألعاب أكثر للمتعلمين المتقدمين مستقبلًا.",
      ja: "ゲームが本当に楽しいです。今後、上級学習者向けのゲームももっと増えてほしいです。",
    },
  },
  {
    id: "survey-review-12",
    flag: "🇳🇬",
    country: "나이지리아",
    age: "25~34세",
    level: "중급",
    text: "혼자서도 연습할 수 있고 다른 사람들과 함께 공부할 수도 있어서 정말 도움이 되는 서비스예요.",
    translations: {
      en: "You can practice on your own and also study with others, so it is a really helpful service.",
      my: "တစ်ကိုယ်တော် လေ့ကျင့်နိုင်ပြီး အခြားသူများနှင့်အတူလည်း လေ့လာနိုင်သောကြောင့် အထောက်အကူ များစွာ ဖြစ်စေသော ဝန်ဆောင်မှု ဖြစ်သည်။",
      hi: "आप अकेले भी अभ्यास कर सकते हैं और दूसरों के साथ भी पढ़ सकते हैं, इसलिए यह वाकई मददगार सेवा है।",
      vi: "Có thể tự luyện tập một mình và cũng học cùng người khác, nên đây là dịch vụ thực sự hữu ích.",
      id: "Bisa berlatih sendiri dan juga belajar bersama orang lain, jadi ini layanan yang sangat membantu.",
      th: "ฝึกฝนด้วยตัวเองได้และเรียนรู้ไปพร้อมกับคนอื่นได้ด้วย จึงเป็นบริการที่ช่วยได้จริง",
      es: "Puedes practicar solo y también estudiar con otras personas, así que es un servicio realmente útil.",
      ar: "يمكنك التدرب بمفردك والدراسة مع الآخرين أيضًا، لذا فهي خدمة مفيدة حقًا.",
      ja: "一人でも練習でき、他の人と一緒に勉強もできるので、本当に役立つサービスです。",
    },
  },
];

/**
 * 설문 후기 → 게임 후기 카드(ReviewCard) 표시용 형태 매핑.
 *
 * - rating: 랜딩 후기 영역이 항상 5점 별점으로 표시하므로 동일하게 5로 매핑한다.
 * - country_code 슬롯에 랜딩과 동일한 한 줄 라벨(국기 국가 · 연령대 · 수준)을 넣어
 *   메인 후기 문구와 표기를 완전히 동일하게 유지한다.
 * - nickname은 지정하지 않는다(이름·개인식별정보 없음 → ReviewCard 기본 "학습자" 표시).
 * - 날짜·스코프·게임타입 등 설문 후기에 없는 필드는 만들지 않는다.
 * - 후기 본문은 원문(text)을 그대로 사용한다. 언어별 표시는 랜딩 컴포넌트의
 *   translations 매핑에서만 처리한다.
 */
export function toDisplayReview(review) {
  if (!review) return null;
  return {
    id: review.id,
    rating: 5,
    content: review.text,
    country_code: `${review.flag} ${review.country} · ${review.age} · ${review.level}`,
    _isSurvey: true,
  };
}

/**
 * UI 언어별 후기 본문 표시문 — ko는 원문, 나머지는 translations(원문 fallback).
 */
export function getReviewDisplayText(review, lang) {
  if (!review) return "";
  if (!lang || lang === "ko") return review.text;
  return review.translations?.[lang] || review.text;
}