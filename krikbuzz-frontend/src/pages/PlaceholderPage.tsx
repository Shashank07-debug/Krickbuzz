import { Link } from 'react-router-dom';

interface PlaceholderPageProps {
  title: string;
  detail: string;
}

export function PlaceholderPage({ title, detail }: PlaceholderPageProps) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-center px-4 py-12">
      <p className="font-mono text-[11px] font-semibold tracking-wider text-signal uppercase">
        Krikbuzz Live
      </p>
      <h1 className="mt-1 font-display text-[48px] leading-none font-black text-chalk uppercase">
        {title}
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">{detail}</p>
      <Link
        to="/match/demo"
        className="pressable mt-6 inline-flex min-h-[44px] w-fit items-center justify-center rounded-sm bg-signal px-4 font-mono text-[12px] font-bold tracking-wider text-pitch uppercase"
      >
        Back to match
      </Link>
    </main>
  );
}
