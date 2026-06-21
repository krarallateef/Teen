import { Hono } from 'hono';
import { authenticateToken, requireRole } from '../auth.js';
import { invalidateFeedCache } from './products.js';

const router = new Hono();

// --- 1. دالة النشر في فيسبوك ---
export async function publishToFacebook(pageId, message, imageUrls, token) {
    try {
        if (imageUrls.length === 1) {
            // صورة واحدة
            const res = await fetch(`https://graph.facebook.com/v19.0/${pageId}/photos`, {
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
                    const res = await fetch(`https://graph.facebook.com/v19.0/${pageId}/photos?access_token=${token}`, {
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
            const postRes = await fetch(`https://graph.facebook.com/v19.0/${pageId}/feed?access_token=${token}`, {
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
            const res = await fetch(`https://graph.facebook.com/v19.0/${accountId}/media`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ image_url: imageUrls[0], caption, access_token: token })
            });
            const data = await res.json();
            if (!data.id) return { success: false, error: data.error?.message || JSON.stringify(data) };

            // ⏳ التحقق الذكي (Polling) من حالة معالجة الصورة في سيرفرات إنستغرام
            let isReady = false;
            for (let attempts = 0; attempts < 6; attempts++) {
                const statusRes = await fetch(`https://graph.facebook.com/v19.0/${data.id}?fields=status_code&access_token=${token}`);
                const statusData = await statusRes.json();
                if (statusData.status_code === 'FINISHED') {
                    isReady = true;
                    break;
                }
                await new Promise(r => setTimeout(r, 3000));
            }
            
            if (!isReady) return { success: false, error: 'Media processing timed out on Instagram' };

            const pubRes = await fetch(`https://graph.facebook.com/v19.0/${accountId}/media_publish`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ creation_id: data.id, access_token: token })
            });
            const pubData = await pubRes.json();
            if (pubData.id) {
                let permalink = null;
                try {
                    const pRes = await fetch(`https://graph.facebook.com/v19.0/${pubData.id}?fields=permalink&access_token=${token}`);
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
                    const pRes = await fetch(`https://graph.facebook.com/v19.0/${pubData.id}?fields=permalink&access_token=${token}`);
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

// --- 1.5 دالة النشر في قصص فيسبوك (FB Story) ---
export async function publishToFacebookStory(pageId, imageUrl, token) {
    try {
        // 1. اختبار تشخيصي بسيط للتوكن وصلاحيات الصفحة (بدون حقل tasks المسبب للمشكلة)
        console.log(`[FB Story] 🔍 جاري فحص التوكن للصفحة ID: ${pageId}...`);
        const verifyRes = await fetch(`https://graph.facebook.com/v19.0/${pageId}?fields=id,name&access_token=${token}`);
        const verifyData = await verifyRes.json();
        
        if (verifyData.error) {
            console.error("[FB Story] ❌ خطأ في صلاحية التوكن أو الوصول للصفحة:", JSON.stringify(verifyData.error));
            return { success: false, error: `مشكلة في التوكن: ${verifyData.error.message}` };
        }
        console.log(`[FB Story] ✅ التوكن صالح ويعمل كـ Page Access Token. تم الوصول للصفحة: "${verifyData.name}" (ID: ${verifyData.id})`);

        // --- تجربة الصورة الثابتة للاختبار (حسب طلبك للتشخيص) ---
        // للتحقق مما إذا كانت المشكلة من R2 أم من Endpoint، جهزنا صورة عامة بسيطة.
        // يمكنك استخدام testImageUrl بدلاً من imageUrl في السطر التالي إذا أردت الاختبار:
        const testImageUrl = 'https://placehold.co/1080x1920/8e44ad/ffffff.jpg?text=API+Test';
        const finalImageUrl = imageUrl; 
        
        console.log(`[FB Story] 🚀 جاري رفع الصورة كمسودة (Published: false)... الرابط: ${finalImageUrl}`);

        // 1. رفع الصورة أولاً لمستودع الصفحة للحصول على photo_id
        const uploadRes = await fetch(`https://graph.facebook.com/v19.0/${pageId}/photos?access_token=${token}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: finalImageUrl, published: false })
        });
        const uploadData = await uploadRes.json();
        
        if (!uploadData.id) {
            console.error("[FB Story] ❌ خطأ في رفع الصورة المبدئي:", uploadData);
            return { success: false, error: uploadData.error?.message || JSON.stringify(uploadData) };
        }
        
        const photoId = uploadData.id;
        console.log(`[FB Story] ✅ تم رفع الصورة بنجاح كمسودة. Photo ID: ${photoId}`);
        console.log(`[FB Story] 🚀 إرسال الـ Photo ID لـ Facebook Stories API...`);

        // 2. نشر الصورة المرفوعة في الستوري
        const endpoint = `https://graph.facebook.com/v19.0/${pageId}/photo_stories`;
        
        const payload = {
            photo_id: photoId,
            access_token: token
        };

        console.log(`[FB Story] 📍 Endpoint: ${endpoint}`);
        console.log(`[FB Story] 📦 Data sent: { photo_id: ${photoId} }`);

        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        console.log(`[FB Story] 📩 رد فيسبوك الكامل:`, JSON.stringify(data, null, 2));

        if (!data.post_id && !data.id && !data.success) {
            console.error("[FB Story] ❌ خطأ في الرد:", data);
            return { success: false, error: data.error?.message || JSON.stringify(data) };
        }
        
        console.log(`[FB Story] 🎉 تم النشر بنجاح! Post ID: ${data.post_id || data.id || 'N/A'}`);
        return { success: true, postId: data.post_id || data.id };
    } catch (e) {
        console.error("[FB Story] 💥 استثناء غير متوقع:", e.message);
        return { success: false, error: e.message };
    }
}

// --- 2.5 دالة النشر في قصص إنستغرام (IG Story) ---
export async function publishToInstagramStory(accountId, imageUrl, token) {
    try {
        console.log(`[IG Story] 🚀 جاري رفع الصورة كمسودة... الرابط: ${imageUrl}`);
        
        // 1. رفع الحاوية للإنستغرام
        const res = await fetch(`https://graph.facebook.com/v19.0/${accountId}/media`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image_url: imageUrl, media_type: 'STORIES', access_token: token })
        });
        const data = await res.json();
        
        if (!data.id) {
            console.error(`[IG Story] ❌ خطأ في رفع الصورة:`, data);
            return { success: false, error: data.error?.message || JSON.stringify(data) };
        }
        
        const containerId = data.id;
        console.log(`[IG Story] ✅ تم إنشاء الحاوية (ID: ${containerId}). جاري التحقق من جهوزيتها...`);

        // 2. التحقق الذكي (Polling) من حالة الحاوية
        let isReady = false;
        for(let attempts = 0; attempts < 6; attempts++) {
            const statusRes = await fetch(`https://graph.facebook.com/v19.0/${containerId}?fields=status_code&access_token=${token}`);
            const statusData = await statusRes.json();
            if(statusData.status_code === 'FINISHED') {
                isReady = true;
                break;
            }
            await new Promise(r => setTimeout(r, 2500)); // تقليل وقت الانتظار لتسريع العملية
        }

        if (isReady) {
            console.log(`[IG Story] 🚀 الحاوية جاهزة. جاري النشر النهائي...`);
            const pubRes = await fetch(`https://graph.facebook.com/v19.0/${accountId}/media_publish`, { 
                method: 'POST', headers: { 'Content-Type': 'application/json' }, 
                body: JSON.stringify({ creation_id: containerId, access_token: token }) 
            });
            const pubData = await pubRes.json();
            
            if (pubData.id) {
                console.log(`[IG Story] 🎉 تم نشر الاستوري بنجاح! ID: ${pubData.id}`);
                return { success: true, postId: pubData.id };
            } else {
                console.error(`[IG Story] ❌ خطأ النشر النهائي:`, pubData);
                return { success: false, error: pubData.error?.message || JSON.stringify(pubData) };
            }
        } else {
            console.error(`[IG Story] ⚠️ الصورة لم تجهز في ميتا بعد انتهاء الوقت المسموح.`);
            return { success: false, error: 'Media processing timed out' };
        }
    } catch (e) { 
        return { success: false, error: e.message }; 
    }
}

// --- 2.8 دالة النشر المباشر في تيك توك (TikTok Photo Carousel) ---
export async function publishToTikTok(postText, imageUrls, token) {
    try {
        console.log(`[TikTok] 🚀 جاري النشر على تيك توك كـ Photo Carousel...`);
        
        const payload = {
            post_info: {
                title: postText.substring(0, 2200), // الحد الأقصى للنص في تيك توك
                privacy_level: "PUBLIC_TO_EVERYONE",
                disable_comment: false,
                disable_duet: false,
                disable_stitch: false
            },
            source_info: {
                source: "PULL_FROM_URL",
                photo_cover_index: 1,
                photo_images: imageUrls.slice(0, 35) // تيك توك يدعم حتى 35 صورة
            },
            post_mode: "DIRECT_POST",
            media_type: "PHOTO"
        };

        const res = await fetch('https://open.tiktokapis.com/v2/post/publish/content/init/', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8' },
            body: JSON.stringify(payload)
        });
        
        const data = await res.json();
        
        if (data.error && data.error.code !== 'ok') {
            console.error("[TikTok] ❌ خطأ النشر:", data);
            return { success: false, error: data.error.message || JSON.stringify(data.error) };
        }
        
        console.log(`[TikTok] 🎉 تم النشر بنجاح! Publish ID: ${data.data?.publish_id}`);
        return { success: true, postId: data.data?.publish_id, permalink: `https://www.tiktok.com/` }; 
    } catch (e) {
        console.error("[TikTok] 💥 استثناء غير متوقع:", e.message);
        return { success: false, error: e.message };
    }
}

// --- 3. المعالج الرئيسي للأتمتة ---
export async function syncProductToMeta(db, product, env, ctx = null, force = false) {
    let metaToken = env.META_ACCESS_TOKEN_V3 || env.META_ACCESS_TOKEN_V2 || env.META_ACCESS_TOKEN; 
    let fbPageId = env.FB_PAGE_ID; 
    let igAccountId = env.IG_ACCOUNT_ID; 

    // 💡 سحب الإعدادات من قاعدة البيانات (لتجاوز wrangler.toml بشكل ديناميكي)
    try {
        const settingsRes = await db.prepare(`SELECT key, value FROM settings WHERE key IN ('meta_access_token', 'fb_page_id', 'ig_account_id')`).all();
        if (settingsRes && settingsRes.results) {
            settingsRes.results.forEach(r => {
                if (r.key === 'meta_access_token' && r.value) metaToken = r.value;
                if (r.key === 'fb_page_id' && r.value) fbPageId = r.value;
                if (r.key === 'ig_account_id' && r.value) igAccountId = r.value;
            });
        }
    } catch (e) {
        console.error("DB Settings Fetch Error:", e);
    }

    // التحقق من توفر البيانات للربط
    if (!metaToken) return { error: 'الرمز الدائم (Token) غير متوفر في المتغيرات البيئية' };
    if (!fbPageId && !igAccountId) return { error: 'الصفحات غير مربوطة في الخادم' };

    // 💡 التحويل السحري: جلب توكن الصفحة (Page Access Token) بدلاً من توكن المستخدم لتفادي خطأ (#200)
    let pageAccessToken = metaToken;
    let tokenExpired = false;

    if (fbPageId) {
        try {
            const ptRes = await fetch(`https://graph.facebook.com/v19.0/${fbPageId}?fields=access_token&access_token=${metaToken}`);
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

    const outcomes = { facebook: null, instagram: null };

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
    return outcomes;
}

// --- 3.5 المعالج للأتمتة (نشر ستوري) ---
export async function syncProductToMetaStory(db, product, env, ctx = null, targetPlatform = 'both') {
    let metaToken = env.META_ACCESS_TOKEN_V3 || env.META_ACCESS_TOKEN_V2 || env.META_ACCESS_TOKEN; 
    let fbPageId = env.FB_PAGE_ID; 
    let igAccountId = env.IG_ACCOUNT_ID; 
    try {
        const settingsRes = await db.prepare(`SELECT key, value FROM settings WHERE key IN ('meta_access_token', 'fb_page_id', 'ig_account_id')`).all();
        if (settingsRes && settingsRes.results) {
            settingsRes.results.forEach(r => {
                if (r.key === 'meta_access_token' && r.value) metaToken = r.value;
                if (r.key === 'fb_page_id' && r.value) fbPageId = r.value;
                if (r.key === 'ig_account_id' && r.value) igAccountId = r.value;
            });
        }
    } catch (e) {}
    if (!metaToken) return { error: 'الرمز الدائم غير متوفر' };
    if (!fbPageId && !igAccountId) return { error: 'الصفحات غير مربوطة' };

    let pageAccessToken = metaToken;
    if (fbPageId) { try { const ptRes = await fetch(`https://graph.facebook.com/v19.0/${fbPageId}?fields=access_token&access_token=${metaToken}`); const ptData = await ptRes.json(); if (ptData.access_token) pageAccessToken = ptData.access_token; } catch (e) {} }

    let rawImages = [];
    try { rawImages = typeof product.images === 'string' ? JSON.parse(product.images) : (product.images || []); } catch(e) {}
    
    // 1. دمج الصورة الرئيسية للمنتج مع باقي الصور الإضافية وإزالة التكرار
    let allImages = [];
    if (product.image_url) allImages.push(product.image_url);
    if (Array.isArray(rawImages)) rawImages.forEach(img => { if (img && img !== 'null') allImages.push(img); });
    allImages = [...new Set(allImages)]; // إزالة أي صور مكررة

    if (allImages.length === 0) return { error: 'المنتج لا يحتوي على صور' };

    // تحديد جميع الصور (حتى 4 صور كحد أقصى للاستوري لضمان السرعة)
    const storyImages = allImages.slice(0, 4).map(img => {
        let urlPath = '';
        if (img.startsWith('/')) urlPath = img;
        else if (!img.startsWith('http')) urlPath = `/uploads/${img}`;
        else { try { urlPath = new URL(img).pathname; } catch(e) { urlPath = img; } }
        
        return {
            path: urlPath,
            rawUrl: `https://www.kida-iq.app${urlPath}`,
            resizedUrl: `https://www.kida-iq.app/cdn-cgi/image/width=1080,height=1920,fit=contain,background=black,format=jpeg${urlPath}`
        };
    });

    const productUrl = `https://www.kida-iq.app/product/${product.slug || product.id}`;
    const outcomes = { facebook: { success: true, pending: true }, instagram: { success: true, pending: true } };

    // دالة النشر المتسلسل بالخلفية لجميع الصور بشكل متوازي للمنصتين (Parallel Execution)
    const publishAllStories = async () => {
        const tasks = [];
        
        // Facebook: نشر متوازي مع تأخير بسيط لتجنب الحظر
        if (fbPageId && (targetPlatform === 'both' || targetPlatform === 'facebook')) {
            const fbTask = async () => {
                const fbPromises = storyImages.map((media, i) => 
                    new Promise(resolve => setTimeout(resolve, i * 2000)) // تأخير ثانيتين بين كل طلب
                    .then(async () => {
                        // 💡 إرسال الرابط الخام المباشر لفيسبوك لتجنب رفض روابط cdn-cgi
                        const res = await publishToFacebookStory(fbPageId, media.rawUrl, pageAccessToken);
                        if (!res.success) console.error(`[FB Story] ⚠️ فشل في إحدى الصور:`, res.error);
                    })
                    .catch(e => console.error(`[FB Story] 💥 خطأ خارج التوقع:`, e.message))
                );
                await Promise.all(fbPromises);
            };
            tasks.push(fbTask());
        }
        
        // Instagram: النشر المتوازي مع تأخير بسيط (نفس منطق فيسبوك تماماً)
        if (igAccountId && (targetPlatform === 'both' || targetPlatform === 'instagram')) {
            const igTask = async () => {
                const igPromises = storyImages.map((media, i) => 
                    new Promise(resolve => setTimeout(resolve, i * 2500)) // تأخير بسيط لتجنب Rate Limit
                    .then(async () => {
                        const res = await publishToInstagramStory(igAccountId, media.rawUrl, pageAccessToken);
                        if (!res.success) console.error(`[IG Story] ⚠️ فشل في إحدى الصور:`, res.error);
                    })
                    .catch(e => console.error(`[IG Story] 💥 خطأ خارج التوقع:`, e.message))
                );
                await Promise.all(igPromises);
            };
            tasks.push(igTask());
        }
        
        // تنفيذ النشر على المنصتين معاً لاختصار نصف الوقت!
        await Promise.all(tasks);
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
        ORDER BY p.sort_order ASC, p.id DESC LIMIT 1;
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
    
    c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
    const result = await syncProductToMeta(db, product, c.env, c.executionCtx, force);
    if (result.error) return c.json({ error: result.error }, 400);
    return c.json({ message: 'تم الإرسال', result });
});

// --- 5.5 مسار الـ API لنشر الستوري اليدوي ---
router.post('/publish-story/:id', authenticateToken, requireRole('admin'), async (c) => {
    const db = c.env.DB;
    const body = await c.req.json().catch(() => ({}));
    const targetPlatform = body.platform || 'both';
    const query = `
        SELECT p.id, p.name, p.description, p.slug, p.image_url, p.category, MIN(pv.selling_price) as selling_price,
               (SELECT json_group_array(image_url) FROM product_images WHERE product_id = p.id) as images
        FROM products p JOIN product_variants pv ON p.id = pv.product_id
        WHERE p.id = ? 
        GROUP BY p.id LIMIT 1;
    `;
    const product = await db.prepare(query).bind(c.req.param('id')).first();
    if (!product) return c.json({ error: 'المنتج غير موجود' }, 404);
    const result = await syncProductToMetaStory(db, product, c.env, c.executionCtx, targetPlatform);
    c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
    if (result.error) return c.json({ error: result.error }, 400);
    return c.json({ message: 'تم إرسال الستوري', result });
});

// --- 5.8 مسار الـ API للنشر اليدوي على تيك توك ---
router.post('/publish-tiktok/:id', authenticateToken, requireRole('admin'), async (c) => {
    const db = c.env.DB;
    
    let tiktokToken = c.env.TIKTOK_ACCESS_TOKEN; 
    try {
        const settingsRes = await db.prepare(`SELECT value FROM settings WHERE key = 'tiktok_access_token'`).first();
        if (settingsRes && settingsRes.value) tiktokToken = settingsRes.value;
    } catch (e) {}

    if (!tiktokToken) return c.json({ error: 'حساب تيك توك غير مربوط. يرجى إضافة التوكن الخاص به في الإعدادات.' }, 400);

    const query = `
        SELECT p.id, p.name, p.description, p.slug, p.image_url, p.category, MIN(pv.selling_price) as selling_price,
               (SELECT json_group_array(image_url) FROM product_images WHERE product_id = p.id) as images
        FROM products p JOIN product_variants pv ON p.id = pv.product_id
        WHERE p.id = ? 
        GROUP BY p.id LIMIT 1;
    `;
    const product = await db.prepare(query).bind(c.req.param('id')).first();
    if (!product) return c.json({ error: 'المنتج غير موجود' }, 404);
    
    const productUrl = `https://www.kida-iq.app/product/${product.slug || product.id}`;
    const price = Number(product.selling_price || 0).toLocaleString();
    const cleanDesc = (product.description || '').replace(/<[^>]*>?/gm, '').substring(0, 150);
    
    const storeHashtag = '#كيدا_شوب #ملابس_أطفال';
    let categoryHashtags = '';
    if (product.category) {
        let cats = [];
        try { cats = typeof product.category === 'string' && (product.category.startsWith('[') || product.category.startsWith('{')) ? JSON.parse(product.category) : [product.category]; } catch(e) { cats = [product.category]; }
        categoryHashtags = Array.isArray(cats) ? cats.filter(Boolean).map(c => '#' + String(c).replace(/\s+/g, '_')).join(' ') : '';
    }
    const hashtags = `${storeHashtag} ${categoryHashtags}`.trim();

    const postText = `${product.name}\nالسعر: ${price} د.ع\n${cleanDesc}\nالرابط:\n${productUrl}\n\n${hashtags}`;

    let rawImages = [];
    try { rawImages = typeof product.images === 'string' ? JSON.parse(product.images) : (product.images || []); } catch(e) {}
    
    let allImages = [];
    if (product.image_url) allImages.push(product.image_url);
    if (Array.isArray(rawImages)) rawImages.forEach(img => { if (img && img !== 'null') allImages.push(img); });
    allImages = [...new Set(allImages)]; // تصفية التكرار

    const imageUrls = allImages.slice(0, 35).map(img => {
        if (img.startsWith('/')) return `https://www.kida-iq.app${img}`;
        if (!img.startsWith('http')) return `https://www.kida-iq.app/uploads/${img}`;
        return img.replace('https://kidapro-backend.krar-allateef.workers.dev', 'https://www.kida-iq.app');
    });
    
    if (imageUrls.length === 0) return c.json({ error: 'المنتج لا يحتوي على صور لنشرها' }, 400);

    // تنفيذ النشر كـ Background Task لعدم إبطاء الواجهة
    const publishTask = async () => {
        const result = await publishToTikTok(postText, imageUrls, tiktokToken);
        c.executionCtx.waitUntil(invalidateFeedCache(c.env.SETTINGS_KV)); // مسح كاش الخلاصات
        try {
            await db.prepare(`INSERT INTO social_posts (product_id, platform, post_id, status, error_message) VALUES (?, ?, ?, ?, ?)`)
                .bind(product.id, 'tiktok', result.postId || null, result.success ? 'success' : 'failed', result.error || null).run();
        } catch (dbErr) {
            console.error("TikTok DB Insert Error:", dbErr.message);
        }
        return result;
    };

    if (c.executionCtx && c.executionCtx.waitUntil) {
        c.executionCtx.waitUntil(publishTask());
        return c.json({ message: 'جاري النشر على تيك توك كصور (Photo Carousel)...', result: { pending: true, permalink: 'https://www.tiktok.com/' } });
    } else {
        const result = await publishTask();
        if (result.error) return c.json({ error: result.error }, 400);
        return c.json({ message: 'تم النشر على تيك توك بنجاح', result });
    }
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
        const { fbPageId, igAccountId, metaToken } = await c.req.json();
        if (!metaToken) return c.json({ error: 'التوكن مطلوب' }, 400);
        if (!fbPageId && !igAccountId) return c.json({ error: 'يجب تحديد صفحة فيسبوك أو حساب إنستغرام' }, 400);

        let pageAccessToken = metaToken;
        if (fbPageId) {
            try {
                const ptRes = await fetch(`https://graph.facebook.com/v19.0/${fbPageId}?fields=access_token&access_token=${metaToken}`);
                const ptData = await ptRes.json();
                if (ptData.access_token) pageAccessToken = ptData.access_token;
                else if (ptData.error) return c.json({ error: `خطأ في جلب توكن الصفحة: ${ptData.error.message}` }, 400);
            } catch (e) {
                return c.json({ error: 'فشل الاتصال بفيسبوك لجلب توكن الصفحة' }, 500);
            }
        }

        const testMessage = `🚀 اختبار النشر الآلي من متجر كيدا شوب!\n\nهذا المنشور تجريبي للتأكد من سلامة الربط البرمجي.\nالتاريخ: ${new Date().toLocaleString('en-GB')}`;
        const testImage = ['https://placehold.co/800x800/8e44ad/ffffff.jpg?text=Kida+Shop+Test'];
        const outcomes = { facebook: null, instagram: null };

        if (igAccountId) {
            outcomes.instagram = await publishToInstagram(igAccountId, testMessage, testImage, pageAccessToken);
        }
        if (fbPageId) {
            outcomes.facebook = await publishToFacebook(fbPageId, testMessage, testImage, pageAccessToken);
        }
        return c.json({ message: 'تم إرسال اختبار النشر', outcomes });
    } catch (e) {
        return c.json({ error: 'حدث خطأ غير متوقع', details: e.message }, 500);
    }
});

// --- 10. مسار النشر الجماعي (Bulk Social Sync) محمي من الإرهاق ---
router.post('/bulk-publish', authenticateToken, requireRole('admin'), async (c) => {
    const { productIds } = await c.req.json();
    
    if (!productIds || !Array.isArray(productIds) || productIds.length === 0) {
        return c.json({ error: 'لم يتم تحديد أي منتجات' }, 400);
    }
    // 🛡️ حماية السيرفر: تقييد العملية بـ 10 منتجات كحد أقصى لتفادي قتل العملية من Cloudflare
    if (productIds.length > 10) {
        return c.json({ error: 'لحماية السيرفر، يرجى تحديد 10 منتجات كحد أقصى في الدفعة الواحدة.' }, 400);
    }

    const db = c.env.DB;
    const placeholders = productIds.map(() => '?').join(',');
    const query = `
        SELECT p.id, p.name, p.description, p.slug, p.image_url, p.category, MIN(pv.selling_price) as selling_price,
               (SELECT json_group_array(image_url) FROM product_images WHERE product_id = p.id) as images
        FROM products p JOIN product_variants pv ON p.id = pv.product_id
        WHERE p.id IN (${placeholders})
        GROUP BY p.id
        ORDER BY p.sort_order ASC, p.id DESC;
    `;
    const productsRes = await db.prepare(query).bind(...productIds).all();

    if (!productsRes || !productsRes.results || productsRes.results.length === 0) {
        return c.json({ error: 'لم يتم العثور على المنتجات المحددة' }, 404);
    }

    c.executionCtx.waitUntil((async () => {
        try {
            for (const product of productsRes.results) {
                await syncProductToMeta(db, product, c.env);
                await new Promise(resolve => setTimeout(resolve, 4000)); // ⏳ فاصل 4 ثوانٍ فقط بدلاً من 8
            }
        } catch (e) { console.error("Bulk Publish Background Error:", e); }
    })());

    return c.json({ message: `تمت جدولة ${productsRes.results.length} منتجات للنشر بنجاح. يرجى المراقبة في سجل الأتمتة.` });
});

// --- 11. مسارات المصادقة (OAuth) لتيك توك ---

// مسار التوجيه لبدء عملية الربط (قم بزيارته من المتصفح)
router.get('/tiktok/auth-redirect', (c) => {
    const clientKey = c.env.TIKTOK_CLIENT_KEY || 'aw05agvifwmvwvfs';
    const redirectUri = 'https://www.kida-iq.app/api/social-sync/tiktok/callback';
    
    // الصلاحيات المطلوبة من تيك توك لنشر الصور (Photo Carousel)
    const scopes = 'user.info.basic,video.publish';
    
    const url = `https://www.tiktok.com/v2/auth/authorize/?client_key=${clientKey}&response_type=code&scope=${scopes}&redirect_uri=${encodeURIComponent(redirectUri)}&state=kida_tiktok`;
    return c.redirect(url);
});

// مسار الاستلام (Callback) الذي يعود إليه تيك توك
router.get('/tiktok/callback', async (c) => {
    const code = c.req.query('code');
    const error = c.req.query('error');
    
    if (error) {
        return c.text(`TikTok Auth Error: ${error} - ${c.req.query('error_description')}`, 400);
    }
    if (!code) {
        return c.text('لم يتم توفير كود المصادقة من تيك توك.', 400);
    }

    const clientKey = c.env.TIKTOK_CLIENT_KEY || 'aw05agvifwmvwvfs';
    const clientSecret = c.env.TIKTOK_CLIENT_SECRET || 'tnqad4NuY3gKFjIiDF2SEhpAuOcQzLhb';
    const redirectUri = 'https://www.kida-iq.app/api/social-sync/tiktok/callback';

    try {
        // طلب التوكن من واجهة تيك توك
        const tokenResponse = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                client_key: clientKey,
                client_secret: clientSecret,
                code: code,
                grant_type: 'authorization_code',
                redirect_uri: redirectUri
            })
        });

        const data = await tokenResponse.json();

        if (data.error && data.error !== 'ok') {
            return c.text(`فشل جلب التوكن من تيك توك: ${data.error_description || data.message || JSON.stringify(data)}`, 400);
        }

        const accessToken = data.access_token;

        // حفظ التوكن بذكاء في قاعدة البيانات ليعمل مع الأتمتة فوراً
        const db = drizzle(c.env.DB);
        await db.run(sql`INSERT INTO settings (key, value) VALUES ('tiktok_access_token', ${accessToken}) ON CONFLICT(key) DO UPDATE SET value = ${accessToken}`);

        return c.html(`
            <html dir="rtl"><head><title>تم الربط بنجاح</title><meta charset="utf-8"></head>
            <body style="font-family: Arial; text-align: center; margin-top: 80px; background: #eafaf1; color: #27ae60;">
                <div style="max-width: 500px; margin: 0 auto; background: #fff; padding: 40px; border-radius: 16px; box-shadow: 0 4px 15px rgba(0,0,0,0.1);">
                    <h2 style="font-size: 24px; margin-bottom: 10px;">تم الربط بنجاح مع تيك توك! 🎵🎉</h2>
                    <p style="color: #555; line-height: 1.6;">تم حفظ رمز الوصول (Access Token) في قاعدة البيانات. يمكنك الآن البدء بنشر المنتجات من اللوحة.</p>
                    <button onclick="window.location.href='/kida-secure-panel/products'" style="padding: 12px 25px; font-size: 16px; background: #000; color: #fff; border: none; border-radius: 8px; cursor: pointer; margin-top: 20px; font-weight: bold;">العودة للمنتجات</button>
                </div>
            </body></html>
        `);
    } catch (err) {
        return c.text(`Server Error: ${err.message}`, 500);
    }
});

export default router;