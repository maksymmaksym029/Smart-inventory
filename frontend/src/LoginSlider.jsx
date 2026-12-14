import { useEffect, useState } from 'react';
import { useI18n } from './i18n/index.jsx';

// Slajdy używają jednego zdjęcia z różnym kadrem (origin + scale).
// Aby dodać własne zdjęcia: wrzuć pliki do frontend/public/login/ i wpisz ścieżki w src poniżej.
const SLIDES = [
  { src: '/login/slide.jpg', origin: '50% 50%', scale: 1.05, key: 'slide1' },
  { src: '/login/slide.jpg', origin: '62% 48%', scale: 1.9, key: 'slide2' },
  { src: '/login/slide.jpg', origin: '14% 72%', scale: 1.9, key: 'slide3' },
];

export default function LoginSlider() {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return undefined;
    const timer = setInterval(() => setIndex((i) => (i + 1) % SLIDES.length), 5500);
    return () => clearInterval(timer);
  }, [paused]);

  return (
    <div
      className="relative h-full min-h-[18rem] overflow-hidden"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      role="region"
      aria-roledescription="carousel"
      aria-label={t('login.sliderLabel')}
    >
      <div
        className="flex h-full transition-transform duration-1000 ease-in-out"
        style={{ width: `${SLIDES.length * 100}%`, transform: `translateX(-${(index * 100) / SLIDES.length}%)` }}
      >
        {SLIDES.map((s, i) => (
          <div key={s.key} className="relative h-full overflow-hidden" style={{ width: `${100 / SLIDES.length}%` }} aria-hidden={i !== index}>
            <img
              src={s.src}
              alt=""
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-[6000ms] ease-out"
              style={{ transformOrigin: s.origin, transform: `scale(${i === index ? s.scale : 1})` }}
            />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(10,16,30,.15)_0%,rgba(10,16,30,.35)_45%,rgba(10,16,30,.92)_100%)]" />
            <div className="absolute inset-x-0 bottom-0 p-8 pb-16 text-white md:p-12 md:pb-20">
              <h2 className="max-w-md text-2xl font-bold leading-tight md:text-3xl">{t(`login.${s.key}.title`)}</h2>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-[#E8EEFB] md:text-[15px]">{t(`login.${s.key}.text`)}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="absolute inset-x-0 bottom-6 flex justify-center gap-2 md:justify-start md:px-12">
        {SLIDES.map((s, i) => (
          <button
            key={s.key}
            type="button"
            aria-label={`${i + 1} / ${SLIDES.length}`}
            aria-current={i === index}
            onClick={() => setIndex(i)}
            className={`h-2 rounded-full transition-all ${i === index ? 'w-8 bg-white' : 'w-2 bg-white/50 hover:bg-white/80'}`}
          />
        ))}
      </div>
    </div>
  );
}
