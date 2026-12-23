import type { L } from "@/lib/l10n";

/**
 * The research record. Rules, enforced by tests/unit/content.test.ts:
 *  - every claim cites at least one source and states its limitations;
 *  - every source says HOW it was checked, and nothing stronger than what was actually checked;
 *  - categories A and B need an empirical source; C and D may not be worded as proven.
 *
 * `checked.level` is deliberately modest:
 *  record   = title, authors, venue and year confirmed against a library, publisher or index record;
 *  abstract = the finding we report was also confirmed in the abstract or an author's own summary;
 *  secondary = the figure we report was confirmed only in a reputable secondary account.
 * No source here has had its full text reviewed yet. That is a human reviewer's job (see /admin).
 */
export type Category = "A" | "B" | "C" | "D";
export type StageId = "registry" | "banners" | "crossing" | "square" | "archive" | "gate" | "vow";

export type Source = {
  id: string;
  title: string;
  authors: string;
  year: string;
  venue: string;
  url: string;
  doi?: string;
  kind: "empirical" | "meta-analysis" | "review" | "reference" | "primary-text";
  checked: { on: string; level: "record" | "abstract" | "secondary" };
};

export type Claim = {
  id: string;
  world: number;
  stage: StageId;
  category: Category;
  statement: L;
  summary: L;
  limits: L;
  link: L;
  sources: string[];
};

export const categories: Record<Category, { name: L; meaning: L }> = {
  A: {
    name: { en: "Established evidence", ar: "دليل علميّ راسخ" },
    meaning: {
      en: "Shown repeatedly, by independent groups, with the size of the effect reasonably known.",
      ar: "ثبت مرارًا على أيدي فرق مستقلّة، وحجم أثره معروف إلى حدّ معقول.",
    },
  },
  B: {
    name: { en: "Strong but evolving", ar: "دليل قويّ قيد التطوّر" },
    meaning: {
      en: "Good studies support it, but its size, its limits or its explanation are still argued over.",
      ar: "تدعمه دراسات جيّدة، غير أنّ حجمه أو حدوده أو تفسيره ما زال موضع نقاش.",
    },
  },
  C: {
    name: { en: "Philosophy and history", ar: "فلسفة وتاريخ" },
    meaning: {
      en: "An argument or a reading of a text. It can be strong or weak, but no experiment settles it.",
      ar: "حُجّة أو قراءة لنصّ. قد تكون قويّة أو ضعيفة، لكنّ التجربة لا تحسمها.",
    },
  },
  D: {
    name: { en: "Open question", ar: "سؤال مفتوح" },
    meaning: {
      en: "Nobody knows yet. We say so instead of choosing an answer for you.",
      ar: "لا أحد يعرف الجواب بعد. نقول ذلك صراحةً بدل أن نختار لك جوابًا.",
    },
  },
};

const on = "2026-12-23";

export const sources: Source[] = [
  { id: "neal2006", title: "Habits—A Repeat Performance", authors: "Neal, D. T., Wood, W., & Quinn, J. M.", year: "2006", venue: "Current Directions in Psychological Science, 15(4)", url: "https://dornsife.usc.edu/wendy-wood/wp-content/uploads/sites/183/2023/10/Neal.Wood_.Quinn_.2006_Habits_a_repeat_performance.pdf", kind: "review", checked: { on, level: "abstract" } },
  { id: "wood2002", title: "Habits in everyday life: Thought, emotion, and action", authors: "Wood, W., Quinn, J. M., & Kashy, D. A.", year: "2002", venue: "Journal of Personality and Social Psychology, 83(6), 1281–1297", url: "https://doi.org/10.1037/0022-3514.83.6.1281", doi: "10.1037/0022-3514.83.6.1281", kind: "empirical", checked: { on, level: "secondary" } },
  { id: "wood2016", title: "Psychology of Habit", authors: "Wood, W., & Rünger, D.", year: "2016", venue: "Annual Review of Psychology, 67, 289–314", url: "https://doi.org/10.1146/annurev-psych-122414-033417", doi: "10.1146/annurev-psych-122414-033417", kind: "review", checked: { on, level: "abstract" } },
  { id: "hardwick2019", title: "Time-dependent competition between goal-directed and habitual response preparation", authors: "Hardwick, R. M., Forrence, A. D., Krakauer, J. W., & Haith, A. M.", year: "2019", venue: "Nature Human Behaviour, 3(12), 1252–1262", url: "https://doi.org/10.1038/s41562-019-0725-0", doi: "10.1038/s41562-019-0725-0", kind: "empirical", checked: { on, level: "abstract" } },
  { id: "lally2010", title: "How are habits formed: Modelling habit formation in the real world", authors: "Lally, P., van Jaarsveld, C. H. M., Potts, H. W. W., & Wardle, J.", year: "2010", venue: "European Journal of Social Psychology, 40(6), 998–1009", url: "https://doi.org/10.1002/ejsp.674", doi: "10.1002/ejsp.674", kind: "empirical", checked: { on, level: "secondary" } },
  { id: "johnson2003", title: "Do Defaults Save Lives?", authors: "Johnson, E. J., & Goldstein, D.", year: "2003", venue: "Science, 302, 1338–1339", url: "https://doi.org/10.1126/science.1091721", doi: "10.1126/science.1091721", kind: "empirical", checked: { on, level: "secondary" } },
  { id: "jachimowicz2019", title: "When and why defaults influence decisions: a meta-analysis of default effects", authors: "Jachimowicz, J. M., Duncan, S., Weber, E. U., & Johnson, E. J.", year: "2019", venue: "Behavioural Public Policy, 3(2), 159–186", url: "https://doi.org/10.1017/bpp.2018.43", doi: "10.1017/bpp.2018.43", kind: "meta-analysis", checked: { on, level: "abstract" } },
  { id: "maier2022", title: "No evidence for nudging after adjusting for publication bias", authors: "Maier, M., Bartoš, F., Stanley, T. D., Shanks, D. R., Harris, A. J. L., & Wagenmakers, E.-J.", year: "2022", venue: "PNAS, 119(31), e2200300119", url: "https://doi.org/10.1073/pnas.2200300119", doi: "10.1073/pnas.2200300119", kind: "meta-analysis", checked: { on, level: "abstract" } },
  { id: "johansson2005", title: "Failure to detect mismatches between intention and outcome in a simple decision task", authors: "Johansson, P., Hall, L., Sikström, S., & Olsson, A.", year: "2005", venue: "Science, 310(5745), 116–119", url: "https://doi.org/10.1126/science.1111709", doi: "10.1126/science.1111709", kind: "empirical", checked: { on, level: "abstract" } },
  { id: "nisbett1977", title: "Telling more than we can know: Verbal reports on mental processes", authors: "Nisbett, R. E., & Wilson, T. D.", year: "1977", venue: "Psychological Review, 84(3), 231–259", url: "https://doi.org/10.1037/0033-295X.84.3.231", doi: "10.1037/0033-295X.84.3.231", kind: "review", checked: { on, level: "secondary" } },
  { id: "asch1956", title: "Studies of independence and conformity: I. A minority of one against a unanimous majority", authors: "Asch, S. E.", year: "1956", venue: "Psychological Monographs, 70(9), 1–70", url: "https://doi.org/10.1037/h0093718", doi: "10.1037/h0093718", kind: "empirical", checked: { on, level: "secondary" } },
  { id: "bond1996", title: "Culture and conformity: A meta-analysis of studies using Asch's (1952b, 1956) line judgment task", authors: "Bond, R., & Smith, P. B.", year: "1996", venue: "Psychological Bulletin, 119(1), 111–137", url: "https://doi.org/10.1037/0033-2909.119.1.111", doi: "10.1037/0033-2909.119.1.111", kind: "meta-analysis", checked: { on, level: "abstract" } },
  { id: "franzen2023", title: "The power of social influence: A replication and extension of the Asch experiment", authors: "Franzen, A., & Mader, S.", year: "2023", venue: "PLOS ONE, 18(11), e0294325", url: "https://doi.org/10.1371/journal.pone.0294325", doi: "10.1371/journal.pone.0294325", kind: "empirical", checked: { on, level: "abstract" } },
  { id: "yaniv2000", title: "Advice Taking in Decision Making: Egocentric Discounting and Reputation Formation", authors: "Yaniv, I., & Kleinberger, E.", year: "2000", venue: "Organizational Behavior and Human Decision Processes, 83(2), 260–281", url: "https://doi.org/10.1006/obhd.2000.2909", doi: "10.1006/obhd.2000.2909", kind: "empirical", checked: { on, level: "abstract" } },
  { id: "boyd2011", title: "The cultural niche: Why social learning is essential for human adaptation", authors: "Boyd, R., Richerson, P. J., & Henrich, J.", year: "2011", venue: "PNAS, 108(Suppl. 2), 10918–10925", url: "https://doi.org/10.1073/pnas.1100290108", doi: "10.1073/pnas.1100290108", kind: "review", checked: { on, level: "abstract" } },
  { id: "gollwitzer2006", title: "Implementation Intentions and Goal Achievement: A Meta-analysis of Effects and Processes", authors: "Gollwitzer, P. M., & Sheeran, P.", year: "2006", venue: "Advances in Experimental Social Psychology, 38, 69–119", url: "https://doi.org/10.1016/S0065-2601(06)38002-1", doi: "10.1016/S0065-2601(06)38002-1", kind: "meta-analysis", checked: { on, level: "abstract" } },
  { id: "dowden", title: "Logical Reasoning, §8.8: Genetic Fallacy", authors: "Dowden, B. H.", year: "n.d.", venue: "LibreTexts (open textbook)", url: "https://human.libretexts.org/Bookshelves/Philosophy/Logic_and_Reasoning/Logical_Reasoning_%28Dowden%29/08%253A_Detecting_Fallacies/8.08%253A_Genetic_Fallacy", kind: "reference", checked: { on, level: "abstract" } },
  { id: "ghazali", title: "Deliverance from Error (al-Munqidh min al-Ḍalāl)", authors: "Abū Ḥāmid al-Ghazālī", year: "c. 1100", venue: "Autobiography; English translations at ghazali.org", url: "https://www.ghazali.org/?p=615", kind: "primary-text", checked: { on, level: "secondary" } },
  { id: "plato", title: "Apology, 38a", authors: "Plato (trans. H. N. Fowler)", year: "4th c. BCE", venue: "Perseus Digital Library, Tufts University", url: "https://www.perseus.tufts.edu/hopper/text?doc=plat.+apol.+38a", kind: "primary-text", checked: { on, level: "secondary" } },
  { id: "sepfreewill", title: "Free Will", authors: "O'Connor, T., & Franklin, C.", year: "2002, rev. 2022", venue: "Stanford Encyclopedia of Philosophy", url: "https://plato.stanford.edu/entries/freewill/", kind: "reference", checked: { on, level: "record" } },
];

export const claims: Claim[] = [
  {
    id: "defaults-work", world: 1, stage: "registry", category: "A",
    statement: { en: "What is already ticked tends to stay ticked.", ar: "ما كان محدّدًا سلفًا يميل إلى أن يبقى كما هو." },
    summary: {
      en: "A meta-analysis pooled 58 studies with 73,675 participants. People chose an option noticeably more often when it was the default (d = 0.68, 95% interval 0.53 to 0.83).",
      ar: "جمع تحليلٌ تلويّ ٥٨ دراسة شملت ٧٣٬٦٧٥ مشاركًا، فوجد أنّ الناس يختارون الخيار أكثر بوضوح حين يكون هو الافتراضيّ (حجم الأثر ٠٫٦٨، ومجال الثقة ٩٥٪ بين ٠٫٥٣ و٠٫٨٣).",
    },
    limits: {
      en: "Results varied widely from study to study, and several found no significant effect. Defaults were weaker in environmental choices and stronger in consumer ones.",
      ar: "تفاوتت النتائج كثيرًا بين الدراسات، ولم يجد بعضها أثرًا معتبرًا. وكان الأثر أضعف في الخيارات البيئيّة وأقوى في الخيارات الاستهلاكيّة.",
    },
    link: { en: "The arrival form came to you with every answer already filled in.", ar: "وصلتك استمارة الدخول وكلّ إجاباتها معبّأة مسبقًا." },
    sources: ["jachimowicz2019", "johnson2003"],
  },
  {
    id: "nudges-disputed", world: 1, stage: "registry", category: "B",
    statement: { en: "How strong small nudges are in general is disputed.", ar: "قوّة «التنبيهات الخفيّة» عمومًا موضع خلاف." },
    summary: {
      en: "A 2022 reanalysis of a large nudge review found severe publication bias: studies that worked were likelier to be printed. After correcting for it, the authors found no evidence of an overall effect.",
      ar: "أعاد باحثون عام ٢٠٢٢ تحليل مراجعة واسعة لأساليب التنبيه، فوجدوا انحيازًا شديدًا في النشر: الدراسات الناجحة أوفر حظًّا في أن تُنشر. وبعد تصحيحه لم يجدوا دليلًا على أثر عامّ.",
    },
    limits: {
      en: "It covers many kinds of nudge lumped together, not defaults alone. A reply in the same journal argues that effects differ greatly between situations.",
      ar: "يشمل التحليل أنواعًا كثيرة من التنبيهات مجتمعة، لا الخيارات الافتراضيّة وحدها. وذهب ردٌّ في المجلّة نفسها إلى أنّ الأثر يتباين كثيرًا باختلاف المواقف.",
    },
    link: { en: "Why we show you a study that weakens our own lesson.", ar: "لماذا نعرض عليك دراسة تُضعف درسنا نفسه." },
    sources: ["maier2022"],
  },
  {
    id: "choice-blindness", world: 1, stage: "banners", category: "B",
    statement: { en: "People often defend a choice they did not make.", ar: "كثيرًا ما يدافع الناس عن اختيار لم يختاروه." },
    summary: {
      en: "120 people chose the more attractive of two faces. Sometimes they were secretly handed the other photo and asked why they had picked it. Most swaps went unnoticed, and people gave reasons for the face they had rejected.",
      ar: "اختار ١٢٠ شخصًا الوجه الأجمل من بين وجهين. وأحيانًا سُلّموا الصورة الأخرى خفيةً وسُئلوا عن سبب اختيارها. مرّ معظم التبديلات دون أن يُلحظ، وقدّم المشاركون أسبابًا لوجهٍ كانوا قد رفضوه.",
    },
    limits: {
      en: "Published accounts put detection between roughly a tenth and a quarter of swaps, depending on what counts as noticing. Quick choices between similar pictures are not the same as life decisions.",
      ar: "تتراوح نسبة الاكتشاف في ما نُشر بين نحو العُشر والربع، بحسب تعريف «الملاحظة». والاختيار السريع بين صورتين متشابهتين ليس كقرارات الحياة.",
    },
    link: { en: "One of the banners you explained was not the one you chose.", ar: "إحدى الرايات التي شرحتَ سبب اختيارها لم تكن هي التي اخترتها." },
    sources: ["johansson2005"],
  },
  {
    id: "introspection-limits", world: 1, stage: "banners", category: "B",
    statement: { en: "Our explanations of ourselves can be sincere and still be guesses.", ar: "قد يكون تفسيرنا لأنفسنا صادقًا، ومع ذلك مجرّد تخمين." },
    summary: {
      en: "An influential 1977 review argued that when people report why they did something, they often rely on plausible theories about causes rather than direct access to them.",
      ar: "ذهبت مراجعة مؤثّرة عام ١٩٧٧ إلى أنّ الناس حين يذكرون سبب فعلهم يستندون غالبًا إلى نظريّات معقولة عن الأسباب، لا إلى اطّلاع مباشر عليها.",
    },
    limits: {
      en: "The strong version is contested. Critics such as Ericsson and Simon argued that some reports, collected carefully, are good data. Self-knowledge is limited, not absent.",
      ar: "الصيغة القويّة من هذا الرأي محلّ جدل. فقد رأى نقّاد مثل إريكسون وسايمون أنّ بعض الإفادات، إذا جُمعت بعناية، بيانات جيّدة. معرفة الذات محدودة لا معدومة.",
    },
    link: { en: "Why a good reason can appear before you have checked it.", ar: "لماذا يحضر السبب المقنع قبل أن تتحقّق منه." },
    sources: ["nisbett1977"],
  },
  {
    id: "habit-prepares-first", world: 1, stage: "crossing", category: "B",
    statement: { en: "A practised response can be ready before your intention is.", ar: "قد تجهز الاستجابة المعتادة قبل أن تجهز نيّتك." },
    summary: {
      en: "In lab experiments, habitual responses were prepared early and then replaced by goal-directed ones. Given time, people did the right thing. Hurried, the old response slipped out.",
      ar: "في تجارب مخبريّة، كانت الاستجابة المعتادة تُجهَّز مبكّرًا ثمّ تحلّ محلّها الاستجابة المقصودة. ومع توفّر الوقت أصاب الناس، ومع العجلة أفلتت الاستجابة القديمة.",
    },
    limits: {
      en: "This is finger-tapping after days of practice, not a portrait of daily life. Your two minutes at the crossing are a taste of the method, not a measurement of you.",
      ar: "هذه نقرات أصابع بعد أيّام من التدريب، لا صورة عن الحياة اليوميّة. ودقيقتاك عند المعبر تذوّق للطريقة، لا قياس لك.",
    },
    link: { en: "The law of the crossing changed, and your hand may not have heard.", ar: "تغيّر قانون المعبر، وربّما لم تسمع يدك بذلك." },
    sources: ["hardwick2019", "wood2016"],
  },
  {
    id: "daily-repetition", world: 1, stage: "crossing", category: "B",
    statement: { en: "A large part of an ordinary day is repetition in familiar places.", ar: "جزء كبير من اليوم العاديّ تكرارٌ في أماكن مألوفة." },
    summary: {
      en: "In diary studies, people wrote down what they were doing at regular moments. About 45% of everyday behaviours tended to be repeated in the same place almost every day.",
      ar: "في دراسات اليوميّات دوّن الناس ما يفعلونه في لحظات منتظمة، فتبيّن أنّ نحو ٤٥٪ من السلوك اليوميّ يميل إلى التكرار في المكان نفسه كلّ يوم تقريبًا.",
    },
    limits: {
      en: "Published figures range from about 41% to 47% depending on the definition. The data are self-reports, many from students. Repeated does not always mean mindless.",
      ar: "تتراوح الأرقام المنشورة بين ٤١٪ و٤٧٪ تقريبًا بحسب التعريف. والبيانات إفادات ذاتيّة، كثير منها لطلّاب. وليس كلّ متكرّر خاليًا من الوعي.",
    },
    link: { en: "The people of the city walk the same circle at the same hour.", ar: "يمشي أهل المدينة الدائرة نفسها في الساعة نفسها." },
    sources: ["neal2006", "wood2002"],
  },
  {
    id: "conformity", world: 1, stage: "square", category: "A",
    statement: { en: "A unanimous group can move people away from what they see.", ar: "يستطيع إجماع المجموعة أن يصرف الناس عمّا تراه أعينهم." },
    summary: {
      en: "Asch asked people to judge lines after a group had answered wrongly on purpose. A 2023 replication with 210 participants found a 33% error rate, matching his original result, and 25% when correct answers were paid.",
      ar: "طلب آش من الناس تقدير أطوال خطوط بعد أن تعمّدت مجموعة الخطأ. ووجد تكرارٌ للتجربة عام ٢٠٢٣ شمل ٢١٠ مشاركين نسبة خطأ بلغت ٣٣٪، مطابقةً لنتيجته الأصليّة، و٢٥٪ حين كوفئت الإجابات الصحيحة.",
    },
    limits: {
      en: "Turn it around: about two thirds of those answers resisted the group. A review of 133 studies in 17 countries found that conformity varies between cultures and has fallen in the United States since the 1950s.",
      ar: "اقلب النتيجة: نحو ثلثي تلك الإجابات قاومت المجموعة. ووجدت مراجعة لـ١٣٣ دراسة في ١٧ بلدًا أنّ المسايرة تختلف بين الثقافات، وأنّها تراجعت في الولايات المتّحدة منذ الخمسينيّات.",
    },
    link: { en: "The crowd in the square gave you a number.", ar: "أعطاك الحشد في الساحة رقمًا." },
    sources: ["franzen2023", "asch1956", "bond1996"],
  },
  {
    id: "advice-discount", world: 1, stage: "square", category: "B",
    statement: { en: "We also make the opposite mistake: ignoring others too much.", ar: "ونقع أيضًا في الخطأ المعاكس: تجاهل الآخرين أكثر ممّا ينبغي." },
    summary: {
      en: "When people receive someone else's estimate, they tend to give it less weight than their own, because they can see their own reasons but not the other person's.",
      ar: "حين يتلقّى الناس تقدير شخص آخر يميلون إلى منحه وزنًا أقلّ من تقديرهم، لأنّهم يرون أسبابهم ولا يرون أسبابه.",
    },
    limits: {
      en: "These were small judgement tasks. How far to trust others depends on who they are, how they know, and whether they reached their views independently.",
      ar: "كانت هذه مهامّ تقدير صغيرة. ومقدار الثقة بالآخرين يتوقّف على من هم، وكيف عرفوا، وهل بلغوا آراءهم مستقلّين بعضهم عن بعض.",
    },
    link: { en: "Moving toward the crowd is not always weakness. Standing still is not always strength.", ar: "ليس الاقتراب من الحشد ضعفًا دائمًا، ولا الثبات قوّةً دائمًا." },
    sources: ["yaniv2000"],
  },
  {
    id: "culture-inherited", world: 1, stage: "archive", category: "B",
    statement: { en: "Inheriting knowledge is how humans survive, not a defect.", ar: "وراثة المعرفة هي طريقة البشر في البقاء، لا عيب فيهم." },
    summary: {
      en: "Boyd, Richerson and Henrich argue that no individual is clever enough to invent what living in most habitats requires. We depend on learning from others.",
      ar: "يرى بويد وريتشرسون وهنريك أنّه لا أحد من الذكاء بحيث يبتكر وحده ما يتطلّبه العيش في معظم البيئات. نحن نعتمد على التعلّم من غيرنا.",
    },
    limits: {
      en: "It is a theoretical synthesis, and how much culture explains compared with individual intelligence is debated. It also does not tell you which inherited belief is right.",
      ar: "هذا تركيب نظريّ، ومقدار ما تفسّره الثقافة مقارنةً بالذكاء الفرديّ محلّ نقاش. وهو لا يخبرك أيّ معتقد موروث هو الصحيح.",
    },
    link: { en: "The archive holds gifts as well as chains.", ar: "في الأرشيف هدايا كما فيه قيود." },
    sources: ["boyd2011"],
  },
  {
    id: "genetic-fallacy", world: 1, stage: "archive", category: "C",
    statement: { en: "Where a belief came from does not settle whether it is true.", ar: "مصدر المعتقد لا يحسم صدقه." },
    summary: {
      en: "Logicians call it the genetic fallacy: rejecting a claim because of its origin when the origin is irrelevant to it. “My parents taught me” proves nothing, for or against.",
      ar: "يسمّيها المناطقة مغالطة الأصل: ردّ القول بسبب منشئه حين لا صلة للمنشأ به. فعبارة «علّمني إيّاه والداي» لا تثبت شيئًا ولا تنفيه.",
    },
    limits: {
      en: "Origins sometimes do matter. Learning that a claim came from someone with no way of knowing it is a fair reason to look again.",
      ar: "للمنشأ وزنه أحيانًا. فمعرفة أنّ القول صدر عمّن لا سبيل له إلى معرفته سبب وجيه لإعادة النظر.",
    },
    link: { en: "Why the archive never tells you to throw anything away.", ar: "لماذا لا يطلب منك الأرشيف أن ترمي شيئًا." },
    sources: ["dowden"],
  },
  {
    id: "ghazali-inheritance", world: 1, stage: "archive", category: "C",
    statement: { en: "The question of inherited belief is centuries old.", ar: "سؤال المعتقد الموروث قديم منذ قرون." },
    summary: {
      en: "In his autobiography, al-Ghazālī notices that children of Christians, Jews and Muslims grow up in their parents' faith. It sets him searching for what he could know beyond imitation of parents and teachers.",
      ar: "يلاحظ الغزاليّ في سيرته «المنقذ من الضلال» أنّ أبناء النصارى واليهود والمسلمين ينشؤون على دين آبائهم، فيدفعه ذلك إلى البحث عمّا يمكنه أن يعرفه وراء تقليد الوالدين والمعلّمين.",
    },
    limits: {
      en: "His search led him back to faith by another road, not away from it. Scholars also note that he did not condemn imitation for everyone.",
      ar: "أعاده بحثه إلى الإيمان من طريق آخر، ولم يبعده عنه. ويشير دارسون إلى أنّه لم يذمّ التقليد في حقّ الجميع.",
    },
    link: { en: "Examining a belief and leaving it are two different things.", ar: "فحص المعتقد شيء، وتركه شيء آخر." },
    sources: ["ghazali"],
  },
  {
    id: "examined-life", world: 1, stage: "gate", category: "C",
    statement: { en: "Socrates claimed that “the unexamined life is not worth living.”", ar: "قال سقراط إنّ الحياة التي لا تُفحص لا تستحقّ أن تُعاش." },
    summary: {
      en: "Plato has him say it at his trial, explaining why he will not buy his life with silence.",
      ar: "ينسبها إليه أفلاطون في محاكمته، وهو يشرح لماذا لا يشتري حياته بالصمت.",
    },
    limits: {
      en: "It is a philosophical claim in a literary work, not a finding. You can fairly answer that many kind, full lives were lived without philosophy.",
      ar: "هذا قول فلسفيّ في عمل أدبيّ، لا نتيجة بحث. ولك أن تردّ بأنّ حيوات كثيرة طيّبة ممتلئة عيشت دون فلسفة.",
    },
    link: { en: "The gate asks what you think of it.", ar: "تسألك البوّابة عن رأيك فيه." },
    sources: ["plato"],
  },
  {
    id: "free-will-open", world: 1, stage: "gate", category: "D",
    statement: { en: "Whether any choice is fully free is unresolved.", ar: "هل من اختيار حرّ تمامًا؟ مسألة لم تُحسم." },
    summary: {
      en: "Philosophers still disagree about what freedom would even require. Nothing you did in this city proves you have free will or that you lack it.",
      ar: "ما زال الفلاسفة مختلفين حتى في ما تقتضيه الحرّيّة أصلًا. ولا شيء ممّا فعلته في هذه المدينة يثبت أنّ لك إرادة حرّة أو ينفيها.",
    },
    limits: {
      en: "Showing that some choices are influenced is not showing that all are determined. World 7 will return to this.",
      ar: "إثبات أنّ بعض الاختيارات متأثّر بغيره ليس إثباتًا لأنّ كلّها محتوم. سيعود العالم السابع إلى هذه المسألة.",
    },
    link: { en: "The question the city cannot answer.", ar: "السؤال الذي لا تجيب عنه المدينة." },
    sources: ["sepfreewill"],
  },
  {
    id: "if-then", world: 1, stage: "vow", category: "A",
    statement: { en: "Deciding when and where makes a goal likelier to happen.", ar: "تحديد متى وأين يجعل تحقّق الهدف أرجح." },
    summary: {
      en: "“If this happens, then I will do that.” Across 94 independent tests, plans of this form improved goal attainment with a medium-to-large effect (d = 0.65).",
      ar: "«إذا حدث كذا فسأفعل كذا». في ٩٤ اختبارًا مستقلًّا حسّنت الخطط بهذه الصيغة بلوغ الأهداف بأثر بين المتوسّط والكبير (حجم الأثر ٠٫٦٥).",
    },
    limits: {
      en: "This is a 2006 figure, and older literatures tend to overestimate. A plan helps with something you already want. It does not create the wanting.",
      ar: "هذا رقم من عام ٢٠٠٦، والأدبيّات الأقدم تميل إلى المبالغة. والخطّة تعين على ما تريده أصلًا، ولا تخلق الرغبة فيه.",
    },
    link: { en: "The shape of the promise you make at the end.", ar: "صيغة العهد الذي تقطعه في الختام." },
    sources: ["gollwitzer2006"],
  },
  {
    id: "no-21-days", world: 1, stage: "vow", category: "B",
    statement: { en: "There is no magic number of days for a habit.", ar: "لا عدد سحريًّا من الأيّام لتكوين عادة." },
    summary: {
      en: "96 volunteers repeated one new behaviour daily for 12 weeks. The typical time to level off was 66 days, but it ran from 18 to a projected 254. Missing one day made little difference.",
      ar: "كرّر ٩٦ متطوّعًا سلوكًا جديدًا واحدًا كلّ يوم مدّة ١٢ أسبوعًا. وكان الزمن المعتاد لبلوغ الاستقرار ٦٦ يومًا، لكنّه تراوح بين ١٨ يومًا و٢٥٤ يومًا متوقّعًا. ولم يُحدث تفويت يوم واحد فرقًا يُذكر.",
    },
    limits: {
      en: "One study. About half of the participants had not reached a habit-level score by the end, and the longest times are extrapolated beyond the data.",
      ar: "دراسة واحدة. ولم يبلغ نحو نصف المشاركين مستوى العادة عند نهايتها، وأطول المدد مستقرأة خارج نطاق البيانات.",
    },
    link: { en: "Seven days will not make a habit. They are enough to notice something.", ar: "سبعة أيّام لا تصنع عادة، لكنّها تكفي لتلاحظ شيئًا." },
    sources: ["lally2010"],
  },
];

export const sourceById = (id: string) => sources.find((s) => s.id === id);
export const claimsFor = (stage: StageId, list: Claim[] = claims) => list.filter((c) => c.stage === stage);
