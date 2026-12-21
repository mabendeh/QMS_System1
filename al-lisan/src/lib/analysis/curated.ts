/**
 * Editorially curated analyses. Each statement is tagged with an evidence category and
 * its sources. Morphological facts (root, form, POS) are NOT duplicated here — they come
 * from the corpus at render time, so the curated layer can never contradict them silently.
 *
 * STATUS: the worked example below is an editorial draft ("draft-needs-review"). It
 * paraphrases classical works and quotes none of them. Before publication, a qualified
 * reviewer must check each sourced claim against a printed edition and record the
 * edition/page in the database (`scholarly_opinions.citation`).
 */
import type { Term } from "@/lib/quran/morphology";

export type EvidenceCategory =
  | "quran"
  | "linguistic"
  | "grammar"
  | "classical-tafsir"
  | "contemporary"
  | "reflection"
  | "psychology"
  | "science"
  | "hypothesis";

export type Claim = {
  category: EvidenceCategory;
  text: Term;
  sources: string[]; // ids from lib/sources/registry.ts
  /** Present when scholars disagree or the point is uncertain. */
  uncertainty?: Term;
};

export type CuratedWord = {
  word: number;
  irab: Term; // grammatical parsing (الإعراب)
  lexical: Claim[]; // dictionary meaning of the root
  contextual: Claim[]; // meaning in this verse
  notes?: Claim[];
};

export type CuratedVerse = {
  key: string;
  status: "draft-needs-review" | "reviewed";
  reviewedBy?: string;
  summary: Term;
  context: Claim[];
  words: CuratedWord[];
  reflection: Term[];
};

const t = (ar: string, en: string): Term => ({ ar, en });

export const CURATED: Record<string, CuratedVerse> = {
  "96:1": {
    key: "96:1",
    status: "draft-needs-review",
    summary: t(
      "أمرٌ بالقراءة مقرونٌ باسم الربّ الموصوف بالخلق؛ تجمع الآية بين فعل المعرفة (اقرأ) ومرجعيتها (باسم ربك) ومصدر الوجود (الذي خلق).",
      "A command to read/recite joined to the name of the Lord described as the One who created. The verse links an act of knowing (iqraʾ) with its reference point (bi-smi rabbika) and the source of existence (alladhī khalaq).",
    ),
    context: [
      {
        category: "classical-tafsir",
        text: t(
          "تذكر كتب التفسير والحديث أن الآيات الأولى من سورة العلق (١–٥) هي أول ما نزل من القرآن، استناداً إلى حديث عائشة في بدء الوحي.",
          "Tafsir and hadith literature report that the opening verses of Al-ʿAlaq (1–5) were the first revealed, based on ʿĀʾisha's report on the beginning of revelation.",
        ),
        sources: ["bukhari-bad-al-wahy", "tabari-jami", "ibn-ashur-tahrir"],
        uncertainty: t(
          "هذا هو القول المشهور، وقد نُقلت أقوال أخرى في أول ما نزل (مثل سورة المدثر)، وتناقشها كتب علوم القرآن.",
          "This is the prevailing view; other reports about the first revelation (e.g. Al-Muddaththir) exist and are discussed in the Quranic sciences literature.",
        ),
      },
      {
        category: "quran",
        text: t(
          "يتكرر الأمر «اقرأ» في الآية ٣، ويتكرر ذكر «الرب» و«الخلق» و«العلم» في الآيات ١–٥، مما يجعل هذه الآيات وحدة متماسكة.",
          "The command iqraʾ recurs in verse 3, and 'Lord', 'creating' and 'teaching/knowledge' recur across verses 1–5, making them a cohesive unit.",
        ),
        sources: ["qac-morphology-0.4"],
      },
    ],
    words: [
      {
        word: 1,
        irab: t(
          "فعل أمر مبني على السكون، والفاعل ضمير مستتر وجوباً تقديره «أنت».",
          "Imperative verb, indeclinable (mabnī) on sukūn; its subject is an implied pronoun 'you' (anta).",
        ),
        lexical: [
          {
            category: "linguistic",
            text: t(
              "يذكر ابن فارس أن مادة (ق ر ي) — ومنها المهموز (قرأ) — تدل في أصلها على الجمع والضمّ، ويربط بها تسمية «القرآن» لجمعه.",
              "Ibn Fāris relates the q-r-y material — including the hamzated qaraʾa — to the core sense of gathering and joining, and links the name 'Qurʾān' to that sense.",
            ),
            sources: ["ibn-faris-maqayis"],
            uncertainty: t(
              "هذا تحليل للأصل المعجمي، ولا يعني أن كل استعمال سياقي للفعل يحمل معنى «الجمع».",
              "This is an analysis of the lexical root; it does not mean every contextual use of the verb carries the sense of 'gathering'.",
            ),
          },
        ],
        contextual: [
          {
            category: "classical-tafsir",
            text: t(
              "يفسّر أكثر المفسرين الأمر هنا بالقراءة والتلاوة لما يوحى إليه.",
              "Most exegetes explain the command here as reading/reciting what is being revealed.",
            ),
            sources: ["tabari-jami", "zamakhshari-kashshaf"],
          },
        ],
      },
      {
        word: 2,
        irab: t(
          "الباء حرف جر، و«اسمِ» اسم مجرور بالباء وعلامة جره الكسرة، وهو مضاف. والجار والمجرور متعلق بمحذوف حال (أي: مفتتحاً باسم ربك)، وقيل: متعلق بـ«اقرأ».",
          "Bi- is a preposition; ismi is genitive, governed by it, and is the first term of an iḍāfa. The prepositional phrase is attached to an implied circumstantial (ḥāl) — 'beginning with the name of your Lord' — or, on another view, directly to iqraʾ.",
        ),
        lexical: [
          {
            category: "grammar",
            text: t(
              "اختلف النحويون في اشتقاق «الاسم»: فالبصريون على أنه من «السُّموّ» (العلوّ)، والكوفيون على أنه من «الوَسْم» (العلامة). والمدونة تتبع القول البصري (ج: س م و).",
              "Grammarians disagreed on the derivation of ism: the Basrans derive it from sumuww (elevation), the Kufans from wasm (mark). The corpus follows the Basran view (root s-m-w).",
            ),
            sources: ["ibn-anbari-insaf", "qac-morphology-0.4"],
            uncertainty: t(
              "مثال واضح على أن تحديد الجذر قد يكون موضع خلاف علمي.",
              "A clear example that assigning a root can itself be a matter of scholarly disagreement.",
            ),
          },
        ],
        contextual: [
          {
            category: "classical-tafsir",
            text: t(
              "ذكر الزمخشري أن الجار والمجرور في موضع الحال، أي اقرأ مبتدئاً باسم ربك؛ وذكر غيره معاني أخرى للباء كالاستعانة أو المصاحبة.",
              "Al-Zamakhsharī takes the phrase as circumstantial — 'read, beginning with the name of your Lord'; others give the bāʾ other senses, such as seeking help (istiʿāna) or accompaniment.",
            ),
            sources: ["zamakhshari-kashshaf", "ibn-ashur-tahrir"],
          },
        ],
      },
      {
        word: 3,
        irab: t(
          "«ربِّ» مضاف إليه مجرور وعلامة جره الكسرة، وهو مضاف، والكاف ضمير متصل مبني على الفتح في محل جر مضاف إليه.",
          "Rabbi is genitive as the second term of the iḍāfa and is itself annexed; the suffix -ka is an attached pronoun, indeclinable on fatḥa, in the genitive position.",
        ),
        lexical: [
          {
            category: "linguistic",
            text: t(
              "يذكر ابن فارس لمادة (ر ب ب) أصولاً، أولها إصلاح الشيء والقيام عليه، ومنه «الربّ» بمعنى المالك والمصلح والقائم على الشيء.",
              "Ibn Fāris lists several core senses for r-b-b, the first being setting a thing right and tending to it; hence rabb as owner, nurturer and the one who maintains a thing.",
            ),
            sources: ["ibn-faris-maqayis"],
          },
        ],
        contextual: [
          {
            category: "reflection",
            text: t(
              "إضافة «الرب» إلى ضمير المخاطب (ربّك) تجعل الخطاب شخصياً مباشراً.",
              "Annexing 'Lord' to the second-person pronoun (rabbika — 'your Lord') makes the address personal and direct.",
            ),
            sources: [],
          },
        ],
      },
      {
        word: 4,
        irab: t(
          "اسم موصول مبني على السكون في محل جر صفة (نعت) لـ«ربّ».",
          "Relative pronoun, indeclinable on sukūn, in the genitive position as an adjective (naʿt) of rabb.",
        ),
        lexical: [],
        contextual: [
          {
            category: "grammar",
            text: t(
              "الاسم الموصول يعرّف «الرب» بصلته (خلق)، فيصفه بالفعل الذي صدر عنه.",
              "The relative pronoun defines 'Lord' through its relative clause (khalaq), describing Him by the act that issued from Him.",
            ),
            sources: [],
          },
        ],
      },
      {
        word: 5,
        irab: t(
          "فعل ماض مبني على الفتح، والفاعل ضمير مستتر جوازاً تقديره «هو» يعود على «ربك». وجملة «خلق» صلة الموصول لا محل لها من الإعراب.",
          "Perfect verb, indeclinable on fatḥa; its subject is an implied pronoun 'he' referring to 'your Lord'. The clause khalaq is the relative clause (ṣila) and has no grammatical position.",
        ),
        lexical: [
          {
            category: "linguistic",
            text: t(
              "يذكر ابن فارس لمادة (خ ل ق) أصلين: تقدير الشيء، وملاسة الشيء (النعومة).",
              "Ibn Fāris gives two core senses for kh-l-q: determining the measure of a thing, and smoothness.",
            ),
            sources: ["ibn-faris-maqayis"],
          },
        ],
        contextual: [
          {
            category: "classical-tafsir",
            text: t(
              "لم يُذكر مفعول «خلق» في هذه الآية، ويرى بعض المفسرين أن الحذف يفيد العموم (خلق كل شيء)، ثم خُصّ الإنسان بالذكر في الآية التالية.",
              "No object of khalaq is stated in this verse. Some exegetes see the omission as indicating generality (He created everything), with the human being then singled out in the next verse.",
            ),
            sources: ["zamakhshari-kashshaf", "ibn-ashur-tahrir"],
            uncertainty: t(
              "دلالة الحذف تفسيرٌ بلاغي وليست حكماً نحوياً قطعياً.",
              "The significance of the omission is a rhetorical interpretation, not a definitive grammatical rule.",
            ),
          },
        ],
      },
    ],
    reflection: [
      t(
        "ما الفرق بين أن تقرأ لنفسك، وأن تقرأ «باسم ربك»؟ كيف يغيّر ذلك نيتك وطريقة فهمك؟",
        "What is the difference between reading for yourself and reading 'in the name of your Lord'? How might that change your intention and the way you understand?",
      ),
      t(
        "لماذا قد يكون أول أمر في الوحي — بحسب المشهور — مرتبطاً بالقراءة والمعرفة؟",
        "Why might the first command of revelation — on the prevailing view — concern reading and knowledge?",
      ),
      t(
        "تتبّع الجذر (ع ل م) في الآيات ٤–٥: ما العلاقة التي تراها بين القراءة والقلم والتعليم؟",
        "Trace the root ʿ-l-m through verses 4–5: what relationship do you see between reading, the pen and teaching?",
      ),
    ],
  },
};

export const getCurated = (key: string): CuratedVerse | undefined => CURATED[key];
