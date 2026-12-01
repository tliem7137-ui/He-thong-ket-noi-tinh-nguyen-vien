import { useEffect, useRef, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { stories } from '../../data/stories';

const StoryDialog = ({ story, onClose }) => {
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);

  useEffect(() => {
    dialogRef.current.showModal();
    const { style } = document.documentElement;
    const previousOverflow = style.overflow;
    style.overflow = 'hidden';
    closeButtonRef.current.focus({ preventScroll: true });
    return () => {
      style.overflow = previousOverflow;
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="story-dialog-title"
      onClose={onClose}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl overflow-hidden rounded-2xl bg-white p-0 shadow-xl backdrop:bg-[#0d1f16]/65 backdrop:backdrop-blur-xs"
    >
      <article className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain">
        <div className="sticky top-0 z-10 flex justify-end border-b border-[#0d530e]/10 bg-white px-4 py-2 sm:px-6">
          <form method="dialog">
            <button
              ref={closeButtonRef}
              type="submit"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-2 text-sm font-bold text-[#0d530e] hover:bg-[#e8f2ed]"
            >
              <X size={16} aria-hidden="true" />
              Đóng
            </button>
          </form>
        </div>
        <div className="p-5 sm:p-8">
          <header>
            <p className="mb-2 text-sm font-bold text-[#437b62]">{story.category}</p>
            <h2 id="story-dialog-title" className="text-2xl leading-tight font-extrabold tracking-tight text-[#1f2d20] sm:text-4xl">
              {story.title}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#5a6b5c]">{story.summary}</p>
          </header>
          <figure className="mt-5 sm:mt-6">
            <img
              src={`/stories/${story.image}`}
              alt={story.imageAlt}
              className="aspect-[3/2] w-full rounded-xl bg-[#e8f2ed] object-cover sm:aspect-[2/1]"
            />
            <figcaption className="mt-2 text-right text-xs text-[#5a6b5c]">
              Ảnh minh họa ·{' '}
              <a href={story.photoUrl} className="text-[#0d530e] underline underline-offset-2">
                {story.photographer} / Pexels
              </a>
            </figcaption>
          </figure>
          <div className="mt-5 space-y-4 text-base leading-[1.85] text-[#26392a] sm:mt-6">
            {story.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            <p className="border-t border-[#0d530e]/10 pt-4 text-sm text-[#5a6b5c]">Câu chuyện minh họa.</p>
          </div>
        </div>
      </article>
    </dialog>
  );
};

export const StoriesGuest = () => {
  const [selectedStory, setSelectedStory] = useState(null);

  return (
    <section
      id="stories-section"
      aria-labelledby="stories-heading"
      className="vv-section-mint scroll-mt-28 border-y border-[#0d530e]/8 py-14 sm:py-20 lg:scroll-mt-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <header className="mb-8 text-center sm:mb-10">
          <h2 id="stories-heading" className="text-3xl font-semibold tracking-tight text-[#0d530e] sm:text-4xl">
            Câu chuyện
          </h2>
          <div className="vv-gold-underline mx-auto mt-3.5 mb-3 h-[3px] w-14 rounded-full" aria-hidden="true" />
          <p className="mx-auto max-w-xl text-sm leading-relaxed text-[#5a6b5c]">
            Những câu chuyện minh họa về người dành thời gian và công sức cho cộng đồng.
          </p>
        </header>

        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {stories.map((story) => (
            <li
              key={story.slug}
              className="vv-card group relative flex flex-col overflow-hidden transition-shadow hover:shadow-md focus-within:ring-2 focus-within:ring-[#0d530e]"
            >
              <div className="aspect-[3/2] overflow-hidden bg-[#e8f2ed]">
                <img
                  src={`/stories/${story.image}`}
                  alt={story.imageAlt}
                  loading="lazy"
                  className="h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.03]"
                />
              </div>
              <div className="flex flex-1 flex-col p-5 sm:p-6">
                <p className="text-xs font-bold text-[#437b62]">{story.category}</p>
                <h3 className="mt-2 text-xl leading-snug font-extrabold text-[#1f2d20] group-hover:text-[#0d530e]">
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setSelectedStory(story)}
                    className="cursor-pointer text-left after:absolute after:inset-0 focus-visible:outline-none"
                  >
                    {story.title}
                  </button>
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#5a6b5c]">{story.summary}</p>
                <span aria-hidden="true" className="mt-auto inline-flex items-center gap-2 pt-5 text-sm font-bold text-[#0d530e]">
                  Đọc câu chuyện <ArrowRight size={16} />
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>
      {selectedStory && <StoryDialog story={selectedStory} onClose={() => setSelectedStory(null)} />}
    </section>
  );
};
