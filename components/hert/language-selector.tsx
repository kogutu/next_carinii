'use client';

import { useEffect, useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChevronDown, Check } from 'lucide-react';
import { translateTo } from '@/lib/googleTranslate';

interface LanguageOption {
    code: string;
    label: string;
    name: string;
    googleCode: string;
    flag: string;
}

const languages: LanguageOption[] = [
    { code: 'pl', label: 'Polski (PL)', name: 'Polski', googleCode: 'pl', flag: '🇵🇱' },
    { code: 'en', label: 'English (EN)', name: 'English', googleCode: 'en', flag: '🇬🇧' },
    { code: 'de', label: 'Deutsch (DE)', name: 'Deutsch', googleCode: 'de', flag: '🇩🇪' },
];

export default function LanguageSelector() {
    const [mounted, setMounted] = useState(false);
    const [language, setLanguage] = useState<string>('pl');
    const [open, setOpen] = useState(false);

    useEffect(() => {
        setMounted(true);
        const saved = document.cookie
            .split('; ')
            .find(row => row.startsWith('language='))
            ?.split('=')[1];
        if (saved) {
            setLanguage(saved);
            // klient wrócił z wybranym językiem — dopiero teraz ładujemy tłumacza
            const googleCode = languages.find(l => l.code === saved)?.googleCode;
            if (googleCode && googleCode !== 'pl') translateTo(googleCode).catch(() => undefined);
        }
    }, []);

    const handleLanguageChange = async (langCode: string, googleCode: string) => {
        setLanguage(langCode);
        setOpen(false);

        // Zapisz w cookie
        document.cookie = `language=${langCode}; path=/; max-age=31536000`;

        // Wyzwól Google Translate (ładuje się dopiero teraz, na życzenie klienta)
        translateTo(googleCode).catch(() => undefined);

        // Dispatch event dla powiadomienia o zmianie języka
        window.dispatchEvent(
            new CustomEvent('languageChanged', { detail: { language: langCode } })
        );
    };

    const selectedLanguage = languages.find(l => l.code === language);

    if (!mounted) {
        return (
            <button className="flex items-center space-x-1 max-[479px]:h-9 max-[479px]:px-1.5 min-[480px]:ml-2 min-[480px]:border-l min-[480px]:pl-4 text-[11px] font-medium text-gray-600 hover:text-gray-900 transition">
                <span>{selectedLanguage?.flag}</span>
                <span className="max-[479px]:hidden">{selectedLanguage?.code.toUpperCase()}</span>
                <ChevronDown size={12} className="max-[479px]:hidden" />
            </button>
        );
    }

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                {/* na telefonie sama flaga — kod języka i strzałka nie mieszczą się obok logo */}
                <button className="flex items-center space-x-1 max-[479px]:h-9 max-[479px]:px-1.5 min-[480px]:ml-2 text-[11px] font-medium text-gray-600 hover:text-hert transition">
                    <img
                        src={`/images/flags/${selectedLanguage?.code}.webp`}
                        alt={selectedLanguage?.label}
                        width={20}
                        height={13}
                        className="h-3"
                    />
                    <span className="max-[479px]:hidden">{selectedLanguage?.code.toUpperCase()}</span>
                    <ChevronDown size={12} className={`transition max-[479px]:hidden ${open ? 'rotate-180' : ''}`} />
                </button>
            </PopoverTrigger>
            <PopoverContent className="w-48 p-0">
                <div className="divide-y">
                    {languages.map((lang) => (
                        <button
                            key={lang.code}
                            onClick={() => handleLanguageChange(lang.code, lang.googleCode)}
                            className={`w-full px-4 py-2 text-sm font-medium flex items-center justify-between hover:bg-blue-50 transition ${language === lang.code ? 'bg-blue-50 text-blue-600' : 'text-gray-700'
                                }`}
                        >
                            <div className="flex items-center gap-2">
                                <img
                                    src={`/images/flags/${lang?.code}.webp`}
                                    alt={lang?.label}
                                    width={20}
                                    height={13}
                                    className="h-3"
                                />
                                <span>{lang.label}</span>
                            </div>
                            {language === lang.code && <Check size={16} className="text-blue-600" />}
                        </button>
                    ))}
                </div>
            </PopoverContent>
        </Popover>
    );
}
