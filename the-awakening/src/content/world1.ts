import type { L } from "@/lib/l10n";

/** World 1: The Sleeping Human. All narrative text; logic lives in src/engine. */
export const world1 = {
  title: { en: "The Sleeping Human", ar: "الإنسان النائم" },

  intro: [
    { shot: "wide", text: { en: "There is a city where the morning bell has never been late.", ar: "ثمّة مدينة لم يتأخّر جرس صباحها يومًا." } },
    { shot: "street", text: { en: "Its people rise together. They walk the same circle, at the same pace, and they call it a day.", ar: "ينهض أهلها معًا، ويمشون الدائرة نفسها بالخطى نفسها، ويسمّون ذلك يومًا." } },
    { shot: "clock", text: { en: "Nobody remembers who built the clock. Everybody knows what time it is.", ar: "لا أحد يذكر من بنى الساعة. والكلّ يعرف كم الساعة." } },
    { shot: "crowd", text: { en: "No one here is a prisoner. Ask them, and they will tell you they chose this.", ar: "لا سجناء هنا. اسألهم، وسيقولون لك إنّهم اختاروا هذا." } },
    { shot: "arrive", text: { en: "This morning, one person looks up.", ar: "وهذا الصباح، يرفع شخصٌ واحد رأسه." } },
  ] as { shot: string; text: L }[],

  guess: {
    before: { en: "Before you go in: think of yesterday. How much of it did you actually choose?", ar: "قبل أن تدخل: فكّر في أمس. كم اخترتَ منه فعلًا؟" },
    low: { en: "Almost none of it", ar: "لا شيء تقريبًا" },
    high: { en: "Almost all of it", ar: "كلّه تقريبًا" },
    note: { en: "Your honest guess. It will be asked again, and nobody grades it.", ar: "تخمينك الصادق. سنعود لنسألك إيّاه، ولا أحد يقيّمه." },
  },

  arrival: {
    title: { en: "Papers, please", ar: "أوراقك من فضلك" },
    body: { en: "A clerk slides a form across the counter without looking up. “Change whatever you like. Then sign.”", ar: "يدفع إليك الموظّف استمارة دون أن يرفع بصره: «غيّر ما تشاء، ثمّ وقّع»." },
    sign: { en: "Sign and enter", ar: "وقّع وادخل" },
    fields: [
      { id: "lantern", label: { en: "The lantern you will carry", ar: "الفانوس الذي ستحمله" }, options: [{ en: "Amber", ar: "كهرمانيّ" }, { en: "Blue", ar: "أزرق" }] },
      { id: "walk", label: { en: "How you walk the ring", ar: "كيف تمشي في الحلقة" }, options: [{ en: "With the current", ar: "مع التيّار" }, { en: "Against it", ar: "عكسه" }] },
      { id: "weather", label: { en: "The morning you prefer", ar: "الصباح الذي تفضّله" }, options: [{ en: "Mist", ar: "ضباب" }, { en: "Clear air", ar: "صفاء" }] },
      { id: "bell", label: { en: "The hourly bell", ar: "جرس الساعات" }, options: [{ en: "Let it ring", ar: "دعه يرنّ" }, { en: "Keep it quiet", ar: "أسكِته" }] },
    ] as { id: "lantern" | "walk" | "weather" | "bell"; label: L; options: [L, L] }[],
  },

  hub: {
    hint: { en: "Look around. Four places in the city have a light on. A fifth is waiting.", ar: "انظر حولك. في المدينة أربعة أماكن مضاءة، وخامسٌ ينتظر." },
    archiveLocked: { en: "The archive opens after the other four.", ar: "يُفتح الأرشيف بعد زيارة الأماكن الأربعة الأخرى." },
    allDone: { en: "The archive is open. After it, the gate.", ar: "الأرشيف مفتوح، وبعده البوّابة." },
    gateReady: { en: "The gate at the edge of the city is open.", ar: "البوّابة عند طرف المدينة مفتوحة." },
    vowReady: { en: "One thing is left, and it is not in the city.", ar: "بقي شيء واحد، وهو ليس في المدينة." },
    awake: { en: "It is the same city. Walk through it as long as you like.", ar: "إنّها المدينة نفسها. تجوّل فيها ما شئت." },
    look: { en: "Drag to look around", ar: "اسحب لتنظر حولك" },
  },

  places: {
    registry: { en: "The Registry", ar: "السجلّ" },
    banners: { en: "The House of Banners", ar: "بيت الرايات" },
    crossing: { en: "The Crossing", ar: "المعبر" },
    square: { en: "The Square of Windows", ar: "ساحة النوافذ" },
    archive: { en: "The Archive", ar: "الأرشيف" },
    gate: { en: "The Gate", ar: "البوّابة" },
    vow: { en: "Outside", ar: "خارج المدينة" },
  },

  registry: {
    lead: { en: "The clerk has kept your form. This time he looks at you.", ar: "احتفظ الموظّف باستمارتك. وهذه المرّة ينظر إليك." },
    ask: { en: "“Did you choose these?”", ar: "«هل اخترتَ هذه؟»" },
    yes: { en: "Yes, all of them", ar: "نعم، كلّها" },
    some: { en: "Some of them", ar: "بعضها" },
    no: { en: "Not really", ar: "ليس حقًّا" },
    reveal: { en: "Each answer had been filled in before you arrived. A coin was tossed for every line.", ar: "كانت كلّ إجابة معبّأة قبل وصولك، وقد أُلقيت قطعة نقود لكلّ سطر." },
    kept: { en: "You left {kept} of {total} as you found them.", ar: "تركتَ {kept} من {total} كما وجدتها." },
    keptAll: { en: "Perhaps the coin happened to match your taste four times. By luck alone, that happens about once in {odds} tries.", ar: "ربّما وافقت القطعة ذوقك أربع مرّات. يحدث هذا بالمصادفة وحدها نحو مرّة في كلّ {odds} محاولة." },
    keptMost: { en: "If your taste alone had decided, the coin would match it about two times in four. One form is far too little to say anything about you, but notice how it felt to leave a line alone.", ar: "لو كان ذوقك وحده هو الحَكَم لوافقته القطعة مرّتين من أربع تقريبًا. واستمارة واحدة أقلّ بكثير من أن تقول شيئًا عنك، لكن لاحظ كيف كان شعورك وأنت تترك سطرًا على حاله." },
    keptFew: { en: "You changed much of what you were given. That does not make you immune. Perhaps this form simply looked like a test.", ar: "غيّرتَ كثيرًا ممّا أُعطيت. هذا لا يعني أنّك محصّن، فربّما بدت لك هذه الاستمارة اختبارًا." },
    was: { en: "already filled in", ar: "معبّأة مسبقًا" },
    changed: { en: "you changed it", ar: "غيّرتَها" },
    left: { en: "you left it", ar: "تركتَها" },
  },

  banners: {
    lead: { en: "Tall cloths hang from the rafters. “Choose the one you find more beautiful,” says the keeper. “Quickly. The hand knows.”", ar: "أقمشة طويلة تتدلّى من السقف. تقول الحارسة: «اختر الأجمل في عينك. بسرعة، فاليد تعرف»." },
    pick: { en: "Which one is more beautiful to you?", ar: "أيّهما أجمل في عينك؟" },
    explainLead: { en: "The keeper brings back some of the banners you chose.", ar: "تعيد الحارسة بعض الرايات التي اخترتها." },
    lookAt: { en: "Look at them", ar: "انظر إليها" },
    why: { en: "What drew you to this one?", ar: "ما الذي جذبك إلى هذه؟" },
    reasons: [
      { en: "Its balance", ar: "توازنها" },
      { en: "The detail at the centre", ar: "تفاصيل مركزها" },
      { en: "It felt calm", ar: "أحسستُ فيها بالهدوء" },
      { en: "It felt alive", ar: "أحسستُ فيها بالحياة" },
      { en: "I can't say", ar: "لا أدري" },
      { en: "Something is off here", ar: "ثمّة شيء غير صحيح" },
    ] as L[],
    revealMissed: { en: "This is the banner you explained. Beside it is the one you had actually chosen.", ar: "هذه هي الراية التي شرحتَ سببها. وإلى جانبها الراية التي اخترتها فعلًا." },
    revealCaught: { en: "You felt it. The keeper had switched them: the one beside it is what you had actually chosen.", ar: "أحسستَ بذلك. كانت الحارسة قد بدّلتهما، والتي إلى جانبها هي ما اخترته فعلًا." },
    explained: { en: "You explained this one", ar: "شرحتَ هذه" },
    chosen: { en: "You chose this one", ar: "اخترتَ هذه" },
    yourReason: { en: "The reason you gave: “{reason}”", ar: "السبب الذي ذكرته: «{reason}»" },
    honest: { en: "Did you suspect, and say nothing?", ar: "هل شككتَ ولم تقل؟" },
    suspected: { en: "I did suspect", ar: "نعم، شككت" },
    noIdea: { en: "I had no idea", ar: "لم يخطر لي ذلك" },
    debrief: { en: "We deceived you for about a minute, and this is the end of it. Researchers who study this do the same, and must tell people straight afterwards. Nothing else in this world is hidden from you.", ar: "خدعناك نحو دقيقة، وها قد انتهت الخدعة. يفعل ذلك الباحثون في هذا المجال، وعليهم أن يصارحوا المشاركين فورًا. لا شيء آخر في هذا العالم مخفيّ عنك." },
  },

  crossing: {
    lead: { en: "Two lamps, two paths. A sun sends you one way, a moon the other. The crowd does it without thinking. Soon you will too.", ar: "مصباحان وطريقان. الشمس ترسلك إلى جهة، والقمر إلى الأخرى. يفعلها الحشد دون تفكير، وستفعلها مثلهم بعد قليل." },
    how: { en: "Tap the side, or press the left and right arrow keys. Go as fast as you can.", ar: "اضغط على الجهة، أو استخدم سهمَي اليسار واليمين. كن أسرع ما يمكنك." },
    rule1: { en: "Sun: left. Moon: right.", ar: "الشمس: يسار. القمر: يمين." },
    rule2: { en: "Sun: right. Moon: left.", ar: "الشمس: يمين. القمر: يسار." },
    begin: { en: "Step up to the crossing", ar: "تقدّم إلى المعبر" },
    changed: { en: "The law has changed", ar: "تغيّر القانون" },
    changedBody: { en: "By order of the city, from this moment:", ar: "بأمر المدينة، من هذه اللحظة:" },
    go: { en: "Keep walking", ar: "واصل السير" },
    skip: { en: "I can't or don't want to do a timed task", ar: "لا أستطيع أو لا أريد أداء مهمّة موقوتة" },
    left: { en: "Left", ar: "يسار" },
    right: { en: "Right", ar: "يمين" },
    slow: { en: "too slow", ar: "تأخّرت" },
    slipped: { en: "Your hand followed the old law {slips} times out of {n} after the change. Before it, you were wrong {errors} times out of {m}.", ar: "بعد التغيير تبعت يدك القانون القديم {slips} من {n} مرّة. وقبله أخطأتَ {errors} من {m}." },
    slower: { en: "You also took {ms} milliseconds longer to answer, on average. You knew the new rule. Knowing took time that the old answer did not need.", ar: "واستغرقتَ في المتوسّط {ms} ميلي ثانية أكثر لتجيب. كنتَ تعرف القانون الجديد، لكنّ استحضاره احتاج وقتًا لم يحتجه الجواب القديم." },
    clean: { en: "The old law barely pulled at you: {slips} slips out of {n}, and no clear slowing. That happens. Two minutes of practice makes a weak habit, and some people switch easily.", ar: "بالكاد شدّك القانون القديم: {slips} زلّة من {n} دون تباطؤ واضح. هذا وارد، فدقيقتان من التدريب تصنعان عادة ضعيفة، وبعض الناس يتحوّلون بسهولة." },
    skipped: { en: "People who do this task learn a rule for a minute, and then the rule is reversed. Many keep giving the old answer for a few steps although they know the new one, most of all when they hurry.", ar: "يتعلّم من يؤدّي هذه المهمّة قاعدة لمدّة دقيقة، ثمّ تُعكس. فيظلّ كثيرون يعطون الجواب القديم بضع خطوات مع علمهم بالجديد، ولا سيّما حين يستعجلون." },
    fast: { en: "before the change", ar: "قبل التغيير" },
    after: { en: "after the change", ar: "بعد التغيير" },
  },

  square: {
    lead: { en: "Night falls for a moment over one great wall of windows. “How many are lit?” someone asks. Everyone seems to know.", ar: "يهبط الليل لحظةً على جدار هائل من النوافذ. يسأل أحدهم: «كم نافذة مضاءة؟» ويبدو أنّ الجميع يعرفون." },
    ready: { en: "Look at the wall", ar: "انظر إلى الجدار" },
    look: { en: "Look", ar: "انظر" },
    first: { en: "How many windows were lit?", ar: "كم نافذة كانت مضاءة؟" },
    say: { en: "Say it aloud", ar: "قلها بصوت مسموع" },
    crowd: { en: "The people around you agree on {n}.", ar: "يتّفق الناس من حولك على {n}." },
    final: { en: "You said {n}. What is your final answer?", ar: "قلتَ {n}. فما جوابك الأخير؟" },
    confirm: { en: "That is my answer", ar: "هذا جوابي" },
    round: { en: "Wall {i} of {n}", ar: "الجدار {i} من {n}" },
    revealLead: { en: "There was no crowd. Each time, their number was your own number, pushed about 40% up or down by the toss of a coin.", ar: "لم يكن هناك حشد. في كلّ مرّة كان رقمهم هو رقمك أنت، دُفع نحو ٤٠٪ صعودًا أو هبوطًا بقطعة نقود." },
    moved: { en: "On average you moved {pct}% of the way toward them.", ar: "تحرّكتَ في المتوسّط {pct}٪ من المسافة نحوهم." },
    still: { en: "You did not move toward them at all. Was that confidence, or did you suspect the crowd?", ar: "لم تتحرّك نحوهم قطّ. أكانت ثقة، أم أنّك شككتَ في الحشد؟" },
    helped: { en: "By luck, your final answers ended closer to the truth than your first ones.", ar: "ولحسن الحظّ انتهت أجوبتك الأخيرة أقرب إلى الحقيقة من الأولى." },
    hurt: { en: "Your first answers were closer to the truth than your final ones.", ar: "كانت أجوبتك الأولى أقرب إلى الحقيقة من الأخيرة." },
    same: { en: "In the end it made little difference to how right you were.", ar: "وفي النهاية لم يُحدث ذلك فرقًا يُذكر في صوابك." },
    rowTruth: { en: "Lit windows", ar: "النوافذ المضاءة" },
    rowFirst: { en: "Your first answer", ar: "جوابك الأوّل" },
    rowCrowd: { en: "“The crowd”", ar: "«الحشد»" },
    rowFinal: { en: "Your final answer", ar: "جوابك الأخير" },
  },

  archive: {
    lead: { en: "Shelves of voices. Everything anyone ever told you is kept here, and some of it still speaks in your own voice.", ar: "رفوف من الأصوات. كلّ ما قيل لك يومًا محفوظ هنا، وبعضه ما زال يتكلّم بصوتك أنت." },
    pick: { en: "Take down three to five sentences that sound familiar from the inside, whether or not you like them.", ar: "أنزِل من ثلاث إلى خمس جمل تبدو مألوفة من الداخل، أعجبتك أم لم تعجبك." },
    own: { en: "Write one of your own", ar: "اكتب جملة من عندك" },
    ownPlaceholder: { en: "A sentence you grew up with", ar: "جملة نشأتَ عليها" },
    open: { en: "Open them", ar: "افتحها" },
    nextOne: { en: "Next ({i} of {n})", ar: "التالية ({i} من {n})" },
    count: { en: "{n} chosen", ar: "اخترتَ {n}" },
    beliefs: [
      { id: "respect", text: { en: "Success means that others respect you.", ar: "النجاح أن يحترمك الناس." } },
      { id: "strong", text: { en: "Strong people don't show that they are struggling.", ar: "القويّ لا يُظهر ضعفه." } },
      { id: "family", text: { en: "Family comes before what I want.", ar: "العائلة قبل ما أريده لنفسي." } },
      { id: "work", text: { en: "Hard work is always rewarded.", ar: "من جدّ وجد، دائمًا." } },
      { id: "busy", text: { en: "If I am resting, I am falling behind.", ar: "إذا استرحتُ فقد تأخّرت." } },
      { id: "elders", text: { en: "Questioning your elders is disrespect.", ar: "مناقشة الكبار قلّة احترام." } },
      { id: "change", text: { en: "People never really change.", ar: "الطبع يغلب التطبّع." } },
      { id: "no", text: { en: "If I say no, they will think less of me.", ar: "إن قلتُ لا سقطتُ من أعينهم." } },
      { id: "age", text: { en: "By a certain age, you should have your life worked out.", ar: "في سنّ معيّنة يجب أن تكون حياتك قد استقرّت." } },
      { id: "trust", text: { en: "Trust people too easily and you will be hurt.", ar: "من يثق بسهولة يتألّم." } },
    ] as { id: string; text: L }[],
    q1: { en: "Whose voice was it first?", ar: "صوت من كان أوّل مرّة؟" },
    origins: [
      { id: "family", text: { en: "Family", ar: "العائلة" } },
      { id: "school", text: { en: "School", ar: "المدرسة" } },
      { id: "faith", text: { en: "Faith or culture", ar: "الدين أو الثقافة" } },
      { id: "peers", text: { en: "Friends", ar: "الأصدقاء" } },
      { id: "media", text: { en: "Screens and stories", ar: "الشاشات والحكايات" } },
      { id: "life", text: { en: "Something I lived", ar: "شيء عشتُه" } },
      { id: "unknown", text: { en: "I don't know", ar: "لا أعرف" } },
    ] as { id: string; text: L }[],
    q2: { en: "Raised in another home, would you still say it?", ar: "لو نشأتَ في بيت آخر، أكنتَ ستقولها؟" },
    elsewhere: [
      { id: "yes", text: { en: "Probably", ar: "على الأرجح" } },
      { id: "no", text: { en: "Probably not", ar: "على الأرجح لا" } },
      { id: "unsure", text: { en: "Can't tell", ar: "لا أستطيع الجزم" } },
    ] as { id: string; text: L }[],
    q3: { en: "Holding it now, what do you want to do with it?", ar: "وهي بين يديك الآن، ماذا تريد أن تفعل بها؟" },
    verdicts: [
      { id: "keep", text: { en: "Keep it. It is mine now", ar: "أحتفظ بها، فهي لي الآن" } },
      { id: "refine", text: { en: "Keep part of it", ar: "أحتفظ بجزء منها" } },
      { id: "question", text: { en: "Leave it open", ar: "أتركها سؤالًا" } },
      { id: "down", text: { en: "Set it down", ar: "أضعها جانبًا" } },
    ] as { id: string; text: L }[],
    summary: { en: "{inherited} of {n} reached you through someone else. You kept {kept}, whole or in part.", ar: "{inherited} من {n} وصلتك عن طريق غيرك، واحتفظتَ بـ{kept} كلّيًّا أو جزئيًّا." },
    note: { en: "Inherited does not mean false. Your own does not mean true. The difference today is that you looked.", ar: "الموروث لا يعني الباطل، وما هو من عندك لا يعني الحقّ. الفرق اليوم أنّك نظرت." },
    private: { en: "This stays on your device. Skip anything you would rather not answer.", ar: "يبقى هذا على جهازك. تجاوز ما لا تودّ الإجابة عنه." },
  },

  /** The Moment of Realization: one question at a time, always optional. */
  moments: {
    registry: [
      { en: "Which line on the form did you never really look at?", ar: "أيّ سطر في الاستمارة لم تنظر إليه حقًّا؟" },
      { en: "Where in your week has something been filled in for you?", ar: "أين في أسبوعك شيء عُبّئ نيابةً عنك؟" },
    ],
    banners: [
      { en: "What did you notice just before you gave your reason?", ar: "ماذا لاحظتَ قبل أن تذكر السبب بلحظة؟" },
      { en: "How would you tell a real reason from a good story?", ar: "كيف تميّز السبب الحقيقيّ من الحكاية المقنعة؟" },
    ],
    crossing: [
      { en: "Was the slip a choice? If not, whose was it?", ar: "هل كانت الزلّة اختيارًا؟ وإن لم تكن، فلمن هي؟" },
      { en: "Which rule in your life has changed while your hands still follow the old one?", ar: "أيّ قاعدة في حياتك تغيّرت وما زالت يداك تتبعان القديمة؟" },
    ],
    square: [
      { en: "What did you feel when their number was not yours?", ar: "بماذا شعرتَ حين لم يكن رقمهم رقمك؟" },
      { en: "When would it have been wise to follow them?", ar: "متى يكون من الحكمة أن تتبعهم؟" },
    ],
    archive: [
      { en: "Which sentence was hardest to hold at arm's length?", ar: "أيّ جملة كان أصعب عليك أن تنظر إليها من بعيد؟" },
      { en: "Is there one you kept, knowing exactly where it came from?", ar: "هل من جملة احتفظتَ بها وأنت تعرف تمامًا من أين جاءت؟" },
    ],
  } as Record<string, L[]>,

  gate: {
    lead: { en: "The gatekeeper has no sword, only questions. There are two evenings and five riddles.", ar: "ليس لحارس البوّابة سيف، بل أسئلة: أمسيتان وخمسة ألغاز." },
    dilemmas: [
      {
        id: "career",
        scene: { en: "Dinner at your parents' home. Your father mentions, in front of everyone, that you will be taking over the family business. You never said so. Everyone smiles at you.", ar: "عشاء في بيت أهلك. يذكر والدك أمام الجميع أنّك ستتولّى عمل العائلة. أنت لم تقل ذلك قطّ. والجميع يبتسمون لك." },
        options: [
          { text: { en: "Smile back and say nothing.", ar: "أبتسم ولا أقول شيئًا." }, opens: { en: "The evening stays warm. You gain time to think.", ar: "تبقى الأمسية دافئة، وتكسب وقتًا للتفكير." }, costs: { en: "Silence may be heard as a yes, and it grows harder to correct.", ar: "قد يُفهم الصمت موافقةً، ويصعب تصحيحه مع الوقت." } },
          { text: { en: "“I haven't decided that.”", ar: "«لم أقرّر ذلك بعد»." }, opens: { en: "The truth is on the table, small and early.", ar: "الحقيقة على الطاولة، صغيرة وفي وقتها." }, costs: { en: "He may feel corrected in public, on a night he was proud.", ar: "قد يشعر بأنّه صُحّح أمام الناس في ليلة كان فيها فخورًا." } },
          { text: { en: "Wait, then speak to him alone tonight.", ar: "أنتظر، ثمّ أكلّمه على انفراد الليلة." }, opens: { en: "He can listen without an audience, and so can you.", ar: "يستطيع أن يسمعك دون جمهور، وأنت كذلك." }, costs: { en: "The others leave believing it, and tonight may become next month.", ar: "ينصرف الآخرون وهم يصدّقون، وقد تصير الليلة شهرًا." } },
          { text: { en: "Ask yourself whether you want it after all.", ar: "أسأل نفسي: ربّما أريده فعلًا؟" }, opens: { en: "An expected life can also be a chosen one.", ar: "الحياة المتوقّعة منك قد تكون أيضًا حياةً تختارها." }, costs: { en: "It is hard to tell wanting from wanting to please.", ar: "يصعب التفريق بين الرغبة والرغبة في الإرضاء." } },
        ],
      },
      {
        id: "phone",
        scene: { en: "You sit down with someone you love. A lull in the talk. Your phone is already in your hand, and you don't remember reaching for it.", ar: "تجلس مع شخص تحبّه. يهدأ الحديث لحظة، فإذا هاتفك في يدك، ولا تذكر أنّك مددتها إليه." },
        options: [
          { text: { en: "Put it away and say nothing.", ar: "أضعه جانبًا بصمت." }, opens: { en: "You are back in the room.", ar: "عدتَ إلى المكان." }, costs: { en: "The cue is still there. The hand will probably try again.", ar: "ما زال المثير موجودًا، وستحاول اليد مجدّدًا على الأرجح." } },
          { text: { en: "Say it aloud: “I didn't even notice.”", ar: "أقولها: «لم أنتبه حتى»." }, opens: { en: "Something automatic becomes something shared.", ar: "ما كان تلقائيًّا يصبح شيئًا تتشاركانه." }, costs: { en: "It may turn a quiet minute into a talk about phones.", ar: "قد تتحوّل دقيقة هادئة إلى حديث عن الهواتف." } },
          { text: { en: "Check it quickly, since it is already out.", ar: "ألقي نظرة سريعة ما دام في يدي." }, opens: { en: "Perhaps something there really does matter.", ar: "ربّما كان فيه ما يهمّ حقًّا." }, costs: { en: "The habit gets one more repetition, and the other person sees it.", ar: "تنال العادة تكرارًا آخر، ويراه الشخص الجالس معك." } },
          { text: { en: "Next time, leave it in another room.", ar: "في المرّة القادمة أتركه في غرفة أخرى." }, opens: { en: "You change the place instead of fighting the hand.", ar: "تغيّر المكان بدل أن تصارع اليد." }, costs: { en: "Someone who needs you may not reach you.", ar: "قد لا يصل إليك من يحتاجك." } },
        ],
      },
    ] as { id: string; scene: L; options: { text: L; opens: L; costs: L }[] }[],
    opensLabel: { en: "What it may open", ar: "ما قد يفتحه" },
    costsLabel: { en: "What it may cost", ar: "ما قد يكلّفه" },
    dilemmaNote: { en: "There is no right answer here. Was the first one that came to you a decision, or a reflex?", ar: "لا جواب صحيحًا هنا. أكان أوّل ما خطر لك قرارًا أم ردّ فعل؟" },
    quizLead: { en: "Now the riddles. These do have better and worse answers. You are asked what the evidence supports, not what you believe.", ar: "والآن الألغاز. لهذه أجوبة أصوب من غيرها. والسؤال عمّا يدعمه الدليل، لا عمّا تؤمن به." },
    quiz: [
      {
        q: { en: "A friend says: “You only believe in kindness because your mother taught you. So it isn't really true for you.” What is wrong with that?", ar: "يقول لك صديق: «أنت تؤمن باللطف لأنّ أمّك علّمتك إيّاه فقط، فهو ليس حقيقيًّا عندك». ما الخطأ في ذلك؟" },
        options: [
          { text: { en: "Nothing. Inherited beliefs aren't your own.", ar: "لا خطأ. المعتقدات الموروثة ليست لك." }, why: { en: "A belief can be inherited, then examined and kept. Its origin does not settle its worth.", ar: "قد يُورث المعتقد ثمّ يُفحص ويُحتفظ به. ومنشؤه لا يحسم قيمته." } },
          { text: { en: "Where a belief came from doesn't show whether it is worth holding.", ar: "منشأ المعتقد لا يبيّن هل يستحقّ التمسّك به." }, right: true, why: { en: "Yes. Judging a claim only by its source is the genetic fallacy.", ar: "نعم. الحكم على القول من مصدره وحده هو مغالطة الأصل." } },
          { text: { en: "Mothers are usually right.", ar: "الأمّهات على حقّ عادةً." }, why: { en: "Kind, but it is the same mistake in the other direction: still judging by the source.", ar: "لطيف، لكنّه الخطأ نفسه في الاتّجاه المعاكس: حكم من المصدر أيضًا." } },
        ],
      },
      {
        q: { en: "A poster claims: “Science proves you are on autopilot 95% of the time.” What does the evidence in this world let you say?", ar: "يقول ملصق: «أثبت العلم أنّك تعيش بالطيّار الآليّ ٩٥٪ من الوقت». ما الذي يسمح لك دليل هذا العالم بقوله؟" },
        options: [
          { text: { en: "That it is true.", ar: "إنّ ذلك صحيح." }, why: { en: "No study you met here measured that. A precise number for something nobody can measure is a warning sign.", ar: "لم تقِس ذلك أيّ دراسة مررتَ بها هنا. والرقم الدقيق لشيء لا يقيسه أحد علامة تحذير." } },
          { text: { en: "That we are always fully in control.", ar: "إنّنا نتحكّم دائمًا بالكامل." }, why: { en: "The crossing and the diary studies point the other way.", ar: "المعبر ودراسات اليوميّات تشير إلى خلاف ذلك." } },
          { text: { en: "That much daily behaviour is repeated in the same settings, but nobody has a figure for “autopilot”.", ar: "إنّ كثيرًا من السلوك اليوميّ يتكرّر في السياقات نفسها، لكن لا أحد يملك رقمًا لـ«الطيّار الآليّ»." }, right: true, why: { en: "Yes. Diary studies found about 45% repeated in the same place, by self-report. Repetition isn't the same as absence.", ar: "نعم. وجدت دراسات اليوميّات نحو ٤٥٪ من السلوك متكرّرًا في المكان نفسه، بحسب إفادات الناس. والتكرار ليس غيابًا." } },
        ],
      },
      {
        q: { en: "You want to drink more water at work. Which plan does the evidence favour?", ar: "تريد أن تشرب ماءً أكثر في العمل. أيّ خطّة يرجّحها الدليل؟" },
        options: [
          { text: { en: "“I will really try harder this time.”", ar: "«سأبذل جهدًا أكبر هذه المرّة»." }, why: { en: "A strong wish with no moment attached to it. The habit loop has nothing to hold on to.", ar: "رغبة قويّة لا ترتبط بلحظة محدّدة، فلا تجد العادة ما تتعلّق به." } },
          { text: { en: "“When I sit down at my desk, I will fill my glass.”", ar: "«حين أجلس إلى مكتبي سأملأ كوبي»." }, right: true, why: { en: "Yes. It names a cue and an action, the form that 94 tests support.", ar: "نعم. فهي تحدّد إشارةً وفعلًا، وهذه هي الصيغة التي تدعمها ٩٤ تجربة." } },
          { text: { en: "“I will do it for 21 days, and then it will be automatic.”", ar: "«سأفعلها ٢١ يومًا ثمّ تصبح تلقائيّة»." }, why: { en: "There is no magic number. In one study people ranged from 18 days to well past 200.", ar: "لا عدد سحريًّا. في إحدى الدراسات تراوح الناس بين ١٨ يومًا وما يتجاوز ٢٠٠ يوم." } },
        ],
      },
      {
        q: { en: "Ten people who all read the same article tell you the same thing. How much more should you trust it than if one had told you?", ar: "عشرة أشخاص قرؤوا المقال نفسه يخبرونك بالأمر نفسه. كم ينبغي أن تزيد ثقتك به عمّا لو أخبرك به واحد؟" },
        options: [
          { text: { en: "Ten times more.", ar: "عشرة أضعاف." }, why: { en: "They are one source with ten voices.", ar: "إنّهم مصدر واحد بعشرة أصوات." } },
          { text: { en: "Hardly more. They all depend on one source.", ar: "لا تكاد تزيد، فكلّهم يعتمدون على مصدر واحد." }, right: true, why: { en: "Yes. A crowd is informative when its members looked for themselves.", ar: "نعم. الحشد يفيدك حين ينظر كلّ فرد فيه بنفسه." } },
          { text: { en: "Less. Crowds are always wrong.", ar: "تقلّ، فالحشود مخطئة دائمًا." }, why: { en: "Rejecting a crowd on reflex is as automatic as following it. People also undervalue good advice.", ar: "رفض الحشد تلقائيًّا لا يقلّ آليّةً عن اتّباعه. والناس يبخسون النصيحة الجيّدة حقّها أيضًا." } },
        ],
      },
      {
        q: { en: "After everything here, has this city shown that free will is an illusion?", ar: "بعد كلّ ما جرى هنا، هل أثبتت هذه المدينة أنّ الإرادة الحرّة وهم؟" },
        options: [
          { text: { en: "Yes. My choices were predicted by coins and crowds.", ar: "نعم. توقّعت القطع النقديّة والحشود اختياراتي." }, why: { en: "Influenced is not the same as determined. You also resisted, changed and refused things here.", ar: "التأثّر غير الحتميّة. وأنت أيضًا قاومتَ هنا وغيّرتَ ورفضت." } },
          { text: { en: "No. I noticed the tricks, so I am free.", ar: "لا. لاحظتُ الحيل، إذن أنا حرّ." }, why: { en: "Noticing helps, but it does not prove freedom either.", ar: "الملاحظة تعين، لكنّها لا تثبت الحرّيّة أيضًا." } },
          { text: { en: "It can't show that either way. The question is still open.", ar: "لا يمكنها إثبات أيّ منهما. ما زال السؤال مفتوحًا." }, right: true, why: { en: "Yes. These experiments show influence. What freedom would even require is still argued over.", ar: "نعم. هذه التجارب تُظهر التأثّر. أمّا ما تقتضيه الحرّيّة أصلًا فما زال محلّ جدل." } },
        ],
      },
    ] as { q: L; options: { text: L; why: L; right?: boolean }[] }[],
    result: { en: "{right} of {n} matched the evidence on the first try.", ar: "وافق {right} من {n} الدليل من أوّل محاولة." },
    resultNote: { en: "The gate opens either way. The ones you missed are the ones worth rereading.", ar: "تُفتح البوّابة في الحالتين. وما أخطأتَه هو الأجدر بأن تعود إلى قراءته." },
  },

  vow: {
    lead: { en: "The city was a rehearsal. Pick one small experiment to run for seven days in your real one.", ar: "كانت المدينة تمرينًا. اختر تجربة صغيرة واحدة تُجريها سبعة أيّام في مدينتك الحقيقيّة." },
    templates: [
      { id: "default", name: { en: "Undo one default", ar: "ألغِ خيارًا افتراضيًّا واحدًا" }, cue: { en: "I unlock my phone in the morning", ar: "فتحتُ هاتفي صباحًا" }, act: { en: "ask who chose the first thing I see", ar: "أسأل: من اختار أوّل ما أراه؟" } },
      { id: "voice", name: { en: "Catch a borrowed voice", ar: "التقط صوتًا مستعارًا" }, cue: { en: "I hear myself think “I should”", ar: "سمعتُ نفسي أقول «ينبغي»" }, act: { en: "ask whose sentence that is", ar: "أسأل: جملة من هذه؟" } },
      { id: "pause", name: { en: "One breath before yes", ar: "نَفَس واحد قبل «نعم»" }, cue: { en: "someone asks me for something", ar: "طلب منّي أحدهم شيئًا" }, act: { en: "take one breath before I answer", ar: "آخذ نَفَسًا واحدًا قبل أن أجيب" } },
      { id: "route", name: { en: "Walk another ring", ar: "امشِ حلقة أخرى" }, cue: { en: "I leave for somewhere I go often", ar: "خرجتُ إلى مكان أقصده كثيرًا" }, act: { en: "take a way I have never taken", ar: "أسلك طريقًا لم أسلكه من قبل" } },
      { id: "own", name: { en: "Your own experiment", ar: "تجربتك أنت" }, cue: { en: "", ar: "" }, act: { en: "", ar: "" } },
    ] as { id: string; name: L; cue: L; act: L }[],
    ifLabel: { en: "If", ar: "إذا" },
    thenLabel: { en: "then I will", ar: "فسوف" },
    predict: { en: "What do you expect to find? Write it before you start, so that you can be surprised.", ar: "ماذا تتوقّع أن تجد؟ اكتبه قبل أن تبدأ كي تستطيع أن تتفاجأ." },
    start: { en: "Begin the seven days", ar: "ابدأ الأيّام السبعة" },
    later: { en: "Not now", ar: "ليس الآن" },
    journal: { en: "It will wait for you in your journal. A missed day is part of the data.", ar: "ستجدها في دفترك. واليوم الفائت جزء من البيانات." },
  },

  finale: {
    lines: [
      { en: "The bell rings. It is still on time.", ar: "يرنّ الجرس، وما زال في موعده." },
      { en: "Some of them still walk the circle. You can see now that they are not all the same.", ar: "ما زال بعضهم يمشون في الدائرة. ترى الآن أنّهم ليسوا سواء." },
      { en: "Nothing here has changed but the light, and where you are standing.", ar: "لم يتغيّر هنا إلّا الضوء، والموضع الذي تقف فيه." },
    ] as L[],
    again: { en: "The first question again. How much of yesterday did you actually choose?", ar: "السؤال الأوّل من جديد. كم اخترتَ من أمسك فعلًا؟" },
    compare: { en: "You said {before}% when you arrived, and {after}% now.", ar: "قلتَ {before}٪ عند وصولك، و{after}٪ الآن." },
    note: { en: "Neither number is a measurement. The interesting part is whatever moved, or didn't.", ar: "ليس أيّ من الرقمين قياسًا. المهمّ هو ما تحرّك، أو ما لم يتحرّك." },
    end: { en: "You are not awake now. You have noticed that you were asleep, once. That is where it starts.", ar: "لستَ مستيقظًا الآن. لقد لاحظتَ مرّةً أنّك كنتَ نائمًا، ومن هنا تكون البداية." },
  },

  /** Hidden discoveries in the city. Each is true, short, and has no reward but itself. */
  fragments: [
    { id: "stopped", name: { en: "The one who stopped", ar: "الذي توقّف" }, text: { en: "One walker stands still while the ring flows around her. No one bumps into her. They adjust without noticing, which is also a kind of attention.", ar: "ماشيةٌ واحدة واقفة والحلقة تنساب من حولها. لا يصطدم بها أحد. يعدّلون مسارهم دون أن يلاحظوا، وهذا أيضًا نوع من الانتباه." } },
    { id: "handless", name: { en: "The clock without hands", ar: "الساعة بلا عقارب" }, text: { en: "Look closely. The clock has no hands, and it never did. Everyone reads the time from everyone else.", ar: "دقّق النظر. ليس للساعة عقارب، ولم يكن لها يومًا. الجميع يعرفون الوقت من الجميع." } },
    { id: "window", name: { en: "The dark window", ar: "النافذة المعتمة" }, text: { en: "One tower keeps no lights at all. A note on the door says: “Asleep on purpose.” Not everything automatic needs waking. You are not choosing your heartbeat, and that is a mercy.", ar: "برجٌ واحد لا ضوء فيه. وعلى بابه ورقة: «نائمون عن قصد». ليس كلّ ما هو تلقائيّ بحاجة إلى إيقاظ. أنت لا تختار نبضات قلبك، وهذه رحمة." } },
  ] as { id: string; name: L; text: L }[],
};

export type World1Content = typeof world1;
