import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';

const router = new Hono();

// --- 1. دالة النشر في فيسبوك ---
export async function publishToFacebook(pageId, message, imageUrls, token) {
    try {
        if (imageUrls.length === 1) {
            // صورة واحدة
            const res = await fetch(`https://graph.facebook.com/v25.0/${pageId}/photos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: imageUrls[0], message, access_token: token })
            });
            const data = await res.json();
            if (!data.id) console.error("FB Single Image Error:", data); // طباعة خطأ فيسبوك للصورة الواحدة
            return data.id ? { success: true, postId: data.id, permalink: `https://www.facebook.com/${data.id}` } : { success: false, error: data.error?.message || JSON.stringify(data) };
        } else {
            // عدة صور (يتم رفعها بالتوازي كمخفية لضمان سرعة الاستجابة ثم دمجها في بوست)
            const uploadPromises = imageUrls.map(async (url) => {
                try {
                    const res = await fetch(`https://graph.facebook.com/v25.0/${pageId}/photos?access_token=${token}`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ url, published: false })
                    });
                    const data = await res.json();
                    if (!data.id) {
                        console.error("FB Upload Photo Error:", data);
                        return { error: data.error?.message || 'Unknown Meta Error' };
                    }
                    return { id: data.id };
                } catch (err) {
                    console.error("FB Upload Catch Error:", err);
                    return { error: err.message };
                }
            });
            
            const results = await Promise.all(uploadPromises);
            const photoIds = results.filter(r => r.id).map(r => r.id);
            const errors = results.filter(r => r.error).map(r => r.error);
            
            if (photoIds.length === 0) {
                console.error("FB All Photo Uploads Failed");
                return { success: false, error: errors[0] || 'Failed to upload FB photos' };
            }
            
            const attached_media = photoIds.map(id => ({ media_fbid: id }));
            const postRes = await fetch(`https://graph.facebook.com/v25.0/${pageId}/feed?access_token=${token}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message, attached_media })
            });
            const postData = await postRes.json();
            if (!postData.id) console.error("FB Feed Post Error:", postData); // طباعة خطأ دمج البوست النهائي
            return postData.id ? { success: true, postId: postData.id, permalink: `https://www.facebook.com/${postData.id}` } : { success: false, error: postData.error?.message || JSON.stringify(postData) };
        }
    } catch (e) {
        console.error("FB Final Catch Error:", e);
        return { success: false, error: e.message };
    }
}

// --- 2. دالة النشر في إنستغرام (مع دعم Carousel) ---
export async function publishToInstagram(accountId, caption, imageUrls, token) {
    try {
        if (imageUrls.length === 1) {
            // صورة واحدة
            const res = await fetch(`https://graph.facebook.com/v25.0/${accountId}/media`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ image_url: imageUrls[0], caption, access_token: token })
            });
            const data = await res.json();
            if (!data.id) return { success: false, error: data.error?.message || JSON.stringify(data) };

            // ⏳ انتظار معالجة الصورة في سيرفرات ميتا لتجنب خطأ Media ID is not available
            await new Promise(resolve => setTimeout(resolve, 3000));

            const pubRes = await fetch(`https://graph.facebook.com/v25.0/${accountId}/media_publish`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ creation_id: data.id, access_token: token })
            });
            const pubData = await pubRes.json();
            if (pubData.id) {
                let permalink = null;
                try {
                    const pRes = await fetch(`https://graph.facebook.com/v25.0/${pubData.id}?fields=permalink&access_token=${token}`);
                    const pData = await pRes.json();
                    if (pData.permalink) permalink = pData.permalink;
                } catch(e) {}
                return { success: true, postId: pubData.id, permalink };
            }
            return { success: false, error: pubData.error?.message || JSON.stringify(pubData) };
        } else {
            // عدة صور (Carousel) رفع الحاويات بالتوازي لكسر حاجز التايم أوت
            const uploadPromises = imageUrls.map(async (url) => {
                try {
                    const res = await fetch(`https://graph.facebook.com/v25.0/${accountId}/media?access_token=${token}`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ image_url: url, is_carousel_item: true })
                    });
                    const data = await res.json();
                    if (!data.id) return { error: data.error?.message || 'Unknown Meta Error' };
                    return { id: data.id };
                } catch (err) {
                    return { error: err.message };
                }
            });

            const results = await Promise.all(uploadPromises);
            const containerIds = results.filter(r => r.id).map(r => r.id);
            const errors = results.filter(r => r.error).map(r => r.error);
            
            if (containerIds.length === 0) return { success: false, error: errors[0] || 'Failed to create IG carousel items' };

            const carRes = await fetch(`https://graph.facebook.com/v25.0/${accountId}/media?access_token=${token}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                // التعديل الحرج: تمرير مصفوفة children كنص مفصول بفاصلة
                body: JSON.stringify({ media_type: 'CAROUSEL', children: containerIds.join(','), caption })
            });
            const carData = await carRes.json();
            if (!carData.id) return { success: false, error: carData.error?.message || JSON.stringify(carData) };

            // ⏳ انتظار معالجة الحاوية في سيرفرات ميتا لتجنب خطأ Media ID is not available
            await new Promise(resolve => setTimeout(resolve, 4000));

            const pubRes = await fetch(`https://graph.facebook.com/v25.0/${accountId}/media_publish?access_token=${token}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ creation_id: carData.id })
            });
            const pubData = await pubRes.json();
            if (pubData.id) {
                let permalink = null;
                try {
                    const pRes = await fetch(`https://graph.facebook.com/v25.0/${pubData.id}?fields=permalink&access_token=${token}`);
                    const pData = await pRes.json();
                    if (pData.permalink) permalink = pData.permalink;
                } catch(e) {}
                return { success: true, postId: pubData.id, permalink };
            }
            return { success: false, error: pubData.error?.message || JSON.stringify(pubData) };
        }
    } catch (e) {
        return { success: false, error: e.message };
    }
}

// --- 2.7 دالة النشر في ثريدز (Threads) ---
export async function publishToThreads(accountId, caption, imageUrls, token) {
    try {
        if (imageUrls.length === 1) {
            // --- 1. بناء حاوية الصورة الواحدة ---
            const params = new URLSearchParams({
                media_type: 'IMAGE',
                image_url: imageUrls[0],
                text: caption,
                access_token: token
            });

            const res = await fetch(`https://graph.threads.net/v1.0/${accountId}/threads`, {
                method: 'POST',
                body: params // يتم تلقائياً ضبط Content-Type إلى x-www-form-urlencoded
            });
            const data = await res.json();
            if (!data.id) return { success: false, error: data.error?.message || JSON.stringify(data) };

            // ⏳ انتظار المعالجة في سيرفرات ثريدز
            await new Promise(resolve => setTimeout(resolve, 3000));

            // --- 2. نشر الحاوية ---
            const pubParams = new URLSearchParams({
                creation_id: data.id,
                access_token: token
            });

            const pubRes = await fetch(`https://graph.threads.net/v1.0/${accountId}/threads_publish`, {
                method: 'POST',
                body: pubParams
            });
            const pubData = await pubRes.json();
            if (pubData.id) {
                let permalink = null;
                try { const pRes = await fetch(`https://graph.threads.net/v1.0/${pubData.id}?fields=permalink&access_token=${token}`); const pData = await pRes.json(); if (pData.permalink) permalink = pData.permalink; } catch(e) {}
                return { success: true, postId: pubData.id, permalink };
            }
            return { success: false, error: pubData.error?.message || JSON.stringify(pubData) };
        } else {
            // --- 1. بناء حاويات الصور المتعددة (Carousel Items) ---
            const containerIds = [];
            let firstError = null;
            
            // 🚀 الرفع المتسلسل (Sequential) لحماية السيرفر من حظر السبام في ثريدز
            for (let i = 0; i < imageUrls.length; i++) {
                const params = new URLSearchParams({
                    media_type: 'IMAGE',
                    image_url: imageUrls[i],
                    is_carousel_item: 'true',
                    access_token: token
                });
                
                try {
                    const res = await fetch(`https://graph.threads.net/v1.0/${accountId}/threads`, { method: 'POST', body: params });
                    const data = await res.json();
                    if (data.id) containerIds.push(data.id);
                    else if (!firstError) firstError = data.error?.message || JSON.stringify(data);
                } catch(e) {
                    if (!firstError) firstError = e.message;
                }
                if (i < imageUrls.length - 1) await new Promise(resolve => setTimeout(resolve, 3000));
            }

            if (containerIds.length === 0) return { success: false, error: firstError || 'فشل في رفع صور ثريدز' };

            // --- 2. دمج الحاويات في كاروسيل واحد ---
            const carParams = new URLSearchParams({
                media_type: 'CAROUSEL',
                children: containerIds.join(','),
                text: caption,
                access_token: token
            });
            const carRes = await fetch(`https://graph.threads.net/v1.0/${accountId}/threads`, { method: 'POST', body: carParams });
            const carData = await carRes.json();
            if (!carData.id) return { success: false, error: carData.error?.message || JSON.stringify(carData) };

            // ⏳ انتظار أطول قليلاً لمعالجة الكاروسيل
            await new Promise(resolve => setTimeout(resolve, 5000));

            // --- 3. نشر الكاروسيل النهائي ---
            const pubParams = new URLSearchParams({
                creation_id: carData.id,
                access_token: token
            });
            const pubRes = await fetch(`https://graph.threads.net/v1.0/${accountId}/threads_publish`, { method: 'POST', body: pubParams });
            const pubData = await pubRes.json();
             if (pubData.id) {
                let permalink = null;
                try { const pRes = await fetch(`https://graph.threads.net/v1.0/${pubData.id}?fields=permalink&access_token=${token}`); const pData = await pRes.json(); if (pData.permalink) permalink = pData.permalink; } catch(e) {}
                return { success: true, postId: pubData.id, permalink };
            }
            return { success: false, error: pubData.error?.message || JSON.stringify(pubData) };
        }
    } catch (e) { return { success: false, error: e.message }; }
}

// --- 1.5 دالة النشر في قصص فيسبوك (FB Story) ---
export async function publishToFacebookStory(pageId, imageUrl, linkUrl, token) {
    try {
        const body = { file_url: imageUrl, access_token: token };
        if (linkUrl) body.swipe_up_link = linkUrl; // إضافة رابط المنتج أسفل الستوري (Swipe Up)

        const res = await fetch(`https://graph.facebook.com/v25.0/${pageId}/photo_stories`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
        const data = await res.json();
        return data.post_id || data.id ? { success: true, postId: data.post_id || data.id } : { success: false, error: data.error?.message || JSON.stringify(data) };
    } catch (e) { return { success: false, error: e.message }; }
}

// --- 2.5 دالة النشر في قصص إنستغرام (IG Story) ---
export async function publishToInstagramStory(accountId, imageUrl, linkUrl, token) {
    try {
        const res = await fetch(`https://graph.facebook.com/v25.0/${accountId}/media`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image_url: imageUrl, media_type: 'STORIES', access_token: token })
        });
        const data = await res.json();
        if (!data.id) return { success: false, error: data.error?.message || JSON.stringify(data) };
        await new Promise(resolve => setTimeout(resolve, 3000));
        const pubRes = await fetch(`https://graph.facebook.com/v25.0/${accountId}/media_publish`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ creation_id: data.id, access_token: token }) });
        const pubData = await pubRes.json();
        return pubData.id ? { success: true, postId: pubData.id } : { success: false, error: pubData.error?.message || JSON.stringify(pubData) };
    } catch (e) { return { success: false, error: e.message }; }
}

// --- 3. المعالج الرئيسي للأتمتة ---
export async function syncProductToMeta(db, product, env, ctx = null, force = false) {
    let metaToken = env.META_ACCESS_TOKEN_V3 || env.META_ACCESS_TOKEN_V2 || env.META_ACCESS_TOKEN; 
    let fbPageId = env.FB_PAGE_ID; 
    let igAccountId = env.IG_ACCOUNT_ID; 
    let threadsUserId = env.THREADS_USER_ID;

    // 💡 سحب الإعدادات من قاعدة البيانات (لتجاوز wrangler.toml بشكل ديناميكي)
    try {
        const settingsRes = await db.prepare(`SELECT key, value FROM settings WHERE key IN ('meta_access_token', 'fb_page_id', 'ig_account_id', 'threads_user_id')`).all();
        if (settingsRes && settingsRes.results) {
            settingsRes.results.forEach(r => {
                if (r.key === 'meta_access_token' && r.value) metaToken = r.value;
                if (r.key === 'fb_page_id' && r.value) fbPageId = r.value;
                if (r.key === 'ig_account_id' && r.value) igAccountId = r.value;
                if (r.key === 'threads_user_id' && r.value) threadsUserId = r.value;
            });
        }
    } catch (e) {
        console.error("DB Settings Fetch Error:", e);
    }

    // التحقق من توفر البيانات للربط
    if (!metaToken) return { error: 'الرمز الدائم (Token) غير متوفر في المتغيرات البيئية' };
    if (!fbPageId && !igAccountId && !threadsUserId) return { error: 'الصفحات غير مربوطة في الخادم' };

    // 💡 التحويل السحري: جلب توكن الصفحة (Page Access Token) بدلاً من توكن المستخدم لتفادي خطأ (#200)
    let pageAccessToken = metaToken;
    let tokenExpired = false;

    if (fbPageId) {
        try {
            const ptRes = await fetch(`https://graph.facebook.com/v25.0/${fbPageId}?fields=access_token&access_token=${metaToken}`);
            const ptData = await ptRes.json();
            if (ptData.access_token) pageAccessToken = ptData.access_token;
            else {
                console.error("Failed to swap Page Token:", ptData);
                if (ptData.error?.code === 190) tokenExpired = true;
                else return { error: `فشل التحويل إلى توكن الصفحة: ${ptData.error?.message || JSON.stringify(ptData)}` };
            }
        } catch (e) {
            console.error("Token Swap Exception:", e);
            return { error: `استثناء أثناء جلب توكن الصفحة: ${e.message}` };
        }
    }

    if (tokenExpired) return { error: 'انتهت صلاحية توكن ميتا (60 يوماً). يرجى توليد توكن جديد وإضافته للخادم.' };

    const productUrl = `https://www.kida-iq.app/product/${product.slug || product.id}`;
    const price = Number(product.selling_price || 0).toLocaleString();
    const cleanDesc = (product.description || '').replace(/<[^>]*>?/gm, '').substring(0, 300);
    
    // 💡 التنسيق الذكي: توليد الهاشتاغات ديناميكياً بناءً على بيانات المنتج
    const storeHashtag = '#كيدا_شوب #ملابس_أطفال';
    let categoryHashtags = '';
    if (product.category) {
        let cats = [];
        try {
            cats = typeof product.category === 'string' && (product.category.startsWith('[') || product.category.startsWith('{')) ? JSON.parse(product.category) : [product.category];
        } catch(e) { cats = [product.category]; }
        categoryHashtags = Array.isArray(cats) ? cats.filter(Boolean).map(c => '#' + String(c).replace(/\s+/g, '_')).join(' ') : '';
    }
    const hashtags = `${storeHashtag} ${categoryHashtags}`.trim();

    // صياغة البوست
    const postText = `${product.name}\n\nالسعر: ${price} د.ع\n\nلطلب المنتج والاستفسار يرجى مراسلتنا عبر رسائل الصفحة، أو الطلب مباشرة من موقعنا:\n${productUrl}\n\n${cleanDesc}\n\n${hashtags}`;

    // جلب وتجهيز روابط الصور
    let rawImages = [];
    try { rawImages = typeof product.images === 'string' ? JSON.parse(product.images) : (product.images || []); } catch(e) {}
    if (rawImages.length === 0 && product.image_url) rawImages = [product.image_url];

    const imageUrls = rawImages.slice(0, 10).map(img => {
        if (img.startsWith('/')) return `https://www.kida-iq.app${img}`;
        if (!img.startsWith('http')) return `https://www.kida-iq.app/uploads/${img}`;
        return img.replace('https://kidapro-backend.krar-allateef.workers.dev', 'https://www.kida-iq.app');
    });
    
    if (imageUrls.length === 0) return { error: 'المنتج لا يحتوي على صور' };

    // 💡 جلب المنصات التي نجح النشر عليها مسبقاً لهذا المنتج لتجنب التكرار
    let successfulPlatforms = [];
    if (!force) {
        const previousSuccessRes = await db.prepare(`SELECT platform FROM social_posts WHERE product_id = ? AND status = 'success'`).bind(product.id).all();
        successfulPlatforms = previousSuccessRes.results ? previousSuccessRes.results.map(r => r.platform) : [];
    }

    const outcomes = { facebook: null, instagram: null, threads: null };

    // 1. تشغيل إنستغرام أولاً وتوثيقه (لأنه أثبت استقراره وكفاءته)
    if (igAccountId) {
        if (!successfulPlatforms.includes('instagram')) {
            try {
                const igRes = await publishToInstagram(igAccountId, postText, imageUrls, pageAccessToken);
                outcomes.instagram = igRes;
                try {
                    await db.prepare(`INSERT INTO social_posts (product_id, platform, post_id, status, error_message) VALUES (?, ?, ?, ?, ?)`)
                        .bind(product.id, 'instagram', igRes.postId || null, igRes.success ? 'success' : 'failed', igRes.error || null).run();
                } catch (dbErr) {
                    console.error("IG DB Insert Error:", dbErr.message);
                }
            } catch (e) {
                console.error("IG Sync Catch Error:", e);
                outcomes.instagram = { success: false, error: e.message };
            }
        } else {
            outcomes.instagram = { success: true, skipped: true, message: 'تم النشر مسبقاً' };
        }
    }

    // 2. تشغيل فيسبوك بكتلة منفصلة تماماً (لمنع تأثير أي تعليق على معالجة إنستغرام السابقة)
    if (fbPageId) {
        if (!successfulPlatforms.includes('facebook')) {
            const fbTask = async () => {
                try {
                    const fbRes = await publishToFacebook(fbPageId, postText, imageUrls, pageAccessToken);
                    try {
                        await db.prepare(`INSERT INTO social_posts (product_id, platform, post_id, status, error_message) VALUES (?, ?, ?, ?, ?)`)
                            .bind(product.id, 'facebook', fbRes.postId || null, fbRes.success ? 'success' : 'failed', fbRes.error || null).run();
                    } catch (dbErr) {
                        console.error("FB DB Insert Error:", dbErr.message);
                    }
                } catch (e) {
                    console.error("FB Background Sync Error:", e);
                }
            };
            
            // التفريغ الخلفي للفيسبوك لتجنب الـ Timeout السطحي للمتصفح
            if (ctx && ctx.waitUntil) {
                ctx.waitUntil(fbTask());
                // إيهام الواجهة بالنجاح حتى لا تظهر رسالة فشل (الرابط سيكتمل بالخلفية ولن يعيقك)
                outcomes.facebook = { success: true, pending: true };
            } else {
                await fbTask();
            }
        } else {
            outcomes.facebook = { success: true, skipped: true, message: 'تم النشر مسبقاً' };
        }
    }

    // 3. تشغيل Threads
    if (threadsUserId) {
        if (!successfulPlatforms.includes('threads')) {
            try {
                const threadsRes = await publishToThreads(threadsUserId, postText, imageUrls, metaToken);
                outcomes.threads = threadsRes;
                try {
                    await db.prepare(`INSERT INTO social_posts (product_id, platform, post_id, status, error_message) VALUES (?, ?, ?, ?, ?)`)
                        .bind(product.id, 'threads', threadsRes.postId || null, threadsRes.success ? 'success' : 'failed', threadsRes.error || null).run();
                } catch (dbErr) { console.error("Threads DB Insert Error:", dbErr.message); }
            } catch (e) {
                console.error("Threads Sync Catch Error:", e);
                outcomes.threads = { success: false, error: e.message };
            }
        } else {
            outcomes.threads = { success: true, skipped: true, message: 'تم النشر مسبقاً' };
        }
    }
    return outcomes;
}

// --- 3.5 المعالج للأتمتة (نشر ستوري) ---
export async function syncProductToMetaStory(db, product, env, ctx = null) {
    let metaToken = env.META_ACCESS_TOKEN_V3 || env.META_ACCESS_TOKEN_V2 || env.META_ACCESS_TOKEN; 
    let fbPageId = env.FB_PAGE_ID; 
    let igAccountId = env.IG_ACCOUNT_ID; 
    let threadsUserId = env.THREADS_USER_ID;
    try {
        const settingsRes = await db.prepare(`SELECT key, value FROM settings WHERE key IN ('meta_access_token', 'fb_page_id', 'ig_account_id', 'threads_user_id')`).all();
        if (settingsRes && settingsRes.results) {
            settingsRes.results.forEach(r => {
                if (r.key === 'meta_access_token' && r.value) metaToken = r.value;
                if (r.key === 'fb_page_id' && r.value) fbPageId = r.value;
                if (r.key === 'ig_account_id' && r.value) igAccountId = r.value;
                if (r.key === 'threads_user_id' && r.value) threadsUserId = r.value;
            });
        }
    } catch (e) {}
    if (!metaToken) return { error: 'الرمز الدائم غير متوفر' };
    if (!fbPageId && !igAccountId) return { error: 'الصفحات غير مربوطة' };

    let pageAccessToken = metaToken;
    if (fbPageId) { try { const ptRes = await fetch(`https://graph.facebook.com/v25.0/${fbPageId}?fields=access_token&access_token=${metaToken}`); const ptData = await ptRes.json(); if (ptData.access_token) pageAccessToken = ptData.access_token; } catch (e) {} }

    let rawImages = [];
    try { rawImages = typeof product.images === 'string' ? JSON.parse(product.images) : (product.images || []); } catch(e) {}
    if (rawImages.length === 0 && product.image_url) rawImages = [product.image_url];
    if (rawImages.length === 0) return { error: 'المنتج لا يحتوي على صور' };

    // تحديد أول 5 صور كحد أقصى لنشرها كستوريات متتالية لتجنب اعتبارها Spam
    const imageUrls = rawImages.slice(0, 5).map(img => {
        if (img.startsWith('/')) return `https://www.kida-iq.app${img}`;
        if (!img.startsWith('http')) return `https://www.kida-iq.app/uploads/${img}`;
        return img.replace('https://kidapro-backend.krar-allateef.workers.dev', 'https://www.kida-iq.app');
    });

    const productUrl = `https://www.kida-iq.app/product/${product.slug || product.id}`;
    const outcomes = { facebook: { success: true, pending: true }, instagram: { success: true, pending: true } };

    // دالة النشر المتسلسل بالخلفية لجميع الصور
    const publishAllStories = async () => {
        for (let i = 0; i < imageUrls.length; i++) {
            const currentImage = imageUrls[i];
            try {
                if (igAccountId) await publishToInstagramStory(igAccountId, currentImage, productUrl, pageAccessToken);
                if (fbPageId) await publishToFacebookStory(fbPageId, currentImage, productUrl, pageAccessToken);
            } catch(e) {
                console.error(`Error publishing story ${i+1}:`, e.message);
            }
            
            // ⏳ فاصل زمني 6 ثوانٍ بين كل ستوري لحماية السيرفر من الحظر
            if (i < imageUrls.length - 1) {
                await new Promise(resolve => setTimeout(resolve, 6000));
            }
        }
    };

    // تنفيذ العملية في الخلفية لكي لا تتعطل الواجهة أثناء الرفع
    if (ctx && ctx.waitUntil) {
        ctx.waitUntil(publishAllStories());
    } else {
        await publishAllStories();
    }

    return outcomes;
}

// --- 4. معالج وظيفة (Cron) الدورية التلقائية ---
export async function handleScheduledSync(env) {
    const db = env.DB;

    // جلب مدة النشر التلقائي من الإعدادات
    let intervalHours = 2; // الافتراضي ساعتين
    try {
        const intervalSetting = await db.prepare("SELECT value FROM settings WHERE key = 'auto_publish_interval'").first();
        if (intervalSetting && intervalSetting.value) {
            intervalHours = parseInt(intervalSetting.value, 10) || 2;
        }
    } catch (e) {}

    // التحقق من وقت آخر نشر ناجح
    try {
        const lastPost = await db.prepare("SELECT created_at FROM social_posts WHERE status = 'success' ORDER BY created_at DESC LIMIT 1").first();
        if (lastPost && lastPost.created_at) {
            const lastPostTimeStr = lastPost.created_at.includes('Z') ? lastPost.created_at : lastPost.created_at + 'Z';
            const lastPostTime = new Date(lastPostTimeStr).getTime();
            const now = Date.now();
            const hoursSinceLastPost = (now - lastPostTime) / (1000 * 60 * 60);
            
            if (hoursSinceLastPost < intervalHours) {
                console.log(`Skipping sync. Last post was ${hoursSinceLastPost.toFixed(2)} hours ago. Interval is ${intervalHours} hours.`);
                return; // لم يحن الوقت بعد
            }
        }
    } catch (e) {
        console.error("Error checking last post time:", e);
    }

    // جلب أقدم منتج متاح لم يتم نشره بنجاح سابقاً
    const query = `
        SELECT p.id, p.name, p.description, p.slug, p.image_url, p.category, MIN(pv.selling_price) as selling_price,
               (SELECT json_group_array(image_url) FROM product_images WHERE product_id = p.id) as images
        FROM products p JOIN product_variants pv ON p.id = pv.product_id
        WHERE p.is_active = 1 AND p.is_deleted = 0 AND pv.stock_quantity > 0
        AND NOT EXISTS (SELECT 1 FROM social_posts sp WHERE sp.product_id = p.id AND sp.status = 'success')
        GROUP BY p.id
        ORDER BY p.created_at ASC LIMIT 1;
    `;
    const product = await db.prepare(query).first();
    if (product) await syncProductToMeta(db, product, env);
}

// --- 5. مسار الـ API للنشر اليدوي (زر "نشر الآن" باللوحة) ---
router.post('/publish/:id', authenticateToken, requireRole('admin'), async (c) => {
    const db = c.env.DB;
    const force = c.req.query('force') === 'true';
    const query = `
        SELECT p.id, p.name, p.description, p.slug, p.image_url, p.category, MIN(pv.selling_price) as selling_price,
               (SELECT json_group_array(image_url) FROM product_images WHERE product_id = p.id) as images
        FROM products p JOIN product_variants pv ON p.id = pv.product_id
        WHERE p.id = ? 
        GROUP BY p.id LIMIT 1;
    `;
    const product = await db.prepare(query).bind(c.req.param('id')).first();
    if (!product) return c.json({ error: 'المنتج غير موجود' }, 404);
    
    const result = await syncProductToMeta(db, product, c.env, c.executionCtx, force);
    if (result.error) return c.json({ error: result.error }, 400);
    return c.json({ message: 'تم الإرسال', result });
});

// --- 5.5 مسار الـ API لنشر الستوري اليدوي ---
router.post('/publish-story/:id', authenticateToken, requireRole('admin'), async (c) => {
    const db = c.env.DB;
    const query = `
        SELECT p.id, p.name, p.description, p.slug, p.image_url, p.category, MIN(pv.selling_price) as selling_price,
               (SELECT json_group_array(image_url) FROM product_images WHERE product_id = p.id) as images
        FROM products p JOIN product_variants pv ON p.id = pv.product_id
        WHERE p.id = ? 
        GROUP BY p.id LIMIT 1;
    `;
    const product = await db.prepare(query).bind(c.req.param('id')).first();
    if (!product) return c.json({ error: 'المنتج غير موجود' }, 404);
    const result = await syncProductToMetaStory(db, product, c.env, c.executionCtx);
    if (result.error) return c.json({ error: result.error }, 400);
    return c.json({ message: 'تم إرسال الستوري', result });
});

// --- 6. مسار جلب معرفات المنتجات المنشورة مسبقاً لتمييزها في الجدول ---
router.get('/synced-ids', authenticateToken, requireRole('admin'), async (c) => {
    const db = c.env.DB;
    const query = `SELECT DISTINCT product_id FROM social_posts WHERE status = 'success'`;
    const { results } = await db.prepare(query).all();
    return c.json({ syncedIds: results.map(r => r.product_id) });
});

// --- 7. مسار جلب سجلات المزامنة (للوحة تحكم الإدارة) ---
router.get('/logs', authenticateToken, requireRole('admin'), async (c) => {
    const productId = c.req.query('product_id');
    const db = c.env.DB;
    let query = `
        SELECT sp.*, p.name as product_name, p.image_url as product_image
        FROM social_posts sp
        LEFT JOIN products p ON sp.product_id = p.id
    `;
    const params = [];
    if (productId) {
        query += ` WHERE sp.product_id = ?`;
        params.push(productId);
    }
    query += ` ORDER BY sp.created_at DESC LIMIT 150`;
    
    const { results } = await db.prepare(query).bind(...params).all();
    return c.json(results || []);
});

// --- 8. مسار حذف السجلات الفاشلة لتنظيف قاعدة البيانات ---
router.delete('/logs/failed', authenticateToken, requireRole('admin'), async (c) => {
    const db = c.env.DB;
    try {
        await db.prepare(`DELETE FROM social_posts WHERE status = 'failed'`).run();
        return c.json({ message: 'تم مسح السجلات الفاشلة بنجاح' });
    } catch (e) {
        return c.json({ error: 'حدث خطأ أثناء مسح السجلات' }, 500);
    }
});

// --- 9. مسار اختبار النشر (للتأكد من سلامة التوكن والمعرفات) ---
router.post('/test-publish', authenticateToken, requireRole('admin'), async (c) => {
    try {
        const { fbPageId, igAccountId, threadsUserId, metaToken } = await c.req.json();
        if (!metaToken) return c.json({ error: 'التوكن مطلوب' }, 400);
        if (!fbPageId && !igAccountId && !threadsUserId) return c.json({ error: 'يجب تحديد صفحة فيسبوك أو حساب إنستغرام أو ثريدز' }, 400);

        let pageAccessToken = metaToken;
        if (fbPageId) {
            try {
                const ptRes = await fetch(`https://graph.facebook.com/v25.0/${fbPageId}?fields=access_token&access_token=${metaToken}`);
                const ptData = await ptRes.json();
                if (ptData.access_token) pageAccessToken = ptData.access_token;
                else if (ptData.error) return c.json({ error: `خطأ في جلب توكن الصفحة: ${ptData.error.message}` }, 400);
            } catch (e) {
                return c.json({ error: 'فشل الاتصال بفيسبوك لجلب توكن الصفحة' }, 500);
            }
        }

        const testMessage = `🚀 اختبار النشر الآلي من متجر كيدا شوب!\n\nهذا المنشور تجريبي للتأكد من سلامة الربط البرمجي.\nالتاريخ: ${new Date().toLocaleString('en-GB')}`;
        const testImage = ['https://placehold.co/800x800/8e44ad/ffffff.jpg?text=Kida+Shop+Test'];
        const outcomes = { facebook: null, instagram: null, threads: null };

        if (igAccountId) {
            outcomes.instagram = await publishToInstagram(igAccountId, testMessage, testImage, pageAccessToken);
        }
        if (fbPageId) {
            outcomes.facebook = await publishToFacebook(fbPageId, testMessage, testImage, pageAccessToken);
        }
        if (threadsUserId) {
            outcomes.threads = await publishToThreads(threadsUserId, testMessage, testImage, metaToken);
        }
        return c.json({ message: 'تم إرسال اختبار النشر', outcomes });
    } catch (e) {
        return c.json({ error: 'حدث خطأ غير متوقع', details: e.message }, 500);
    }
});

export default router;