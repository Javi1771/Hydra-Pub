'use client';

import { useEffect, useState } from 'react';

export function ThemeToggle() {
    const [mounted, setMounted] = useState(false);
    const [isDark, setIsDark] = useState(false);

    useEffect(() => {
        setMounted(true);
        setIsDark(document.documentElement.classList.contains('dark'));
    }, []);

    const toggleTheme = () => {
        const next = !isDark;
        document.documentElement.classList.toggle('dark', next);
        localStorage.setItem('theme', next ? 'dark' : 'light');
        setIsDark(next);
    };

    return (
        <button
            onClick={toggleTheme}
            className="p-2 rounded-full text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors flex items-center justify-center w-10 h-10"
            aria-label="Toggle theme"
            title={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
        >
            {mounted && (
                <span className="material-symbols-outlined">
                    {isDark ? 'light_mode' : 'dark_mode'}
                </span>
            )}
        </button>
    );
}
