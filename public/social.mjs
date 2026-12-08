// Only official platform hosts; no credentials, arbitrary schemes or lookalike domains.
export const platforms = {
    whatsapp: {
        label: 'WhatsApp', hosts: ['chat.whatsapp.com', 'whatsapp.com', 'www.whatsapp.com', 'wa.me'], action: 'Rejoindre la communauté'
    },
    facebook: {
        label: 'Facebook', hosts: ['facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.com', 'www.fb.com'], action: 'Suivre nos actualités'
    },
    linkedin: {
        label: 'LinkedIn', hosts: ['linkedin.com', 'www.linkedin.com'], action: 'Suivre notre page'
    },
    youtube: {
        label: 'YouTube', hosts: ['youtube.com', 'www.youtube.com', 'm.youtube.com'], action: 'Découvrir notre chaîne'
    }
};
function parse(value) {
    try {
        const u = new URL(value);
        return u.protocol === 'https:' && !u.username && !u.password && !u.port ? u : null;
    }
    catch {
        return null;
    }
}
export function socialUrl(key, value) {
    const u = parse(value);
    return u && platforms[key]?.hosts.includes(u.hostname) && u.pathname !== '/' ? u.href : null;
}
export function videoId(value) {
    const u = parse(value);
    if (!u)
        return null;
    let id = null;
    const parts = u.pathname.split('/').filter(Boolean);
    if (u.hostname === 'youtu.be' && parts.length === 1)
        id = parts[0];
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(u.hostname)) {
        if (u.pathname === '/watch')
            id = u.searchParams.get('v');
        else if (parts.length === 2 && ['live', 'shorts', 'embed'].includes(parts[0]))
            id = parts[1];
    }
    else if (u.hostname === 'www.youtube-nocookie.com' && parts.length === 2 && parts[0] === 'embed')
        id = parts[1];
    return /^[A-Za-z0-9_-]{11}$/.test(id || '') ? id : null;
}
export const replayUrl = value => {
    const id = videoId(value);
    return id ? 'https://www.youtube.com/watch?v=' + id : null;
};
export const embedUrl = value => {
    const id = videoId(value);
    return id ? 'https://www.youtube-nocookie.com/embed/' + id : null;
};
// Distinguish a shared post from an official profile or page.
export function socialAction(key, value) {
    const u = parse(value);
    if (u && ((key === 'facebook' && u.pathname.includes('/posts/')) || (key === 'linkedin' && u.pathname.startsWith('/posts/'))))
        return 'Voir la publication';
    return platforms[key]?.action || 'Ouvrir le lien';
}
// A channel handle is not a video ID. Keep a direct path to its video tab.
export function channelVideosUrl(value) {
    const u = parse(socialUrl('youtube', value));
    if (!u)
        return null;
    const m = u.pathname.match(/^\/(@[A-Za-z0-9_.-]+|channel\/UC[A-Za-z0-9_-]{22}|c\/[A-Za-z0-9_.-]+|user\/[A-Za-z0-9_.-]+)(?:\/videos)?\/?$/);
    return m ? 'https://www.youtube.com/' + m[1] + '/videos' : null;
}
export function replaySourceUrl(value) {
    const u = parse(value);
    return u && ((u.hostname === 'lnkd.in' && /^\/[A-Za-z0-9_-]+$/.test(u.pathname)) || (['www.linkedin.com', 'linkedin.com', 'fr.linkedin.com'].includes(u.hostname) && u.pathname.startsWith('/posts/'))) ? u.href : null;
}
