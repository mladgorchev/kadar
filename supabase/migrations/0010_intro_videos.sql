-- „Видео интро“ (lib/intro.ts): agents record a short clip of themselves in the browser (WebM in Chrome, MP4 in
-- Safari) or upload one from the phone (MOV on iPhone). Kept at intros/<user id>/ in the same private bucket.
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime']
where id = 'kadar';
