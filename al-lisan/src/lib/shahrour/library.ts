/**
 * Research library for the methodology of Muhammad Shahrour (محمد شحرور).
 *
 * HONESTY RULES for this file:
 *  - No text of his books is held here and nothing below is a quotation.
 *  - Bibliographic records are "referenced": title and year as generally cited; the edition,
 *    publisher and year must be checked against a printed copy before they are relied on.
 *  - Concept summaries are editorial summaries of his widely known framework, written from
 *    general knowledge of his published work. They are NOT verified against page references
 *    (status "summary-unverified"). The UI and the analysis engine say so every time.
 *  - A verified passage (book, edition, chapter, page, exact wording, checked by a person)
 *    belongs in the `library_passages` table. Until one exists for a verse, the engine must
 *    say that no documented position is available and that what follows is an application
 *    of his tools, not his opinion.
 */
export type Bi = { ar: string; en: string };

export type Work = {
  id: string;
  title: Bi;
  year: string;
  publisher: Bi | null;
  note: Bi | null;
};

export const WORKS: Work[] = [
  { id: "kitab-quran", title: { ar: "الكتاب والقرآن: قراءة معاصرة", en: "The Book and the Quran: A Contemporary Reading" }, year: "1990", publisher: { ar: "الأهالي للطباعة والنشر والتوزيع، دمشق", en: "Al-Ahali, Damascus" }, note: null },
  { id: "dawla-mujtama", title: { ar: "دراسات إسلامية معاصرة في الدولة والمجتمع", en: "Contemporary Islamic Studies on State and Society" }, year: "1994", publisher: null, note: null },
  { id: "islam-iman", title: { ar: "الإسلام والإيمان: منظومة القيم", en: "Islam and Faith: The System of Values" }, year: "1996", publisher: null, note: null },
  { id: "usul-jadida", title: { ar: "نحو أصول جديدة للفقه الإسلامي: فقه المرأة", en: "Towards New Foundations for Islamic Jurisprudence: The Jurisprudence of Women" }, year: "2000", publisher: null, note: null },
  { id: "tajfif", title: { ar: "تجفيف منابع الإرهاب", en: "Drying Up the Sources of Terrorism" }, year: "2008", publisher: null, note: null },
  { id: "qasas", title: { ar: "القصص القرآني: قراءة معاصرة", en: "The Quranic Narratives: A Contemporary Reading" }, year: "2010–2012", publisher: null, note: null },
  { id: "sunna", title: { ar: "السنة الرسولية والسنة النبوية: رؤية جديدة", en: "The Messenger's Sunna and the Prophet's Sunna: A New View" }, year: "2012", publisher: null, note: null },
  { id: "din-sulta", title: { ar: "الدين والسلطة: قراءة معاصرة للحاكمية", en: "Religion and Power: A Contemporary Reading of Sovereignty" }, year: "2014", publisher: null, note: null },
  {
    id: "christmann",
    title: { ar: "القرآن والأخلاق والعقل النقدي: مختارات من محمد شحرور (بالإنجليزية)", en: "The Qur'an, Morality and Critical Reason: The Essential Muhammad Shahrur" },
    year: "2009",
    publisher: { ar: "بريل، ليدن", en: "Brill, Leiden" },
    note: { ar: "ترجمة وتحرير أندرياس كريستمان.", en: "Translated and edited by Andreas Christmann." },
  },
];

export const CATEGORIES = ["method", "non-synonymy", "book-quran", "prophethood-message", "umm-al-kitab", "muhkam-mutashabih", "tartil", "limits", "contemporary-reading"] as const;
export type Category = (typeof CATEGORIES)[number];

export type Concept = {
  id: string;
  category: Category;
  term: Bi;
  /** Corpus root (and lemmas) by which a verse is matched to this concept; null for method-level concepts. */
  match: { root: string; lemmas?: string[] } | null;
  /** Editorial summary of his position. Not a quotation, not page-verified. */
  shahrour: Bi;
  /** How the term is generally understood outside his framework. */
  mainstream: Bi;
  /** The main lines of criticism, described without attributing them to named authors. */
  critique: Bi;
  open: Bi;
  /** Verses central to the discussion (checked by a unit test to exist and, where a match is set, to contain the term). */
  verses: string[];
  works: string[];
};

export const CONCEPTS: Concept[] = [
  {
    id: "non-synonymy",
    category: "non-synonymy",
    term: { ar: "نفي الترادف", en: "Rejection of synonymy" },
    match: null,
    shahrour: {
      ar: "ينطلق من أن اللسان العربي في التنزيل لا ترادف فيه: اختلاف اللفظ يدل على اختلاف في المعنى، فلا يُفسَّر لفظ بآخر على أنه مساوٍ له. وينسب هذا الأصل إلى مدرسة لغوية قديمة تنفي الترادف.",
      en: "He starts from the premise that the Arabic of the revelation contains no synonyms: a different word signals a different meaning, so one word is not explained as the equal of another. He attributes this premise to an early school of Arabic linguistics that denied synonymy.",
    },
    mainstream: {
      ar: "أكثر اللغويين والمفسرين يقرّون بتقارب الألفاظ ويفسّرون بعضها ببعض، مع عناية كتب الفروق اللغوية بالتمييز الدقيق بينها.",
      en: "Most lexicographers and exegetes accept near-synonymy and explain one word by another, while the classical literature on lexical distinctions (الفروق اللغوية) works out fine differences.",
    },
    critique: {
      ar: "اعتُرض بأن نفي الترادف مطلقاً دعوى أوسع مما قرّره القدماء، وبأن بعض الفروق المقترحة لا يشهد لها الاستعمال القرآني في كل المواضع.",
      en: "Critics object that an absolute denial of synonymy goes further than the early linguists did, and that some proposed distinctions are not borne out by Quranic usage in every occurrence.",
    },
    open: { ar: "هل يثبت الفرق في كل موضع، أم في بعض السياقات دون بعض؟ هذا ما يُختبر لكل زوج على حدة.", en: "Does a distinction hold in every occurrence or only in some contexts? That is tested pair by pair." },
    verses: [],
    works: ["kitab-quran"],
  },
  {
    id: "tartil",
    category: "tartil",
    term: { ar: "الترتيل", en: "Tartil" },
    match: { root: "رتل" },
    shahrour: {
      ar: "يقرأ الترتيل على أنه ضمّ الآيات المتعلقة بموضوع واحد بعضها إلى بعض في نسق (رَتَل)، ثم دراستها مجتمعة، لا على أنه تحسين التلاوة فقط.",
      en: "He reads tartil as arranging the verses on one subject in a sequence (رَتَل, a row) and studying them together, not only as careful recitation.",
    },
    mainstream: { ar: "الترتيل عند جمهور المفسرين: التمهل في القراءة وتبيين الحروف.", en: "For most exegetes tartil is unhurried recitation with clear articulation." },
    critique: { ar: "اعتُرض بأن هذا المعنى غير المعروف في تفسير الآية، وإن كان جمع آيات الموضوع الواحد منهجاً معروفاً في التفسير الموضوعي.", en: "Critics note this is not the known reading of the verse, although gathering the verses on one subject is itself an established method (thematic exegesis)." },
    open: { ar: "بأي معيار تُعدّ آيتان في موضوع واحد: اللفظ المشترك أم المعنى؟", en: "By what criterion do two verses belong to one subject: shared wording or shared meaning?" },
    verses: ["73:4", "25:32"],
    works: ["kitab-quran"],
  },
  {
    id: "kitab",
    category: "book-quran",
    term: { ar: "الكتاب", en: "al-Kitab (the Book)" },
    match: { root: "كتب", lemmas: ["كِتاب"] },
    shahrour: {
      ar: "الكتاب عنده مجموع ما أُوحي إلى محمد ﷺ بين دفتي المصحف، وهو يضم موضوعات (كتباً) متعددة، وينقسم إلى قسمين: كتاب النبوة وكتاب الرسالة.",
      en: "For him al-Kitab is everything revealed to Muhammad between the two covers of the mushaf. It contains several subjects (\"books\") and divides into two parts: the book of prophethood and the book of the message.",
    },
    mainstream: { ar: "الكتاب والقرآن عند الجمهور اسمان لمسمى واحد، يختلفان في الاعتبار: مكتوب ومقروء.", en: "For the majority, al-Kitab and al-Qur'an name one thing under two aspects: what is written and what is recited." },
    critique: { ar: "اعتُرض بأن آيات تصف المنزَّل نفسه بالاسمين معاً، وبأن التقسيم يحمّل اللفظ أكثر مما يدل عليه الاستعمال.", en: "Critics point to verses that describe the same revelation by both names, and argue that the division loads the word with more than its usage shows." },
    open: { ar: "ما المواضع التي يجتمع فيها اللفظان، وماذا يقول سياقها؟ (تُعرض في صفحة المقارنة).", en: "Where do the two words occur together, and what does that context say? (Shown on the comparison page.)" },
    verses: ["2:2", "15:1", "27:1", "3:7"],
    works: ["kitab-quran"],
  },
  {
    id: "quran",
    category: "book-quran",
    term: { ar: "القرآن", en: "al-Qur'an" },
    match: { root: "قرأ", lemmas: ["قُرْءان"] },
    shahrour: {
      ar: "القرآن عنده جزء من الكتاب لا كله: هو الآيات المتشابهات المتعلقة بالحقيقة الموضوعية (قوانين الوجود والتاريخ والغيب)، ومجالها التصديق والتأويل لا التشريع، وهو مع السبع المثاني كتاب النبوة.",
      en: "For him al-Qur'an is a part of al-Kitab, not the whole: the ambiguous verses (المتشابهات) concerning objective reality (the laws of existence, history and the unseen). Their domain is truth and interpretation, not legislation; together with the Seven Mathani they form the book of prophethood.",
    },
    mainstream: { ar: "القرآن اسم لكل المنزَّل على محمد ﷺ، محكمه ومتشابهه.", en: "Al-Qur'an names the whole revelation to Muhammad, its decisive and its ambiguous verses alike." },
    critique: { ar: "اعتُرض بأن آيات الأحكام داخلة فيما سُمّي قرآناً في الاستعمال، وبأن حصر القرآن في قسم مخصوص لا يطّرد.", en: "Critics object that legal verses fall under what usage calls Qur'an, and that confining the term to one part does not hold consistently." },
    open: { ar: "هل يطّرد التمييز في جميع مواضع اللفظ السبعين؟", en: "Does the distinction hold across all seventy occurrences of the word?" },
    verses: ["2:185", "15:87", "10:37", "17:9"],
    works: ["kitab-quran"],
  },
  {
    id: "dhikr",
    category: "book-quran",
    term: { ar: "الذكر", en: "al-Dhikr" },
    match: { root: "ذكر", lemmas: ["ذِكْر"] },
    shahrour: {
      ar: "الذكر عنده الصيغة اللسانية المنطوقة للكتاب، أي تحوّله إلى لفظ عربي يُتلى ويُتعبّد به، وهي التي تعلّق بها الحفظ.",
      en: "For him al-Dhikr is the uttered linguistic form of the Book: its taking shape as Arabic wording that is recited and used in worship, and it is this form that is preserved.",
    },
    mainstream: { ar: "الذكر من أسماء القرآن، ويأتي بمعنى التذكير والشرف.", en: "Al-Dhikr is one of the names of the Qur'an, and also means reminder and honour." },
    critique: { ar: "اعتُرض بأن للفظ معاني متعددة بحسب السياق، فلا يُحمل على معنى اصطلاحي واحد.", en: "Critics note the word has several senses by context and cannot be fixed to one technical meaning." },
    open: { ar: "أي المواضع يحتمل المعنى الاصطلاحي وأيها لا يحتمله؟", en: "Which occurrences admit the technical sense and which do not?" },
    verses: ["15:9", "21:2", "38:1"],
    works: ["kitab-quran"],
  },
  {
    id: "furqan",
    category: "book-quran",
    term: { ar: "الفرقان", en: "al-Furqan" },
    match: { root: "فرق", lemmas: ["فُرْقان"] },
    shahrour: {
      ar: "الفرقان عنده الوصايا الأخلاقية العامة المشتركة بين الرسالات (الوصايا العشر في سورة الأنعام)، وهي عنده الصراط المستقيم.",
      en: "For him al-Furqan is the general moral commandments common to the revealed messages (the ten commandments of Surat al-An'am), which he identifies with the straight path.",
    },
    mainstream: { ar: "الفرقان: ما يفرق بين الحق والباطل، ويُطلق على القرآن وعلى التوراة وعلى يوم بدر.", en: "Al-Furqan is what separates truth from falsehood; it is used of the Qur'an, of the Torah, and of the day of Badr." },
    critique: { ar: "اعتُرض بأن تخصيصه بالوصايا لا يستوعب كل مواضع اللفظ السبعة.", en: "Critics object that restricting it to the commandments does not cover all seven occurrences of the word." },
    open: { ar: "كيف يُقرأ اللفظ في 8:41 و 8:29 ضمن هذا التصنيف؟", en: "How are 8:41 and 8:29 read within this classification?" },
    verses: ["2:185", "3:4", "25:1", "2:53", "21:48", "6:151", "6:153"],
    works: ["kitab-quran"],
  },
  {
    id: "nubuwwa-risala",
    category: "prophethood-message",
    term: { ar: "النبوة والرسالة", en: "Prophethood and Message" },
    match: null,
    shahrour: {
      ar: "النبوة عنده علوم وأخبار عن الوجود والغيب والتاريخ، ومعيارها الحق والباطل. والرسالة أحكام وتشريعات وأخلاق، ومعيارها الطاعة والمعصية. فمقام النبي غير مقام الرسول، والطاعة إنما تُطلب للرسول.",
      en: "For him prophethood is knowledge and information about existence, the unseen and history, judged as true or false; the message is rulings, legislation and ethics, judged by obedience or disobedience. The station of the prophet therefore differs from that of the messenger, and obedience is asked for the messenger.",
    },
    mainstream: { ar: "عند الجمهور بين النبي والرسول عموم وخصوص، واختلفوا في ضابط الفرق، ولم يجعلوه تقسيماً لمضمون الوحي.", en: "For the majority prophet and messenger overlap, with differing accounts of the difference; they do not make it a division of the content of revelation." },
    critique: { ar: "اعتُرض بأن بعض الآيات تأمر باتباع النبي أو تخاطبه بالتشريع بوصف النبوة.", en: "Critics point to verses that command following the Prophet or address him with legislation under the title of prophet." },
    open: { ar: "ماذا تُظهر المواضع التي يجتمع فيها الوصفان (مثل 7:157 و 33:40)؟", en: "What do the verses where both titles occur together (such as 7:157 and 33:40) show?" },
    verses: ["7:157", "33:40", "19:51", "4:59", "33:45"],
    works: ["kitab-quran", "sunna"],
  },
  {
    id: "umm-al-kitab",
    category: "umm-al-kitab",
    term: { ar: "أم الكتاب", en: "Umm al-Kitab" },
    match: null,
    shahrour: {
      ar: "أم الكتاب عنده هي الآيات المحكمات، أي كتاب الرسالة: الحدود والعبادات والأخلاق والتعليمات. وهي مجال الاجتهاد وتتعلق بالسلوك الإنساني، لا بقوانين الوجود.",
      en: "For him Umm al-Kitab is the decisive verses (المحكمات), that is, the book of the message: limits, worship, ethics and instructions. It is the field of ijtihad and concerns human conduct, not the laws of existence.",
    },
    mainstream: { ar: "أم الكتاب: أصل الكتاب الذي يُرجع إليه (المحكمات في 3:7)، وتُطلق على اللوح المحفوظ (13:39، 43:4) وعلى الفاتحة.", en: "Umm al-Kitab is the foundation of the Book to which the rest is referred (the decisive verses in 3:7); it is also used of the Preserved Tablet (13:39, 43:4) and of al-Fatiha." },
    critique: { ar: "اعتُرض بأن اللفظ في 13:39 و 43:4 لا يحتمل معنى آيات التشريع.", en: "Critics object that in 13:39 and 43:4 the phrase cannot mean the legislative verses." },
    open: { ar: "هل المراد واحد في المواضع الثلاثة؟", en: "Is the same thing meant in all three occurrences?" },
    verses: ["3:7", "13:39", "43:4"],
    works: ["kitab-quran"],
  },
  {
    id: "muhkam-mutashabih",
    category: "muhkam-mutashabih",
    term: { ar: "المحكم والمتشابه", en: "Muhkam and Mutashabih" },
    match: { root: "شبه" },
    shahrour: {
      ar: "المحكم عنده آيات الرسالة (أم الكتاب). والمتشابه آيات النبوة: القرآن والسبع المثاني، وهي قابلة للتأويل بحسب تقدّم المعرفة، فثبات النص يقابله تحرّك المحتوى في فهم القارئ.",
      en: "For him the decisive verses are the verses of the message (Umm al-Kitab); the ambiguous verses are those of prophethood, the Qur'an and the Seven Mathani. They are open to interpretation as knowledge advances: the text is fixed while its understood content moves with the reader.",
    },
    mainstream: { ar: "المحكم: ما اتضح معناه. والمتشابه: ما احتمل أوجهاً أو استأثر الله بعلمه، على خلاف في التعريف.", en: "The decisive is what is clear in meaning; the ambiguous is what admits several readings or whose knowledge God has kept, with differences over the definition." },
    critique: { ar: "اعتُرض بأن جعل المتشابه قسماً موضوعياً بعينه مخالف لدلالة 39:23 التي تصف الكتاب كله بالتشابه.", en: "Critics object that making the ambiguous a fixed thematic part conflicts with 39:23, which describes the whole Book as mutashabih." },
    open: { ar: "كيف يُجمع بين 3:7 و 11:1 و 39:23؟", en: "How are 3:7, 11:1 and 39:23 read together?" },
    verses: ["3:7", "11:1", "39:23"],
    works: ["kitab-quran"],
  },
  {
    id: "tafsil-al-kitab",
    category: "muhkam-mutashabih",
    term: { ar: "تفصيل الكتاب", en: "Tafsil al-Kitab" },
    match: { root: "فصل", lemmas: ["تَفْصِيل"] },
    shahrour: {
      ar: "تفصيل الكتاب عنده قسم ثالث من الآيات، لا محكم ولا متشابه، وظيفته شرح محتوى الكتاب وبيان أقسامه.",
      en: "For him Tafsil al-Kitab is a third group of verses, neither decisive nor ambiguous, whose function is to explain the content of the Book and set out its parts.",
    },
    mainstream: { ar: "تفصيل الكتاب: تبيين ما كُتب وفُرض، وصفٌ للقرآن لا قسم منه.", en: "Tafsil al-Kitab means the detailing of what is prescribed: a description of the Qur'an, not a part of it." },
    critique: { ar: "اعتُرض بأن 3:7 تذكر قسمين فقط.", en: "Critics note that 3:7 names only two groups." },
    open: { ar: "ما الآيات التي تدخل في هذا القسم بمعيار منضبط؟", en: "Which verses fall in this group by a consistent criterion?" },
    verses: ["10:37", "12:111"],
    works: ["kitab-quran"],
  },
  {
    id: "sab-mathani",
    category: "book-quran",
    term: { ar: "السبع المثاني", en: "The Seven Mathani" },
    match: { root: "ثني", lemmas: ["مَثانِي"] },
    shahrour: {
      ar: "السبع المثاني عنده سبع من فواتح السور (الحروف المقطعة)، وهي قسم من كتاب النبوة معطوف على القرآن في 15:87 فهو غيره.",
      en: "For him the Seven Mathani are seven of the openings of the surahs (the disconnected letters), a part of the book of prophethood that 15:87 joins to the Qur'an by a conjunction, and so distinguishes from it.",
    },
    mainstream: { ar: "السبع المثاني عند الجمهور سورة الفاتحة، وقيل السبع الطوال.", en: "For the majority the Seven Mathani are Surat al-Fatiha; others say the seven long surahs." },
    critique: { ar: "اعتُرض بأن تفسيرها بالفاتحة مرويّ، وبأن العطف قد يكون من عطف العام على الخاص.", en: "Critics note that the reading as al-Fatiha is transmitted, and that the conjunction may join the general to the particular." },
    open: { ar: "هل العطف في 15:87 يقتضي المغايرة؟", en: "Does the conjunction in 15:87 require the two to be different?" },
    verses: ["15:87", "39:23"],
    works: ["kitab-quran"],
  },
  {
    id: "limits",
    category: "limits",
    term: { ar: "نظرية الحدود", en: "Theory of Limits" },
    match: { root: "حدد", lemmas: ["حُدُود"] },
    shahrour: {
      ar: "يرى أن آيات التشريع ترسم حدوداً يتحرك الاجتهاد الإنساني بينها بحسب تغيّر المجتمعات، لا أحكاماً عينية ثابتة. ويصنّفها في حالات: حد أدنى، حد أعلى، حد أدنى وأعلى معاً، حد أدنى وأعلى على نقطة واحدة، حد أعلى يُقترب منه ولا يُلمس، وحد أعلى موجب مع حد أدنى سالب.",
      en: "He holds that the legislative verses draw limits between which human ijtihad moves as societies change, not fixed specific rulings. He classifies them into cases: a lower limit; an upper limit; a lower and an upper limit together; lower and upper limits meeting at one point; an upper limit that is approached but not touched; and a positive upper limit with a negative lower one.",
    },
    mainstream: { ar: "الحدود في الفقه: العقوبات المقدّرة شرعاً، وحدود الله في الآيات: أحكامه التي لا تُتجاوز. والأحكام القطعية ثابتة والاجتهاد في غيرها.", en: "In jurisprudence hudud are the penalties fixed by revelation, and \"the limits of God\" in the verses are His rulings that may not be overstepped. Definitive rulings are fixed; ijtihad applies elsewhere." },
    critique: { ar: "اعتُرض بأن النظرية تخالف دلالة النصوص القطعية والإجماع، وبأنها تستعير مفاهيم رياضية لا يشهد لها اللسان.", en: "Critics object that the theory contradicts definitive texts and consensus, and borrows mathematical notions that the language does not support." },
    open: { ar: "بأي دليل يُعيَّن نوع الحد في آية بعينها؟", en: "By what evidence is the type of limit in a given verse determined?" },
    verses: ["2:187", "2:229", "4:13", "4:14", "65:1"],
    works: ["kitab-quran", "usul-jadida"],
  },
];

/** The six cases of the theory of limits, with the example generally associated with each in his work (unverified against page). */
export const LIMIT_TYPES = ["lower", "upper", "lower_upper", "single_point", "approach", "positive_negative"] as const;
export type LimitType = (typeof LIMIT_TYPES)[number];

export const LIMIT_EXAMPLES: { type: LimitType; label: Bi; topic: Bi; verses: string[] }[] = [
  { type: "lower", label: { ar: "الحد الأدنى", en: "Lower limit" }, topic: { ar: "المحرَّمات من النساء", en: "Women one may not marry" }, verses: ["4:22", "4:23"] },
  { type: "upper", label: { ar: "الحد الأعلى", en: "Upper limit" }, topic: { ar: "عقوبة السرقة", en: "The penalty for theft" }, verses: ["5:38"] },
  { type: "lower_upper", label: { ar: "الحد الأدنى والأعلى معاً", en: "Lower and upper limits together" }, topic: { ar: "أنصبة الإرث", en: "Shares of inheritance" }, verses: ["4:11", "4:12"] },
  { type: "single_point", label: { ar: "الحدان على نقطة واحدة", en: "Lower and upper limits at one point" }, topic: { ar: "عقوبة الزنى", en: "The penalty for zina" }, verses: ["24:2"] },
  { type: "approach", label: { ar: "حد أعلى يُقترب منه ولا يُلمس", en: "An upper limit approached but not touched" }, topic: { ar: "النهي عن قربان الزنى", en: "The prohibition of approaching zina" }, verses: ["17:32"] },
  { type: "positive_negative", label: { ar: "حد أعلى موجب وحد أدنى سالب", en: "A positive upper limit with a negative lower limit" }, topic: { ar: "الربا والزكاة", en: "Riba and zakat" }, verses: ["2:275", "2:276", "3:130", "9:60"] },
];

/** The fixed statement shown whenever no verified passage of his exists for the verse under analysis. */
export const NO_VERIFIED_SOURCE: Bi = {
  ar: "لا يتوفر لدينا نص موثق يثبت أن الدكتور محمد شحرور تناول هذه الآية بهذا التحليل تحديداً. ما يلي تطبيق تحليلي لبعض أدوات منهجه، وليس اقتباساً أو موقفاً منسوباً إليه.",
  en: "No verified source has been identified showing that Muhammad Shahrour analyzed this specific verse in this exact way. The following is an analytical application of selected elements of his methodology, not a direct quotation or an attributed position.",
};

export const SUMMARY_STATUS: Bi = {
  ar: "ملخص تحريري لإطاره المعروف من أعماله المنشورة، غير مطابَق بعدُ على صفحات الكتب، وليس اقتباساً.",
  en: "Editorial summary of his widely known framework from his published works; not yet checked against page references, and not a quotation.",
};

export const getConcept = (id: string) => CONCEPTS.find((c) => c.id === id);

const strip = (s: string) => s.replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[آأإٱ]/g, "ا");

/** Concepts whose term occurs among the given words, plus the limits concept when a verse is one of its examples. */
export function conceptsFor(words: { root: string | null; lemma: string | null }[], verseKeys: string[]): Concept[] {
  const hit = new Set<string>();
  for (const c of CONCEPTS) {
    if (c.verses.some((v) => verseKeys.includes(v))) hit.add(c.id);
    const m = c.match;
    if (!m) continue;
    if (words.some((w) => w.root === m.root && (!m.lemmas || (w.lemma != null && m.lemmas.some((l) => strip(l) === strip(w.lemma!)))))) hit.add(c.id);
  }
  if (limitExampleFor(verseKeys)) hit.add("limits");
  return CONCEPTS.filter((c) => hit.has(c.id));
}

export const limitExampleFor = (verseKeys: string[]) => LIMIT_EXAMPLES.find((e) => e.verses.some((v) => verseKeys.includes(v))) ?? null;
