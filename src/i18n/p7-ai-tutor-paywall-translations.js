// 말문클릭 — AI 아바타 대화 무료 체험(5회) 종료 후 유료 전환 안내 문구 (p7 네임스페이스).
// 기존 locale JSON 은 건드리지 않고 locales/index.js 에서 deep-merge 한다.
// 사용: t('p7.aiTutor.trial.limitTitle', { limit: 5 })

export const P7_TRANSLATIONS = {
  ko: {
    aiTutor: {
      trial: {
        badgeLeft: '남은 무료 AI 체험 {remaining}/{limit}',
        badgeDone: '무료 AI 체험 완료 · 유료 플랜 필요',
        limitTitle: '무료 AI 테스트 {limit}회를 모두 사용했습니다',
        limitBody: '계속 실시간 AI 아바타와 대화하시려면 유료 플랜 이용이 필요합니다.',
        limitHint: '유료 플랜을 이용하시면 실시간 AI 대화를 횟수 제한 없이 계속할 수 있어요.',
        planCta: '유료 플랜 안내',
        contactCta: '문의하기',
        lockedPlaceholder: '무료 AI 테스트를 모두 사용해 입력이 잠겼어요',
        lockedCall: '통화 잠김 · 유료 플랜 필요',
        notNow: '닫기',
      },
    },
  },
  en: {
    aiTutor: {
      trial: {
        badgeLeft: '{remaining}/{limit} free AI talks left',
        badgeDone: 'Free AI trial used up · Paid plan needed',
        limitTitle: 'You have used all {limit} free AI test turns',
        limitBody: 'To keep talking with the real-time AI avatar teacher, a paid plan is required.',
        limitHint: 'With a paid plan you can keep talking to the real-time AI without a limit.',
        planCta: 'See paid plans',
        contactCta: 'Contact us',
        lockedPlaceholder: 'Chat is locked — the free AI trial is used up',
        lockedCall: 'Call locked · Paid plan needed',
        notNow: 'Close',
      },
    },
  },
  my: {
    aiTutor: {
      trial: {
        badgeLeft: 'အခမဲ့ AI စမ်းသပ်ခွင့် {remaining}/{limit} ကျန်သည်',
        badgeDone: 'အခမဲ့ AI စမ်းသပ်ခွင့် ကုန်ဆုံး · အခပေးအစီအစဉ် လိုအပ်သည်',
        limitTitle: 'အခမဲ့ AI စမ်းသပ်ခွင့် {limit} ကြိမ် အားလုံး အသုံးပြုပြီးပါပြီ',
        limitBody: 'အချိန်နှင့်တပြေးညီ AI ဆရာနှင့် ဆက်လက်စကားပြောရန် အခပေးအစီအစဉ် လိုအပ်ပါသည်။',
        limitHint: 'အခပေးအစီအစဉ် သုံးပါက အကန့်အသတ်မရှိ ဆက်လက်စကားပြောနိုင်ပါသည်။',
        planCta: 'အခပေးအစီအစဉ် ကြည့်ရန်',
        contactCta: 'ဆက်သွယ်ရန်',
        lockedPlaceholder: 'အခမဲ့ AI စမ်းသပ်ခွင့် ကုန်သွားသဖြင့် စာရိုက်ခွင့် ပိတ်ထားသည်',
        lockedCall: 'ခေါ်ဆိုခွင့် ပိတ်ထားသည် · အခပေးအစီအစဉ် လိုအပ်သည်',
        notNow: 'ပိတ်',
      },
    },
  },
  hi: {
    aiTutor: {
      trial: {
        badgeLeft: 'मुफ़्त AI ट्रायल में {remaining}/{limit} बचे',
        badgeDone: 'मुफ़्त AI ट्रायल खत्म · पेड प्लान चाहिए',
        limitTitle: 'आपने मुफ़्त AI टेस्ट के {limit} मौके पूरे कर लिए हैं',
        limitBody: 'रीयल-टाइम AI अवतार शिक्षक से आगे बात करने के लिए पेड प्लान लेना होगा।',
        limitHint: 'पेड प्लान के साथ आप बिना सीमा के रीयल-टाइम AI से बात कर सकते हैं।',
        planCta: 'पेड प्लान देखें',
        contactCta: 'संपर्क करें',
        lockedPlaceholder: 'मुफ़्त AI ट्रायल खत्म — टाइपिंग लॉक है',
        lockedCall: 'कॉल लॉक · पेड प्लान चाहिए',
        notNow: 'बंद करें',
      },
    },
  },
  vi: {
    aiTutor: {
      trial: {
        badgeLeft: 'Còn {remaining}/{limit} lượt AI miễn phí',
        badgeDone: 'Đã hết lượt AI miễn phí · Cần gói trả phí',
        limitTitle: 'Bạn đã dùng hết {limit} lượt thử AI miễn phí',
        limitBody: 'Để tiếp tục trò chuyện với giáo viên AI thời gian thực, bạn cần gói trả phí.',
        limitHint: 'Với gói trả phí, bạn có thể trò chuyện với AI thời gian thực không giới hạn.',
        planCta: 'Xem gói trả phí',
        contactCta: 'Liên hệ',
        lockedPlaceholder: 'Đã hết lượt AI miễn phí nên không thể nhập',
        lockedCall: 'Cuộc gọi bị khóa · Cần gói trả phí',
        notNow: 'Đóng',
      },
    },
  },
  id: {
    aiTutor: {
      trial: {
        badgeLeft: 'Sisa {remaining}/{limit} percobaan AI gratis',
        badgeDone: 'Percobaan AI gratis habis · Perlu paket berbayar',
        limitTitle: 'Anda sudah memakai semua {limit} percobaan AI gratis',
        limitBody: 'Untuk terus berbicara dengan guru AI avatar real-time, diperlukan paket berbayar.',
        limitHint: 'Dengan paket berbayar Anda bisa berbicara dengan AI real-time tanpa batas.',
        planCta: 'Lihat paket berbayar',
        contactCta: 'Hubungi kami',
        lockedPlaceholder: 'Percobaan AI gratis habis — kolom input terkunci',
        lockedCall: 'Panggilan terkunci · Perlu paket berbayar',
        notNow: 'Tutup',
      },
    },
  },
  th: {
    aiTutor: {
      trial: {
        badgeLeft: 'เหลือทดลอง AI ฟรี {remaining}/{limit} ครั้ง',
        badgeDone: 'ทดลอง AI ฟรีหมดแล้ว · ต้องใช้แพ็กเกจเสียเงิน',
        limitTitle: 'คุณใช้การทดลอง AI ฟรีครบ {limit} ครั้งแล้ว',
        limitBody: 'หากต้องการคุยกับครู AI อวตารแบบเรียลไทม์ต่อ ต้องใช้แพ็กเกจแบบเสียเงิน',
        limitHint: 'แพ็กเกจแบบเสียเงินทำให้คุยกับ AI แบบเรียลไทม์ได้ไม่จำกัด',
        planCta: 'ดูแพ็กเกจเสียเงิน',
        contactCta: 'ติดต่อเรา',
        lockedPlaceholder: 'ทดลอง AI ฟรีหมดแล้ว จึงปิดช่องพิมพ์',
        lockedCall: 'ปิดการโทร · ต้องใช้แพ็กเกจเสียเงิน',
        notNow: 'ปิด',
      },
    },
  },
  es: {
    aiTutor: {
      trial: {
        badgeLeft: 'Te quedan {remaining}/{limit} pruebas de AI gratis',
        badgeDone: 'Prueba de AI gratis agotada · Se necesita plan de pago',
        limitTitle: 'Has usado las {limit} pruebas de AI gratis',
        limitBody: 'Para seguir hablando con el profesor AI en tiempo real, necesitas un plan de pago.',
        limitHint: 'Con un plan de pago puedes hablar con la AI en tiempo real sin límite.',
        planCta: 'Ver planes de pago',
        contactCta: 'Contactar',
        lockedPlaceholder: 'La prueba de AI gratis terminó: la entrada está bloqueada',
        lockedCall: 'Llamada bloqueada · Se necesita plan de pago',
        notNow: 'Cerrar',
      },
    },
  },
  ar: {
    aiTutor: {
      trial: {
        badgeLeft: 'بقي {remaining}/{limit} من تجارب الذكاء الاصطناعي المجانية',
        badgeDone: 'انتهت التجربة المجانية · يلزم خطة مدفوعة',
        limitTitle: 'لقد استخدمت جميع محاولات الذكاء الاصطناعي المجانية ({limit})',
        limitBody: 'لمتابعة المحادثة مع المعلم الافتراضي بالذكاء الاصطناعي في الوقت الحقيقي، يلزم الاشتراك في خطة مدفوعة.',
        limitHint: 'مع الخطة المدفوعة يمكنك مواصلة المحادثة مع الذكاء الاصطناعي دون حد.',
        planCta: 'عرض الخطط المدفوعة',
        contactCta: 'اتصل بنا',
        lockedPlaceholder: 'انتهت التجربة المجانية لذا تم إغلاق الإدخال',
        lockedCall: 'المكالمة مغلقة · يلزم خطة مدفوعة',
        notNow: 'إغلاق',
      },
    },
  },
  ja: {
    aiTutor: {
      trial: {
        badgeLeft: '無料AI体験 残り{remaining}/{limit}回',
        badgeDone: '無料AI体験 終了 · 有料プランが必要',
        limitTitle: '無料AIテスト{limit}回をすべて使い切りました',
        limitBody: 'リアルタイムAIアバターとの会話を続けるには、有料プランのご利用が必要です。',
        limitHint: '有料プランなら、リアルタイムAIとの会話を回数制限なく続けられます。',
        planCta: '有料プランを見る',
        contactCta: 'お問い合わせ',
        lockedPlaceholder: '無料AIテストを使い切ったため入力できません',
        lockedCall: '通話ロック · 有料プランが必要',
        notNow: '閉じる',
      },
    },
  },
};
