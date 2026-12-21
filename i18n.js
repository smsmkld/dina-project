/* PulseCore language switch (English / Arabic).
 * The chosen language is saved in this browser; switching reloads the page.
 * Static text is translated once from the dictionary below (keys are the English texts);
 * script.js / login.js call I18N.t('English text') for text they create. */
(function () {
  let lang = 'en';
  try { lang = localStorage.getItem('pulsecare_lang') === 'ar' ? 'ar' : 'en'; } catch (e) {}
  const ar = lang === 'ar';

  const D = {
    /* login */
    'Welcome to PulseCore': 'أهلاً بك في PulseCore',
    'Create your profile to start. Your readings stay on this device.': 'أنشئ ملفك الشخصي للبدء. قراءاتك تبقى على هذا الجهاز.',
    'Sign in': 'تسجيل الدخول', 'Sign up': 'إنشاء حساب', 'Create account': 'إنشاء الحساب',
    'Username': 'اسم المستخدم', 'Password': 'كلمة المرور', 'Your name': 'اسمك', 'Age': 'السن',
    'Chronic condition': 'مرض مزمن', '(optional)': '(اختياري)', 'Start monitoring': 'ابدأ المراقبة',
    'Or continue as': 'أو تابع باسم', 'years': 'سنة',
    'Create an account to save your profile.': 'أنشئ حسابًا لحفظ ملفك الشخصي.',
    'Sign in with your username and password.': 'سجّل الدخول باسم المستخدم وكلمة المرور.',
    'Please wait...': 'من فضلك انتظر...',
    'Please enter your name.': 'من فضلك اكتب اسمك.',
    'Please enter a valid age (1-120).': 'من فضلك اكتب سنًّا صحيحًا (من 1 إلى 120).',
    'Please enter your username and password.': 'من فضلك اكتب اسم المستخدم وكلمة المرور.',
    'Could not reach the server. Check your internet and try again.': 'تعذّر الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى.',
    'Something went wrong. Please try again.': 'حدث خطأ ما. حاول مرة أخرى.',
    /* messages from the Apps Script server */
    'Wrong username or password. If you do not have an account, please sign up.': 'اسم المستخدم أو كلمة المرور غير صحيحة. إذا لم يكن لديك حساب فأنشئ حسابًا جديدًا.',
    'This username is already taken.': 'اسم المستخدم هذا مستخدم بالفعل.',
    'This account is blocked. Please contact the admin.': 'هذا الحساب محظور. تواصل مع المسؤول.',
    'This account is blocked': 'هذا الحساب محظور',
    'Please sign in again.': 'من فضلك سجّل الدخول مرة أخرى.',
    'Session expired. Please sign in again.': 'انتهت الجلسة. سجّل الدخول مرة أخرى.',
    'Username must be 3-20 letters, numbers, dot, dash or underscore.': 'اسم المستخدم من 3 إلى 20 حرفًا أو رقمًا أو نقطة أو شرطة أو شرطة سفلية.',
    'Password must be 6-64 characters.': 'كلمة المرور من 6 إلى 64 حرفًا.',
    'Please enter your name (up to 20 characters).': 'من فضلك اكتب اسمك (حتى 20 حرفًا).',
    'Condition is too long (max 60 characters).': 'نص المرض المزمن طويل (60 حرفًا كحد أقصى).',
    'Invalid profile data.': 'بيانات الملف الشخصي غير صحيحة.',
    'Server error, please try again.': 'خطأ في الخادم، حاول مرة أخرى.',
    'Unknown action.': 'إجراء غير معروف.',
    /* shell */
    'PulseCore': 'PulseCore', 'Smart Heart Monitor': 'مراقب القلب الذكي',
    'Dashboard': 'الرئيسية', 'Live Monitoring': 'المراقبة المباشرة', 'Blood Oxygen': 'الأكسجين في الدم',
    'Daily Overview': 'ملخص اليوم', 'AI Assistant': 'المساعد الذكي', 'Health Forecast': 'التوقعات الصحية',
    'History': 'السجل', 'Settings': 'الإعدادات', 'Your Heart...': 'قلبك...', 'Our Care': 'رعايتنا',
    'ESP32 Connected': 'ESP32 متصل', 'Last Sync:': 'آخر مزامنة:',
    'Search pages and settings...': 'ابحث في الصفحات والإعدادات...',
    'Page': 'صفحة', 'Setting': 'إعداد', 'Action': 'إجراء',
    'No results. Try another word.': 'لا توجد نتائج. جرّب كلمة أخرى.',
    'Ask the AI assistant': 'اسأل المساعد الذكي', 'Notifications': 'الإشعارات', 'Switch user': 'تبديل المستخدم',
    /* dashboard */
    'Hello,': 'أهلاً،', 'User': 'مستخدم',
    "Take a deep breath. You're doing great today!": 'خذ نفسًا عميقًا. أنت بخير اليوم!',
    'Heart Rate': 'معدل ضربات القلب', '● Live': '● مباشر', 'Live': 'مباشر', 'Paused': 'متوقف مؤقتًا',
    'BPM': 'نبضة/د', 'Normal Range': 'ضمن المعدل الطبيعي', 'Out of Range': 'خارج المعدل الطبيعي',
    'Heartbeat sound': 'صوت نبض القلب',
    'Blood Oxygen (SpO₂)': 'الأكسجين في الدم (SpO₂)', 'Normal': 'طبيعي', 'Low': 'منخفض', 'Very low': 'منخفض جدًا',
    'Average': 'المتوسط', 'Highest': 'الأعلى', 'Lowest': 'الأدنى',
    'Quick Actions': 'إجراءات سريعة', 'Start Monitoring': 'بدء المراقبة', 'Pause': 'إيقاف مؤقت', 'View History': 'عرض السجل',
    'Health Trend': 'اتجاه الصحة', 'Today': 'اليوم', 'Week': 'أسبوع', 'Month': 'شهر',
    "Today's Summary": 'ملخص اليوم', 'min': 'د', 'Monitoring Time': 'وقت المراقبة',
    'AI Wellbeing Assistant': 'مساعد الراحة النفسية الذكي',
    'Feeling stressed? Try a short breathing exercise.': 'تشعر بالتوتر؟ جرّب تمرين تنفس قصير.',
    'I feel anxious': 'أشعر بالقلق', 'Help me relax': 'ساعدني على الاسترخاء', 'Motivation please': 'أحتاج إلى تحفيز',
    'Type your message...': 'اكتب رسالتك...', 'Send': 'إرسال',
    'AI Health Forecast': 'التوقعات الصحية بالذكاء الاصطناعي',
    'Let the AI study your saved heart-rate and oxygen history and point out possible health risks to watch.': 'دع الذكاء الاصطناعي يدرس سجل نبضك وأكسجينك المحفوظ وينبّهك إلى المخاطر الصحية المحتملة.',
    'Analyze my history': 'حلّل سجلي',
    'A Healthy Heart...': 'قلب سليم...', 'A Happier You': 'وأنت أسعد',
    'Keep monitoring, stay mindful, and take care of yourself.': 'واصل المتابعة، وانتبه لنفسك، واعتنِ بصحتك.',
    'Start': 'ابدأ',
    /* blood oxygen page */
    'Normal blood oxygen is': 'الأكسجين الطبيعي في الدم هو',
    '. Readings of 90–94% are low. Below 90% needs medical attention.': '. القراءات من 90 إلى 94% تُعتبر منخفضة. وأقل من 90% تحتاج إلى رعاية طبية.',
    "Today's Blood Oxygen": 'أكسجين اليوم', 'Current': 'الحالي',
    'Average BPM by hour': 'متوسط النبض في كل ساعة',
    /* extras: zones, breathing, report */
    'Heart Zones': 'مناطق النبض', 'Breathing': 'التنفس', "Doctor's Report": 'تقرير الدكتور',
    'Your heart rate zones depend on your age. The maximum heart rate is about 220 minus your age, and each zone is a share of it. The marker shows where your heart rate is right now.': 'مناطق النبض بتعتمد على سنّك. أقصى نبض تقريبًا = 220 − سنّك، وكل منطقة نسبة منه. العلامة بتوضّح فين نبضك دلوقتي.',
    'Enter an age between 5 and 110.': 'اكتب سنًا بين 5 و110.',
    'Estimated maximum heart rate (220 − age)': 'أقصى نبض متوقع (220 − السن)',
    'Your heart rate now: {n} BPM': 'نبضك دلوقتي: {n} نبضة/د',
    'Below the exercise zones (resting)': 'أقل من مناطق الرياضة (راحة)',
    'Connect the device to see where your heart rate is now.': 'وصّل الجهاز عشان تشوف نبضك فين دلوقتي.',
    'Zone': 'المنطقة', 'What it feels like': 'الإحساس',
    'Rest / warm-up': 'راحة / إحماء', 'Light (fat burn)': 'خفيف (حرق دهون)', 'Moderate (cardio)': 'متوسط (كارديو)', 'Hard': 'شديد', 'Maximum': 'أقصى',
    'Easy walking. Good for recovery.': 'مشي سهل. كويس للاستشفاء.',
    'You can talk easily. Burns fat steadily.': 'تقدر تتكلم بسهولة. بيحرق دهون بثبات.',
    'Breathing faster. Builds heart fitness.': 'التنفس أسرع. بيقوّي لياقة القلب.',
    'Hard to talk. Only for short periods.': 'صعب تتكلم. لفترات قصيرة بس.',
    'Very hard. Stop if you feel unwell.': 'شديد جدًا. وقّف لو حسّيت بتعب.',
    'Breathing exercise': 'تمرين التنفس',
    'Slow breathing (4 seconds in, 6 seconds out) calms the nervous system and can lower your heart rate. Follow the circle and watch your heart rate before and after.': 'التنفس البطيء (4 ثواني شهيق و6 ثواني زفير) بيهدّي الجهاز العصبي وممكن يخفّض نبضك. اتبع الدايرة وشوف نبضك قبل وبعد.',
    'Duration': 'المدة', '1 min': 'دقيقة', '2 min': 'دقيقتان', '3 min': '3 دقايق', 'Stop': 'إيقاف',
    'Ready': 'جاهز', 'Press Start and follow the circle': 'اضغط ابدأ واتبع الدايرة', 'Well done': 'أحسنت',
    'Breathe in': 'شهيق', 'Breathe out': 'زفير', '{s} s left': 'باقي {s} ث',
    'Heart rate was not available, but a slow breathing round always helps you relax.': 'النبض مش متاح، بس جولة تنفس بطيء بتساعدك تهدى دايمًا.',
    'Your heart rate went from {a} to {b} BPM: {d} lower.': 'نبضك نزل من {a} إلى {b} نبضة/د: أقل بـ {d}.',
    'Your heart rate went from {a} to {b} BPM. Try another round; it can take a few minutes to settle.': 'نبضك اتغيّر من {a} إلى {b} نبضة/د. جرّب جولة تانية، ممكن يحتاج دقايق عشان يهدى.',
    'A one-page summary of your saved readings to show your doctor. Press the button, then choose "Save as PDF" in the print window.': 'ملخص من صفحة واحدة لقراءاتك المحفوظة تعرضه على الدكتور. اضغط الزرار وبعدين اختار «حفظ كـ PDF» من نافذة الطباعة.',
    'Download PDF': 'تحميل PDF',
    'No saved readings yet. Connect the device and put your finger on the sensor; readings are saved every 5 seconds.': 'مفيش قراءات محفوظة لسه. وصّل الجهاز وحط إصبعك على الحساس؛ القراءات بتتسجل كل 5 ثواني.',
    'Readings': 'القراءات', 'Lowest BPM': 'أقل نبض', 'Highest BPM': 'أعلى نبض', 'Outside normal range': 'خارج المعدل الطبيعي', 'Minutes covered': 'دقايق المتابعة',
    'Summary': 'الملخص', 'All readings were inside the normal range.': 'كل القراءات كانت داخل المعدل الطبيعي.',
    'Some readings were above the normal range (fast heart rate).': 'بعض القراءات كانت أعلى من المعدل الطبيعي (نبض سريع).',
    'Some readings were below the normal range (slow heart rate).': 'بعض القراءات كانت أقل من المعدل الطبيعي (نبض بطيء).',
    'Normal range used: {a} to {b} BPM.': 'المعدل الطبيعي المستخدم: من {a} إلى {b} نبضة/د.',
    'Latest readings': 'آخر القراءات', 'Heart-rate report': 'تقرير النبض', 'Name': 'الاسم', 'None': 'لا يوجد',
    'This report is generated from a low-cost educational sensor. It is not a medical device and does not diagnose. Please confirm any unusual reading with a medical device and your doctor.': 'التقرير ده صادر من حساس تعليمي منخفض التكلفة. مش جهاز طبي ومبيشخّصش. من فضلك أكّد أي قراءة غير عادية بجهاز طبي وبسؤال الدكتور.',
    'Not connected': 'غير متصل', 'No signal': 'لا توجد إشارة',
    'Demo data when no device is connected (for testing)': 'بيانات تجريبية عند عدم توصيل جهاز (للتجربة)',
    'Camera pulse': 'نبض الكاميرا',
    'While this is ticked the camera keeps running on the other pages (keep your finger on the lens). Come back here and press Stop camera to turn it off.': 'طول ما العلامة دي مفعّلة الكاميرا بتفضل شغالة في الصفحات التانية (سيبي إصبعك على العدسة). ارجعي هنا واضغطي إيقاف الكاميرا عشان تقفليها.',
    /* finger pulse */
    'Finger Pulse': 'النبض بالإصبع', 'Finger Pulse (laptop camera)': 'النبض بالإصبع (كاميرا اللابتوب)',
    'No sensor needed: your fingertip over the camera lens lets a little light through, and it gets brighter and darker with every heartbeat. The page turns that into beats per minute. The video stays on your device and is never uploaded.': 'من غير سينسور: طرف إصبعك على عدسة الكاميرا بيعدّي شوية ضوء، وبيبقى أفتح وأغمق مع كل نبضة. الصفحة بتحوّل ده لنبضات في الدقيقة. الفيديو بيفضل على جهازك ومبيترفعش.',
    'Press Start camera and allow the camera.': 'اضغط تشغيل الكاميرا واسمح بالكاميرا.',
    'Cover the camera lens fully with your fingertip. Press gently, not hard.': 'غطّي عدسة الكاميرا كلها بطرف إصبعك. اضغطي بخفة مش بقوة.',
    'Face a bright light or screen and keep your hand still for about 15 seconds.': 'اتجهي لضوء ساطع أو شاشة وثبّتي إيدك حوالي 15 ثانية.',
    'Start camera': 'تشغيل الكاميرا', 'Stop camera': 'إيقاف الكاميرا', 'Press Start camera': 'اضغطي تشغيل الكاميرا',
    'Use this reading on the dashboard, history and alerts': 'استخدمي القراءة دي في الداشبورد والسجل والتنبيهات',
    'Heart rate from your finger': 'النبض من إصبعك', 'Pulse signal': 'إشارة النبض',
    'This is an educational estimate from a webcam. It is less accurate than a medical sensor.': 'ده تقدير تعليمي من كاميرا ويب. دقته أقل من سينسور طبي.',
    'Cover the camera lens fully with your fingertip': 'غطّي عدسة الكاميرا كلها بطرف إصبعك',
    'Hold still': 'ثبّتي إيدك', 'Locking on pulse...': 'جارٍ التقاط النبض...',
    'No pulse signal yet - press the fingertip gently and keep still': 'لا توجد إشارة نبض بعد - اضغطي بخفة وثبّتي إيدك',
    'Signal poor - keep your hand still': 'الإشارة ضعيفة - ثبّتي إيدك',
    'Camera error:': 'خطأ في الكاميرا:',
    'Your browser cannot open the camera here. Use Chrome or Edge over https.': 'المتصفح لا يستطيع فتح الكاميرا هنا. استخدمي Chrome أو Edge على رابط https.',
    /* forecast */
    'The AI reads your saved history (heart rate and blood oxygen) and estimates possible health risks. This is guidance only, not a diagnosis.': 'يقرأ الذكاء الاصطناعي سجلك المحفوظ (النبض والأكسجين) ويقدّر المخاطر الصحية المحتملة. هذه إرشادات فقط وليست تشخيصًا.',
    'Language': 'اللغة', 'Symptoms or notes (optional)': 'أعراض أو ملاحظات (اختياري)',
    'Readings saved (need at least 12)': 'قراءات محفوظة (يلزم 12 على الأقل)', 'Readings analyzed': 'قراءات تم تحليلها',
    'Average BPM': 'متوسط النبض', 'Average SpO₂': 'متوسط SpO₂', 'BPM outside range': 'نبض خارج المعدل',
    'Keep monitoring for a little while - at least 12 saved readings are needed.': 'واصل المراقبة قليلًا، يلزم 12 قراءة محفوظة على الأقل.',
    'Add your Gemini API key first:': 'أضف مفتاح Gemini أولًا:', 'Open Settings': 'افتح الإعدادات',
    'Analyzing your history...': 'جارٍ تحليل سجلك...', 'Error:': 'خطأ:',
    'Your forecast': 'توقعاتك', 'Possible concerns': 'مخاوف محتملة', 'What to watch': 'ما يجب مراقبته', 'What you can do': 'ما يمكنك فعله',
    'This is not a medical diagnosis. Please talk to a doctor about any concern.': 'هذا ليس تشخيصًا طبيًا. تحدّث مع طبيب بشأن أي قلق.',
    'The analysis took too long. Please try again.': 'استغرق التحليل وقتًا طويلًا. حاول مرة أخرى.',
    'The AI sent an unreadable answer. Please press Analyze again.': 'أرسل الذكاء الاصطناعي ردًا غير مقروء. اضغط «حلّل سجلي» مرة أخرى.',
    /* history */
    'A new reading is saved every 5 seconds, from the device or from demo data (demo rows are marked).': 'تُحفظ قراءة جديدة كل 5 ثوانٍ، من الجهاز أو من البيانات التجريبية (الصفوف التجريبية عليها علامة).',
    'Demo': 'تجريبي',
    'Includes demo (test) data, not only real measurements.': 'يتضمن بيانات تجريبية (للاختبار) وليس قياسات حقيقية فقط.',
    'Time': 'الوقت', 'SpO₂': 'SpO₂', 'Status': 'الحالة', 'Out of range': 'خارج المعدل', 'No readings yet.': 'لا توجد قراءات بعد.',
    /* settings */
    'Chronic condition (optional)': 'مرض مزمن (اختياري)',
    'Normal range: minimum BPM': 'النطاق الطبيعي: أقل نبض', 'Normal range: maximum BPM': 'النطاق الطبيعي: أعلى نبض',
    'Blood oxygen: minimum normal %': 'الأكسجين: أقل نسبة طبيعية %',
    'Gemini API key (for the AI Assistant)': 'مفتاح Gemini API (للمساعد الذكي)', 'Test key': 'اختبار المفتاح',
    'Profile': 'الملف الشخصي', 'Delete profile': 'حذف الملف',
    'The key is stored only in this browser. It is never uploaded.': 'المفتاح محفوظ في هذا المتصفح فقط ولا يُرفع إلى أي مكان.',
    'Settings are saved in this browser.': 'الإعدادات محفوظة في هذا المتصفح.',
    'Paste key here': 'الصق المفتاح هنا', 'None': 'لا يوجد',
    'e.g. 21': 'مثال: 21', 'e.g. 28': 'مثال: 28', 'e.g. diabetes, asthma': 'مثال: سكر، ربو',
    'e.g. dizziness when standing, family history of heart disease, poor sleep...': 'مثال: دوخة عند الوقوف، تاريخ عائلي لأمراض القلب، قلة النوم...',
    'Paste a key first.': 'الصق المفتاح أولًا.', 'Testing...': 'جارٍ الاختبار...',
    'Key saved in this browser only. Press Test key to check it.': 'تم حفظ المفتاح في هذا المتصفح فقط. اضغط «اختبار المفتاح» للتأكد منه.',
    'Key removed.': 'تم حذف المفتاح.', 'The key works': 'المفتاح يعمل', 'Google says:': 'جوجل تقول:', 'Could not reach Google:': 'تعذّر الوصول إلى جوجل:',
    'Delete this profile and all its saved readings from this browser?': 'حذف هذا الملف وكل قراءاته المحفوظة من هذا المتصفح؟',
    /* chat + errors */
    "Hi! I'm your wellbeing assistant. Tell me how you're feeling.": 'أهلاً! أنا مساعدك للراحة النفسية. احكِ لي كيف تشعر.',
    'To use the assistant, add your Gemini API key first.': 'لاستخدام المساعد، أضف مفتاح Gemini أولًا.',
    'and paste it there (it is saved only in this browser).': 'والصقه هناك (يُحفظ في هذا المتصفح فقط).',
    "Google's AI servers are busy right now. Please try again in a minute.": 'خوادم الذكاء الاصطناعي من جوجل مشغولة الآن. حاول مرة أخرى بعد دقيقة.',
    'Google rejected this API key. In Settings, paste the whole key again (no spaces), press Test key, or create a new key at aistudio.google.com/apikey.': 'رفضت جوجل هذا المفتاح. في الإعدادات الصق المفتاح كاملًا مرة أخرى (بدون مسافات) واضغط «اختبار المفتاح»، أو أنشئ مفتاحًا جديدًا من aistudio.google.com/apikey.',
    'Too many requests or the free quota is used up. Wait a minute and try again.': 'طلبات كثيرة أو انتهت الحصة المجانية. انتظر دقيقة وحاول مرة أخرى.',
    'The assistant took too long. Please try again.': 'استغرق المساعد وقتًا طويلًا. حاول مرة أخرى.',
    'Request failed': 'فشل الطلب', 'Empty reply': 'رد فارغ',
    'Clear history': 'مسح السجل',
    'Delete all saved readings of this profile? This cannot be undone.': 'حذف كل القراءات المحفوظة لهذا الملف؟ لا يمكن التراجع عن ذلك.',
    /* arduino */
    'Connect Arduino': 'توصيل Arduino', 'Disconnect Arduino': 'فصل Arduino',
    'Demo data': 'بيانات تجريبية', 'Arduino connected': 'Arduino متصل', 'Waiting for the Arduino': 'في انتظار Arduino',
    'Choose the Arduino port in the window that opens.': 'اختر منفذ Arduino من النافذة التي ستظهر.',
    'Connected. Put your finger on the pulse sensor.': 'تم الاتصال. ضع إصبعك على حساس النبض.',
    'Receiving your heart rate from the Arduino. Blood oxygen is still demo data.': 'يصل نبضك من Arduino. الأكسجين ما زال بيانات تجريبية.',
    'No pulse yet. Put your finger on the sensor.': 'لا يوجد نبض بعد. ضع إصبعك على الحساس.',
    'Could not open the USB port. Close the Arduino Serial Monitor and try again.': 'تعذّر فتح منفذ USB. أغلق Serial Monitor الخاص بـ Arduino وحاول مرة أخرى.',
    'No device selected.': 'لم يتم اختيار جهاز.',
    'The Arduino was disconnected.': 'تم فصل Arduino.',
    'Raw sensor signal detected: the heart rate is calculated from the waveform. Blood oxygen is still demo data.': 'تم اكتشاف إشارة خام من الحساس: يُحسب النبض من الموجة. الأكسجين ما زال بيانات تجريبية.',
    'No data is coming from the Arduino. Check that the sketch uses Serial.begin(9600) and Serial.println.': 'لا تصل أي بيانات من Arduino. تأكد أن السكتش يستخدم Serial.begin(9600) و Serial.println.',
    'The Arduino text looks garbled. Make sure the sketch uses Serial.begin(9600).': 'نص Arduino غير مفهوم. تأكد أن السكتش يستخدم Serial.begin(9600).',
    'Put your finger on the sensor (the signal is flat).': 'ضع إصبعك على الحساس (الإشارة مسطّحة).',
    'Arduino sends:': 'Arduino يرسل:',
    'Nothing received yet. If your sketch prints only when it detects a beat, put your finger on the sensor. Otherwise check the sketch (Serial.begin(9600) and Serial.println) and that you chose the right port.': 'لم يصل شيء بعد. إذا كان السكتش يطبع فقط عند اكتشاف نبضة فضع إصبعك على الحساس. وإلا فتأكد من السكتش (Serial.begin(9600) و Serial.println) ومن اختيار المنفذ الصحيح.',
    'Data is arriving but not as lines of text. Use Serial.begin(9600) and Serial.println(...) in the sketch.': 'تصل بيانات لكن ليست على شكل أسطر نصية. استخدم Serial.begin(9600) و Serial.println(...) في السكتش.',
    /* voice */
    'Voice call': 'مكالمة صوتية', 'Listening...': 'أستمع إليك...', 'Thinking...': 'أفكر...', 'Speaking...': 'أتحدث...',
    'Muted': 'الميكروفون مكتوم', 'Mute': 'كتم', 'Unmute': 'إلغاء الكتم', 'End call': 'إنهاء المكالمة',
    'Speak': 'تحدّث بدل الكتابة',
    'Arabic voice is not working on this device. Install an Arabic voice: Settings > Languages > Text-to-speech.': 'الصوت العربي لا يعمل على جهازك. ثبّت صوتًا عربيًا: الإعدادات ← اللغة ← تحويل النص إلى كلام (Google) ← نزّل العربية.',
    'No voice is available on this device, so replies will be text only.': 'لا يوجد صوت متاح على جهازك، لذلك ستظهر الردود كتابةً فقط.', 'Speech language': 'لغة الكلام', 'Stop': 'إيقاف', 'Read replies aloud': 'قراءة الردود بصوت عالٍ',
    'Tap the orb to skip the reply.': 'اضغط على الدائرة لتخطي الرد.',
    'Voice is not supported in this browser. Use Chrome, Edge or Safari.': 'الصوت غير مدعوم في هذا المتصفح. استخدم Chrome أو Edge أو Safari.',
    'Microphone access was blocked. Allow the microphone for this site and try again.': 'تم حظر الميكروفون. اسمح للموقع باستخدام الميكروفون وحاول مرة أخرى.',
    'The voice service is not available. Check your internet and try again.': 'خدمة الصوت غير متاحة. تأكد من الإنترنت وحاول مرة أخرى.',
    'Call ended because no speech was heard.': 'انتهت المكالمة لأنه لم يُسمع أي كلام.',
    'No voice for this language was found on this device, so replies will be text only.': 'لم يتم العثور على صوت لهذه اللغة في جهازك، لذلك ستظهر الردود كتابةً فقط.',
    'Something went wrong. Please try again.': 'حدث خطأ ما. حاول مرة أخرى.',
    'Add your Gemini API key first.': 'أضف مفتاح Gemini أولًا.',
    /* notifications */
    'Mark all as read': 'تعليم الكل كمقروء', 'Clear all': 'مسح الكل', 'No notifications yet': 'لا توجد إشعارات بعد',
    'Just now': 'الآن', '{n} min ago': 'منذ {n} د',
    'Welcome to PulseCore': 'أهلاً بك في PulseCore',
    "Monitoring is on. We'll alert you here if a reading goes out of range.": 'المراقبة تعمل. سننبهك هنا إذا خرجت أي قراءة عن المعدل الطبيعي.',
    'High heart rate': 'ارتفاع في ضربات القلب',
    'Your heart rate reached {v} BPM, above your normal range ({low}-{high}). Sit down and breathe slowly.': 'وصل نبضك إلى {v} نبضة/د، أعلى من معدلك الطبيعي ({low}-{high}). اجلس وتنفّس ببطء.',
    'Low heart rate': 'انخفاض في ضربات القلب',
    'Your heart rate dropped to {v} BPM, below your normal range ({low}-{high}).': 'انخفض نبضك إلى {v} نبضة/د، أقل من معدلك الطبيعي ({low}-{high}).',
    'Heart rate back to normal': 'عاد النبض إلى المعدل الطبيعي',
    'Your heart rate is {v} BPM again.': 'نبضك الآن {v} نبضة/د مرة أخرى.',
    'Blood oxygen is low': 'الأكسجين في الدم منخفض',
    'Your SpO₂ is {v}%, below {min}%. Rest, breathe deeply, and recheck in a few minutes.': 'نسبة الأكسجين {v}%، أقل من {min}%. استرح وتنفّس بعمق ثم أعد القياس بعد دقائق.',
    'Blood oxygen is very low': 'الأكسجين في الدم منخفض جدًا',
    'Your SpO₂ is {v}%. If you feel short of breath or dizzy, seek medical care now.': 'نسبة الأكسجين {v}%. إذا شعرت بضيق في التنفس أو دوخة فاطلب رعاية طبية الآن.',
    'Blood oxygen back to normal': 'عاد الأكسجين إلى المعدل الطبيعي',
    'Your SpO₂ is {v}% again.': 'نسبة الأكسجين الآن {v}% مرة أخرى.',
    /* trend labels */
    'Mon': 'اثن', 'Tue': 'ثلا', 'Wed': 'أرب', 'Thu': 'خمي', 'Fri': 'جمع', 'Sat': 'سبت', 'Sun': 'أحد',
    'W1': 'أ1', 'W2': 'أ2', 'W3': 'أ3', 'W4': 'أ4', 'W5': 'أ5', 'W6': 'أ6', 'W7': 'أ7',
    'Jan': 'يناير', 'Feb': 'فبراير', 'Mar': 'مارس', 'Apr': 'أبريل', 'May': 'مايو', 'Jun': 'يونيو', 'Jul': 'يوليو',
    '8AM': '8 ص', '9AM': '9 ص', '10AM': '10 ص', '11AM': '11 ص', '12PM': '12 م', '1PM': '1 م', '2PM': '2 م'
  };

  /* sentences that contain numbers / names */
  const P = [
    [/^Too many wrong attempts\. Try again in (\d+) minute\(s\)\.$/, m => 'محاولات خاطئة كثيرة. حاول مرة أخرى بعد ' + m[1] + ' دقيقة.'],
    [/^Registration is closed: the limit of (\d+) users was reached\.$/, m => 'التسجيل مغلق: تم الوصول إلى الحد الأقصى (' + m[1] + ' مستخدمًا).'],
    [/^The key works \(model: (.+)\)\.$/, m => 'المفتاح يعمل (الموديل: ' + m[1] + ').']
  ];

  function t(s) {
    if (!ar || typeof s !== 'string') return s;
    if (Object.prototype.hasOwnProperty.call(D, s)) return D[s];
    for (let i = 0; i < P.length; i++) { const m = s.match(P[i][0]); if (m) return P[i][1](m); }
    return s;
  }

  function translateDom(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = []; let n;
    while ((n = w.nextNode())) nodes.push(n);
    nodes.forEach(node => {
      if (/^(SCRIPT|STYLE)$/.test(node.parentNode.tagName)) return;
      const v = node.nodeValue, core = v.trim();
      if (!core || !Object.prototype.hasOwnProperty.call(D, core)) return;
      node.nodeValue = v.slice(0, v.indexOf(core)) + D[core] + v.slice(v.indexOf(core) + core.length);
    });
    root.querySelectorAll('[placeholder],[title],[aria-label],[data-m]').forEach(el => {
      ['placeholder', 'title', 'aria-label', 'data-m'].forEach(a => {
        const v = el.getAttribute(a);
        if (v && Object.prototype.hasOwnProperty.call(D, v)) el.setAttribute(a, D[v]);
      });
    });
  }

  function setLang(l) {
    try { localStorage.setItem('pulsecare_lang', l); } catch (e) {}
    location.reload();
  }

  document.documentElement.lang = lang;
  document.documentElement.dir = ar ? 'rtl' : 'ltr';
  if (ar) translateDom(document.body);

  /* language buttons (login card + top bar) */
  document.querySelectorAll('.js-lang').forEach(b => {
    b.innerHTML = '<i class="fa-solid fa-globe"></i> <span></span>';
    b.querySelector('span').textContent = ar ? 'English' : 'العربية';
    b.onclick = () => setLang(ar ? 'en' : 'ar');
  });

  window.I18N = { lang: lang, ar: ar, t: t, set: setLang };
})();
