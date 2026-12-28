// 말문클릭 공용 UI 문구(헤더 '앱 다운로드' 버튼 등) — 지원 10개 언어.
// 기존 locale JSON 은 수정하지 않고 locales/index.js 에서 ui.* 네임스페이스로 deep-merge 한다.

const LANGS = ['ko', 'en', 'ja', 'es', 'vi', 'id', 'th', 'hi', 'my', 'ar'];

// 각 행: [한국어, English, 日本語, Español, Tiếng Việt, Bahasa Indonesia, ไทย, हिन्दी, မြန်မာ, العربية]
const TABLE = {
  // 헤더·인라인 앱 다운로드(PWA 설치) 버튼
  'ui.appInstall.label': ['앱 다운로드', 'Download app', 'アプリをダウンロード', 'Descargar app', 'Tải ứng dụng', 'Unduh aplikasi', 'ดาวน์โหลดแอป', 'ऐप डाउनलोड', 'အက်ပ်ဒေါင်းလုဒ်', 'تنزيل التطبيق'],
  'ui.appInstall.running': ['앱으로 실행 중', 'Running as app', 'アプリで実行中', 'Ejecutando como app', 'Đang chạy dạng ứng dụng', 'Berjalan sebagai aplikasi', 'กำลังรันเป็นแอป', 'ऐप के रूप में चल रहा है', 'အက်ပ်အနေဖြင့် လည်ပတ်နေသည်', 'يعمل كتطبيق'],
  'ui.appInstall.aria': ['앱 다운로드 (홈 화면에 추가)', 'Download app (add to home screen)', 'アプリをダウンロード（ホーム画面に追加）', 'Descargar app (añadir a la pantalla de inicio)', 'Tải ứng dụng (thêm vào màn hình chính)', 'Unduh aplikasi (tambahkan ke layar utama)', 'ดาวน์โหลดแอป (เพิ่มไปที่หน้าจอหลัก)', 'ऐप डाउनलोड करें (होम स्क्रीन में जोड़ें)', 'အက်ပ်ဒေါင်းလုဒ် (မူလစာမျက်နှာသို့ ထည့်ရန်)', 'تنزيل التطبيق (إضافة إلى الشاشة الرئيسية)'],
  // 상담 버튼 · AI 상담봇 · 배경음악 토글 (영어 모드에서 한국어 잔존하던 라벨)
  'ui.consult.short': ['상담 신청', 'Get a consult', '相談申込', 'Solicitar consulta', 'Đăng ký tư vấn', 'Konsultasi', 'ปรึกษา', 'परामर्श', 'အကြံဉာဏ်တောင်းခံရန်', 'استشارة'],
  'ui.consult.mobile': ['수업 상담 신청', 'Apply for a class consult', '授業相談を申し込む', 'Solicitar consulta de clase', 'Đăng ký tư vấn lớp học', 'Daftar konsultasi kelas', 'ขอรับคำปรึกษาเรื่องเรียน', 'क्लास परामर्श के लिए आवेदन करें', 'အတန်းအကြံဉာဏ်တောင်းခံရန်', 'طلب استشارة الحصص'],
  'ui.faqFab.open': ['AI 상담봇 열기', 'Open AI chat', 'AI相談ボットを開く', 'Abrir chat de IA', 'Mở trợ lý AI', 'Buka chat AI', 'เปิดแชท AI', 'AI चैट खोलें', 'AI ချတ်ဖွင့်ရန်', 'افتح محادثة الذكاء الاصطناعي'],
  'ui.bgm.off': ['배경음악 끄기', 'Turn music off', 'BGMを消す', 'Apagar música', 'Tắt nhạc nền', 'Matikan musik', 'ปิดเพลงประกอบ', 'संगीत बंद करें', 'နောက်ခံဂီတပိတ်ရန်', 'إيقاف الموسيقى'],
  'ui.bgm.on': ['배경음악 켜기', 'Turn music on', 'BGMをつける', 'Encender música', 'Bật nhạc nền', 'Nyalakan musik', 'เปิดเพลงประกอบ', 'संगीत चालू करें', 'နောက်ခံဂီတဖွင့်ရန်', 'تشغيل الموسيقى'],
};

export const UI_TRANSLATIONS = Object.fromEntries(
  LANGS.map((lang, idx) => {
    const dict = {};
    for (const [key, row] of Object.entries(TABLE)) {
      const parts = key.split('.');
      let cur = dict;
      for (let i = 0; i < parts.length - 1; i += 1) {
        cur[parts[i]] = cur[parts[i]] || {};
        cur = cur[parts[i]];
      }
      cur[parts[parts.length - 1]] = row[idx];
    }
    return [lang, dict];
  })
);
