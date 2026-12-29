import React from 'react';
import { Check, Languages } from 'lucide-react';
import { t } from '../core/i18n';
import { LocaleCode } from '../core/types';

interface LanguagePickerScreenProps {
  currentLocale: LocaleCode;
  onChoose: (locale: LocaleCode) => void;
}

const OPTIONS: { locale: LocaleCode; code: string; native: string }[] = [
  { locale: 'en-US', code: 'EN', native: 'English (US)' },
  { locale: 'id-ID', code: 'ID', native: 'Bahasa Indonesia' },
];

export const LanguagePickerScreen: React.FC<LanguagePickerScreenProps> = ({ currentLocale, onChoose }) => (
  <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1A1238]/58 p-4 backdrop-blur-[2px]">
    <section
      aria-labelledby="language-picker-title"
      aria-describedby="language-picker-description"
      className="fx-modal-spring w-full max-w-[430px] rounded-[30px] border-[3px] border-[#FFF9E8] bg-[#FFF8E8] p-5 text-center shadow-[0_18px_60px_rgba(20,14,54,0.42)] sm:p-7"
    >
      <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#FFFDF4] bg-gradient-to-br from-[#8FE0BE] to-[#55B991] text-white shadow-[0_5px_0_#267E61]">
        <Languages className="h-7 w-7" strokeWidth={2.5} />
      </div>
      <p className="mb-1 text-[10px] font-extrabold tracking-[0.18em] text-[#927D5D]">PEEKAMIND</p>
      <h1 id="language-picker-title" className="font-display text-2xl font-bold text-[#30245B] sm:text-[28px]">
        {t(currentLocale, 'language.choose_title')}
      </h1>
      <p id="language-picker-description" className="mx-auto mt-2 max-w-[310px] text-sm font-semibold leading-relaxed text-[#6A578D]">
        {t(currentLocale, 'language.choose_body')}
      </p>

      <div className="mt-5 grid gap-3">
        {OPTIONS.map((option) => {
          const selected = currentLocale === option.locale;
          return (
            <button
              key={option.locale}
              type="button"
              aria-pressed={selected}
              onClick={() => onChoose(option.locale)}
              className={`group flex min-h-[76px] items-center gap-3 rounded-2xl border-[2.5px] px-4 py-3 text-left transition-transform hover:-translate-y-0.5 active:translate-y-0 ${
                selected
                  ? 'border-[#218448] bg-[#E4F8E8] shadow-[0_4px_0_#218448]'
                  : 'border-[#D7C49D] bg-[#FFFDF6] shadow-[0_4px_0_#B58C45] hover:bg-white'
              }`}
            >
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl font-display text-sm font-bold text-white shadow-inner ${selected ? 'bg-[#36B368]' : 'bg-[#8067C9]'}`}>
                {option.code}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-base font-bold text-[#30245B]">{option.native}</span>
                <span className="mt-0.5 block text-xs font-semibold text-[#75658F]">
                  {t(currentLocale, option.locale === 'en-US' ? 'language.english_subtitle' : 'language.indonesian_subtitle')}
                </span>
              </span>
              {selected && <Check className="h-5 w-5 shrink-0 text-[#218448]" strokeWidth={3} />}
            </button>
          );
        })}
      </div>
      <p className="mt-5 text-[11px] font-semibold text-[#8B7B62]">{t(currentLocale, 'language.change_later')}</p>
    </section>
  </div>
);
