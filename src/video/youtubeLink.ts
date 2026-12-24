const PATHS_WITH_ID = ['embed', 'live', 'shorts', 'v'];

export function isYouTubeVideoId(value: unknown): value is string {
  return typeof value === 'string' && /^[\w-]{11}$/.test(value);
}

// Wyciąga ID filmu z linku skopiowanego z YouTube. null: to nie jest taki link.
export function parseYouTubeLink(text: string): string | null {
  const link = text.trim();
  let url: URL;

  try {
    url = new URL(/^https?:\/\//i.test(link) ? link : `https://${link}`);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const [first, second] = url.pathname.split('/').filter(Boolean);
  let id: string | null | undefined = null;

  if (host === 'youtu.be') {
    id = first;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = first === 'watch' ? url.searchParams.get('v') : PATHS_WITH_ID.includes(first) ? second : null;
  }

  return isYouTubeVideoId(id) ? id : null;
}
