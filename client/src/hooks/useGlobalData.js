import { useQuery } from '@tanstack/react-query';

// جلب الإعدادات وتخزينها مؤقتاً
export const useSettingsQuery = () => {
    return useQuery({
        queryKey: ['settings'],
        queryFn: async () => {
            const res = await fetch('/api/settings');
            if (!res.ok) throw new Error('فشل جلب الإعدادات');
            return res.json();
        },
        staleTime: 1000 * 60 * 60 * 2, // البيانات تعتبر "طازجة" لمدة ساعتين (لن يُعاد جلبها)
        gcTime: 1000 * 60 * 60 * 24, // بقاء الكاش في الذاكرة لمدة 24 ساعة
    });
};

// جلب الأقسام وتخزينها مؤقتاً
export const useCategoriesQuery = () => {
    return useQuery({
        queryKey: ['categories'],
        queryFn: async () => {
            const res = await fetch('/api/categories');
            if (!res.ok) throw new Error('فشل جلب الأقسام');
            return res.json();
        },
        staleTime: 1000 * 60 * 60 * 2,
        gcTime: 1000 * 60 * 60 * 24,
    });
};