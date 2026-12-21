import { getTranslations, setRequestLocale } from "next-intl/server";
import { RootQuiz } from "@/components/learn/RootQuiz";
import { Card, Container, buttonClass, inputClass } from "@/components/ui";
import { buildRootQuiz } from "@/lib/learn/quiz";
import { getSurahs } from "@/lib/quran/data";

type Props = PageProps<"/[locale]/learn">;

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "learn" });
  return { title: t("title") };
}

const toInt = (v: string | string[] | undefined, fallback: number, max: number) => {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : fallback;
};

export default async function LearnPage({ params, searchParams }: Props) {
  const { locale: loc } = await params;
  setRequestLocale(loc);
  const locale = loc as "ar" | "en";
  const t = await getTranslations("learn");
  const sp = await searchParams;
  const surah = Math.max(1, toInt(sp.surah, 96, 114));
  const seed = toInt(sp.seed, 1, 2_000_000_000);
  const surahs = await getSurahs();
  const quiz = await buildRootQuiz(surah, seed);

  return (
    <Container className="py-10">
      <h1 className="font-display text-3xl text-emerald-950">{t("title")}</h1>
      <p className="mt-2 max-w-3xl text-ink-soft">{t("lead")}</p>

      <form method="get" className="mt-6 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block text-ink-soft">{t("chooseSurah")}</span>
          <select name="surah" defaultValue={surah} className={inputClass}>
            {surahs.map((s) => (
              <option key={s.number} value={s.number}>
                {s.number}. {locale === "ar" ? s.nameAr : s.transliteration}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={buttonClass}>{t("start")}</button>
      </form>

      {quiz ? (
        <Card className="mt-8">
          <h2 className="font-display text-xl text-emerald-900">{t("rootQuizTitle")}</h2>
          {/* key: a new surah/seed is a new quiz, so client state resets. Answers are NOT passed. */}
          <RootQuiz key={`${surah}-${seed}`} surah={surah} seed={seed} questions={quiz.questions} />
        </Card>
      ) : null}
    </Container>
  );
}
