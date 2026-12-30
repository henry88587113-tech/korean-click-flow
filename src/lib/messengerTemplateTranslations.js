/**
 * 📨 학생 전달함 — 원터치 템플릿 7종의 오프라인 번역 폴백 사전 (10개 언어).
 * · 무료 /api/tutor(tier:free) 번역이 실패·오프라인일 때 그대로 쓸 수 있게 미리 만들어 둔 정적 번역.
 * · 새 API 비용 없음(정적 상수) · 텍스트만.
 */

export const TEMPLATE_TRANSLATIONS = {
  "homework": {
    "ko": "오늘 배운 내용으로 숙제가 있어요. 내일까지 꼭 해 오세요! 모르는 부분은 언제든 물어보세요. 💪",
    "en": "Please complete the homework based on what we learned today. Make sure to bring it in by tomorrow! If you have any questions, feel free to ask anytime. 💪",
    "vi": "Hôm nay chúng ta có bài tập dựa trên nội dung đã học. Các em hãy hoàn thành và nộp trước ngày mai nhé! Nếu có phần nào chưa hiểu, cứ thoải mái hỏi mình bất cứ lúc nào. 💪",
    "id": "Hari ini ada tugas berdasarkan materi yang kita pelajari. Tolong selesaikan dan serahkan paling lambat besok! Jika ada bagian yang belum dipahami, silakan tanyakan kapan saja. 💪",
    "hi": "आज हमने जो सीखा है, उसके आधार पर एक होमवर्क है। कृपया इसे कल तक जरूर पूरा करके लाएँ! यदि कोई भाग समझ न आए तो कभी भी पूछ सकते हैं। 💪",
    "my": "အခုတစ်နေ့ သင်ယူခဲ့တဲ့ အကြောင်းအရာအပေါ် အိမ်စာရှိပါတယ်။ မနက်ဖြန်အထိ လိုအပ်ပါတယ်။ မသိတဲ့ အပိုင်းတွေကို မည်သည့်အချိန်မဆို မေးနိုင်ပါတယ်။ 💪",
    "ja": "今日学んだ内容の宿題があります。明日までに必ず提出してください！分からないところがあれば、いつでも質問してくださいね。💪",
    "zh": "今天的学习内容有作业。请务必在明天之前完成！有不懂的地方随时来问我哦。 💪",
    "es": "¡Tengo tarea basada en lo que aprendimos hoy! Por favor, háganla para mañana. Si tienen alguna duda, pregúntenme en cualquier momento. 💪",
    "th": "วันนี้เรามีการบ้านจากบทเรียนที่เรียนไปแล้วนะคะ โปรดทำให้เสร็จภายในพรุ่งนี้นะคะ หากมีส่วนใดที่ไม่เข้าใจ สามารถสอบถามได้ตลอดเวลานะคะ 💪",
    "ar": "لديكم واجب بناءً على ما تعلمناه اليوم. يرجى إكماله وإحضاره بحلول الغد! إذا كان هناك أي جزء غير واضح، لا تترددوا في السؤال في أي وقت. 💪"
  },
  "timeChange": {
    "ko": "이번 주 수업은 10분 늦게 시작해요. 수업 시작 시간에 맞춰 들어와 주세요. 감사합니다!",
    "en": "This week’s class will start 10 minutes late. Please arrive on time for the new start time. Thank you! 😊",
    "vi": "Lớp học tuần này sẽ bắt đầu muộn 10 phút. Vui lòng vào đúng giờ bắt đầu. Cảm ơn bạn!",
    "id": "Pelajaran minggu ini akan dimulai 10 menit lebih lambat. Mohon datang tepat waktu sesuai jadwal. Terima kasih!",
    "hi": "इस सप्ताह की कक्षा 10 मिनट देर से शुरू होगी। कृपया कक्षा शुरू होने के समय पर पहुँचें। धन्यवाद!",
    "my": "이번 주 수업은 10분 늦게 시작해요. 수업 시작 시간에 맞춰 들어와 주세요. 감사합니다!",
    "ja": "今週の授業は10分遅れて始まります。授業開始時間に合わせてお越しください。ありがとうございます！😊",
    "zh": "本周的课程会晚10分钟开始。请按上课时间准时进入。谢谢！",
    "es": "La clase de esta semana comenzará con 10 minutos de retraso. Por favor, llegue a tiempo para el inicio de la clase. ¡Gracias!",
    "th": "เรียนคุณ… สัปดาห์นี้การเรียนจะเริ่มช้าล่ะ 10 นาที กรุณาเข้าร่วมตามเวลาที่กำหนดนะคะ ขอบคุณมากค่ะ 😊",
    "ar": "الدرس هذا الأسبوع سيبدأ متأخرًا بمقدار 10 دقائق. يُرجى الحضور في الوقت المحدد لبدء الدرس. شكرًا لكم!"
  },
  "attendance": {
    "ko": "오늘 출석 체크해 주세요! 수업 전에 [확인했어요] 버튼을 눌러 주세요. 😊",
    "en": "Please check in for today's attendance! Please click the [Confirmed] button before class. 😊",
    "vi": "Em hãy điểm danh ngày hôm nay nhé! Trước giờ học, hãy nhấn vào nút [Xác nhận rồi] giúp cô (thầy) nhé. 😊",
    "id": "Silakan lakukan cek kehadiran hari ini! Tekan tombol [Sudah dicek] sebelum pelajaran. 😊",
    "hi": "आज कृपया अपनी उपस्थिति दर्ज करें! क्लास से पहले [✅ मैंने देख लिया] बटन दबाएँ। 😊",
    "my": "ယနေ့ တက်ရောက်မှုကို စစ်ဆေးပေးပါ။ အတန်းမစတင်မီ [✅ အတည်ပြုပြီးပါပြီ] ခလုတ်ကို နှိပ်ပေးပါ။ 😊",
    "ja": "本日の出欠確認をお願いします！授業の前に [確認しました] ボタンを押してくださいね。😊",
    "zh": "请今天点一下出勤签到！上课前请点击【我确认了】按钮。😊",
    "es": "¡Por favor, verifica tu asistencia hoy! Antes de la clase, pulsa el botón [¡He verificado!]. 😊",
    "th": "วันนี้อย่าลืมเช็กการเข้าชั้นเรียนนะคะ! ก่อนเริ่มเรียน กดปุ่ม [✅ ยืนยันแล้ว] ค่ะ 😊",
    "ar": "يرجى تسجيل الحضور اليوم! اضغط على زر [✅ تأكدت] قبل بدء الدرس. 😊"
  },
  "praise": {
    "ko": "오늘 공부 정말 잘했어요! 꾸준히 하는 모습이 정말 멋져요. 계속 화이팅! 👏",
    "en": "You studied really well today! Your consistent effort is truly impressive. Keep it up! 👏",
    "vi": "Hôm nay bạn đã học rất tốt! Hình ảnh bạn chăm chỉ học tập mỗi ngày thật là tuyệt vời. Cố lên nhé! 👏",
    "id": "Hari ini belajarnya hebat sekali! Penampilanmu yang tekun benar-benar keren. Tetap semangat terus ya! 👏",
    "hi": "오늘 공부 정말 잘했어요! 꾸준히 하는 모습이 정말 멋져요. 계속 화이팅! 👏",
    "my": "သင်အရမ်းကောင်းကောင်းလေ့လာခဲ့တယ်။ တစ်ဆက်တည်းလုပ်ဆောင်တဲ့အနေအထားက အလွန်ကောင်းကောင်းလှပါတယ်။ ဆက်လက်အားပေးပါ! 👏",
    "ja": "今日は本当によく勉強できましたね！コツコツ頑張る姿が本当に素敵です。これからもファイティン！ 👏",
    "zh": "今天学习得真的很好！看你一直在坚持，真的很棒。继续加油！👏",
    "es": "¡Hoy estudiaste muy bien! Tu constancia es realmente admirable. ¡Continúa así, ánimo! 👏",
    "th": "오늘 공부 정말 잘했어요! 꾸준히 하는 모습이 정말 멋져요. 계속 화이팅! 👏\nวันนี้ตั้งใจเรียนกันได้ดีมากๆ เลยค่ะ! น่าประทับใจจริงๆ ที่ตั้งใจเรียนอย่างสม่ำเสมอ สู้ๆ ต่อไปนะคะ! 👏",
    "ar": "أحسنت في الدراسة اليوم! إن استمرارك في العمل بانتظام رائع حقًا. استمر في التقدم، فكل التوفيق لك! 👏"
  },
  "certificate": {
    "ko": "2027 코리언클릭 국제교육원 1년 과정 수료증 안내가 곧 올라와요. 2027 정식 승인 학생은 학생증과 수료증을 받을 수 있어요. 2027 모집 신청은 1월 10일까지예요!",
    "en": "Information about the 2027 KoreanClick International Education Center 1-year course certificate will be posted soon! 📜 Officially approved 2027 students can receive their student ID and certificate. 🎓 Applications for the 2027 intake are open until January 10th! 🗓️",
    "vi": "Thông báo về Giấy chứng nhận hoàn thành khóa học 1 năm của Viện Giáo dục Quốc tế KoreanClick 2027 sắp được đăng lên rồi nhé. Các học sinh được phê duyệt chính thức năm 2027 có thể nhận thẻ học sinh và giấy chứng nhận. Đăng ký tuyển sinh năm 2027 hạn chót là đến ngày 10 tháng 1 nhé! 🎓",
    "id": "2027 Korean Click International Education Center akan segera mengunggah sertifikat program 1 tahun. Mahasiswa yang resmi terdaftar pada tahun 2027 dapat menerima kartu mahasiswa dan sertifikat kelulusan. Pendaftaran untuk tahun 2027 dibuka hingga 10 Januari!",
    "hi": "2027 कोरियनक्लिक अंतरराष्ट्रीय शिक्षा संस्थान के एक वर्ष के पाठ्यक्रम के प्रमाणपत्र की सूचना जल्द ही उपलब्ध होगी। 2027 के आधिकारिक स्वीकृत छात्रों को छात्र पहचान पत्र और प्रमाणपत्र दोनों प्राप्त होंगे। 2027 के लिए भर्ती आवेदन 10 जनवरी तक स्वीकार किए जाएंगे! 🎓✨",
    "my": "2027 ခုနှစ် KoreanClick နိုင်ငံတကာ ပညာရေးဌာနရဲ့ ၁ နှစ်တာ သင်တန်း ပြီးမြောက်အောင်မြင်ကြောင်း လက်မှတ်နဲ့ ပတ်သက်တဲ့ အချက်အလက်တွေ မကြာခင် တင်ပေးပါမယ်။ 2027 ခုနှစ်အတွက် တရားဝင် ခွင့်ပြုချက်ရရှိထားတဲ့ ကျောင်းသား/သူတွေဟာ ကျောင်းသားကတ်နဲ့ သင်တန်းဆርਟੀဖီကိတ်ကို ရရှိနိုင်ပါတယ်။ 2027 ခုနှစ် စာရင်းသွင်းလျှောက်ထားမှုကတော့ ဇန်နဝါရီလ ၁၀ ရက်နေ့အထိ ဖြစ်ပါတယ်! 😊",
    "ja": "2027年のコリアンクリック国際教育院の1年コース修了証の案内がまもなく掲載されます。2027年に正式に承認された学生は、学生証と修了証を受け取ることができます。2027年の募集申し込みは1月10日までです！",
    "zh": "2027年 KoreanClick国际教育院一年课程完成证书即将公布。2027年正式批准的学生将获得学生证和完成证书。2027年招生申请截止至1月10日！😊",
    "es": "Pronto se publicará información sobre el certificado del curso de 1 año del Instituto de Educación Internacional KoreanClick 2027. Los estudiantes oficialmente aprobados para 2027 podrán recibir su carné de estudiante y su certificado. ¡Las solicitudes de inscripción para 2027 cierran el 10 de enero! 🏫✨",
    "th": "เรียนนักเรียนที่รัก,\n\nประกาศเกี่ยวกับใบรับรองการสำเร็จหลักสูตร 1 ปีของ KoreanClick International Education Center ปี 2027 จะอัปโหลดเร็ว ๆ นี้ นักเรียนที่ได้รับการอนุมัติอย่างเป็นทางการในปี 2027 จะสามารถรับบัตรนักเรียนและใบรับรองการสำเร็จได้ การสมัครเข้าร่วมโครงการสำหรับปี 2027 จะเปิดรับจนถึงวันที่ 10 มกราคมเท่านั้น! 🎉",
    "ar": "سوف يتم نشر إرشادات شهادة إكمال دورة عام 2027 في كورياكلِيك قريبًا 😊. الطلاب الذين تم اعتمادهم رسميًا في عام 2027 سيحصلون على بطاقة الطالب وشهادة الإكمال 📜. يُرجى التقديم للالتحاق بالبرنامج حتى 10 يناير 2027. شكرًا لكم!"
  },
  "speaking": {
    "ko": "오늘 한영 입트임으로 3분만 연습해 봐요! 5문장만 말해도 실력이 쑥 늘어요. 🎙️",
    "en": "Let's practice Korean-English speaking for just 3 minutes today! Your skills will improve so much even if you just speak 5 sentences. 🎙️",
    "vi": "Hôm nay chúng ta hãy luyện tập nói tiếng Hàn - Anh chỉ trong 3 phút nhé! Chỉ cần nói 5 câu thôi là kỹ năng của bạn sẽ tiến bộ vù vù rồi đó. 🎙️",
    "id": "Hari ini, mari kita latihan bahasa Korea‑Inggris selama 3 menit saja! Bahkan hanya dengan mengucapkan 5 kalimat, kemampuan Anda akan meningkat pesat. 🎙️",
    "hi": "आज हम एक छोटा सा अंग्रेजी-कोरियन अभ्यास करते हैं! सिर्फ़ 3 मिनट में 5 वाक्य बोलने से आपकी क्षमता काफी बढ़ जाएगी। 🎙️",
    "my": "ဒီနေ့ ကိုရီးယား-အင်္ဂလိပ် 'ပါးစပ်ဖွင့်လေ့ကျင့်ခန်း' (Speaking) နဲ့ ၃ မိနစ်လောက်ပဲ လေ့ကျင့်ကြည့်ရအောင်နော်! စာကြောင်း ၅ ကြောင်းလောက်ပဲ ပြောကြည့်ရုံနဲ့တင် အရည်အချင်းတွေ အများကြီး တိုးတက်လာပါလိမ့်မယ်။ 🎙️",
    "ja": "今日は韓英の口トレで3分だけ練習してみましょう！5文だけでも話せば実力がぐんと伸びますよ。🎙️",
    "zh": "今天我们用韩英口译练习3分钟吧！只说5句话，能力就会明显提升。 🎙️",
    "es": "¡Practiquemos 3 minutos de entrada de inglés y coreano! Solo 5 frases ya aumentan tu habilidad. 🎙️",
    "th": "วันนี้มาลองฝึกพูดเกาหลี-อังกฤษ (ฮันยอง) แค่ 3 นาทีกันเถอะครับ! พูดแค่ 5 ประโยค ฝีมือก็พุ่งพรวดเลยครับ 🎙️",
    "ar": "دعونا نتدرب اليوم على الترجمة الفورية من الكورية إلى الإنجليزية لمدة 3 دقائق فقط! حتى لو تحدثتم 5 جُمل فقط، ستتحسن مهارتكم بشكل ملحوظ. 🎙️"
  },
  "reportComment": {
    "ko": "이번 주 학습 기록을 보내 드려요! 열심히 공부한 기록을 아래 내 학습 리포트에서 확인해 주세요. 📊",
    "en": "Here is your study record for this week! Please check out your hard-earned study history in the learning report below. 📊",
    "vi": "Thầy/Cô gửi kết quả học tập tuần này đây ạ! Em hãy xem lại quá trình học tập chăm chỉ của mình trong báo cáo học tập bên dưới nhé. 📊",
    "id": "Berikut saya kirimkan catatan belajar minggu ini! Silakan periksa laporan belajar saya di bawah untuk melihat catatan belajar yang telah Anda lakukan dengan giat. 📊",
    "hi": "इस सप्ताह के अध्ययन रिकॉर्ड भेज रहा हूँ! नीचे मेरे अध्ययन रिपोर्ट में मेहनत से पढ़ाई की गई रिकॉर्ड देखें। 📊",
    "my": "ဒီတစ်ပတ်ရဲ့ သင်ယူမှုမှတ်တမ်းကို ပို့ပေးလိုက်ပါတယ်ရှင်! အပင်ပန်းခံပြီး ကြိုးစားထားတဲ့ မှတ်တမ်းတွေကို အောက်ပါ ကျွန်ုပ်ရဲ့သင်ယူမှုအစီရင်ခံစာမှာ စစ်ဆေးပေးပါနော်။ 📊",
    "ja": "今週の学習記録をお送りします！一生懸命勉強した記録を下の「私の学習レポート」から確認してくださいね。📊",
    "zh": "本周的学习记录已发送给您！请在下面的学习报告中查看您努力学习的情况。 📊",
    "es": "¡Les envío el registro de aprendizaje de esta semana! Por favor, revisen el informe de estudio a continuación para ver el historial de su arduo trabajo. 📊",
    "th": "ส่งบันทึกการเรียนของสัปดาห์นี้มาให้แล้วค่ะ! สามารถตรวจสอบบันทึกการตั้งใจเรียนได้จากรายงานการเรียนของฉันด้านล่างนี้เลยนะคะ 📊",
    "ar": "أرسل لك سجل التعليقات لهذا الأسبوع! يرجى التحقق من سجل دراستك بجد في تقرير التعلم أدناه. 📊"
  }
};
