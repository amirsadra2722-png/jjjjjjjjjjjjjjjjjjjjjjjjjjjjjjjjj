import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { MeetBrandLogo } from './MeetIcons.tsx';

interface PostCallScreenProps {
  roomId: string;
  leaveReason: 'left' | 'removed' | 'ended';
  endedByName?: string;
  onRejoin: () => void;
  onReturnHome: () => void;
}

export const PostCallScreen: React.FC<PostCallScreenProps> = ({
  roomId,
  leaveReason,
  endedByName,
  onRejoin,
  onReturnHome,
}) => {
  const [rating, setRating] = useState<number>(0);

  const heading =
    leaveReason === 'ended'
      ? `کلاس توسط ${endedByName || 'میزبان'} به پایان رسید`
      : leaveReason === 'removed'
        ? 'شما توسط میزبان از کلاس خارج شدید'
        : 'از کلاس خارج شدید';

  return (
    <div className="min-h-[100dvh] bg-white text-[#202124] flex flex-col pb-[env(safe-area-inset-bottom)]">
      <header className="px-4 sm:px-6 py-4 flex items-center gap-3">
        <MeetBrandLogo className="w-8 h-8" />
        <span className="text-xl font-medium text-[#5f6368]">کلاس مجازی</span>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 pb-16 text-center">
        <h1 className="text-[24px] sm:text-[34px] font-normal text-[#202124] mb-3">{heading}</h1>
        <p dir="ltr" className="text-sm font-mono-code text-[#5f6368] mb-7">
          {roomId}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 mb-10">
          {leaveReason === 'left' && (
            <button
              type="button"
              onClick={onRejoin}
              className="min-h-[44px] px-6 rounded-xl border border-[#dadce0] hover:bg-[#f1f3f4] text-[#1a73e8] font-medium text-sm transition-colors"
            >
              بازگشت به کلاس
            </button>
          )}
          <button
            type="button"
            onClick={onReturnHome}
            className="min-h-[44px] px-6 rounded-xl bg-[#1a73e8] hover:bg-[#1557b0] text-white font-medium text-sm shadow-sm transition-colors"
          >
            بازگشت به صفحه اصلی
          </button>
        </div>

        <div className="w-full max-w-sm rounded-2xl border border-[#dadce0] p-5 bg-[#f8f9fa]">
          <p className="text-sm font-medium text-[#202124] mb-3">
            کیفیت صدا و تصویر در این جلسه چطور بود؟
          </p>
          <div className="flex items-center justify-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                aria-label={`امتیاز ${star} از ۵`}
                onClick={() => setRating(star)}
                className="w-11 h-11 rounded-full hover:bg-white flex items-center justify-center transition-colors"
              >
                <Star
                  className={`w-6 h-6 ${
                    star <= rating ? 'fill-[#fbbc04] text-[#fbbc04]' : 'text-[#80868b]'
                  }`}
                />
              </button>
            ))}
          </div>
          {rating > 0 && (
            <p className="mt-3 text-xs text-[#188038]">
              ممنون از بازخورد شما! نظر شما با موفقیت ثبت شد.
            </p>
          )}
        </div>
      </main>
    </div>
  );
};
