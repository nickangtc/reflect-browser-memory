(function(root) {
  'use strict';

  var DEFAULT_CALM_QUERY = 'peaceful nature landscape water forest mountains sky';

  var FALLBACK_CALM_IMAGES = [
    {
      id: 'fallback-mountain-lake',
      description: 'Still mountain lake at sunrise',
      keywords: ['mountain', 'mountains', 'lake', 'water', 'sunrise', 'morning', 'reflection', 'landscape', 'nature', 'peaceful', 'calm'],
      urls: { regular: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=2200&q=85' },
      user: { name: 'Unsplash', links: { html: 'https://unsplash.com' } },
      links: { html: 'https://unsplash.com' }
    },
    {
      id: 'fallback-forest-light',
      description: 'Soft morning light in a quiet forest',
      keywords: ['forest', 'trees', 'woods', 'morning', 'sunlight', 'light', 'green', 'nature', 'peaceful', 'calm'],
      urls: { regular: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=2200&q=85' },
      user: { name: 'Unsplash', links: { html: 'https://unsplash.com' } },
      links: { html: 'https://unsplash.com' }
    },
    {
      id: 'fallback-ocean-horizon',
      description: 'Calm ocean horizon under an open sky',
      keywords: ['ocean', 'sea', 'beach', 'coast', 'water', 'waves', 'sky', 'horizon', 'blue', 'nature', 'peaceful', 'calm'],
      urls: { regular: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=2200&q=85' },
      user: { name: 'Unsplash', links: { html: 'https://unsplash.com' } },
      links: { html: 'https://unsplash.com' }
    },
    {
      id: 'fallback-meadow',
      description: 'Open green meadow below distant mountains',
      keywords: ['meadow', 'mountain', 'mountains', 'green', 'field', 'hills', 'valley', 'landscape', 'nature', 'peaceful'],
      urls: { regular: 'https://images.unsplash.com/photo-1472214103451-9374bd1c798e?auto=format&fit=crop&w=2200&q=85' },
      user: { name: 'Unsplash', links: { html: 'https://unsplash.com' } },
      links: { html: 'https://unsplash.com' }
    },
    {
      id: 'fallback-soft-clouds',
      description: 'A wide peaceful sky filled with soft clouds',
      keywords: ['clouds', 'cloud', 'sky', 'sunset', 'horizon', 'air', 'calm', 'nature', 'peaceful'],
      urls: { regular: 'https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=2200&q=85' },
      user: { name: 'Unsplash', links: { html: 'https://unsplash.com' } },
      links: { html: 'https://unsplash.com' }
    },
    {
      id: 'fallback-quiet-river',
      description: 'A quiet river winding through green hills',
      keywords: ['river', 'water', 'hills', 'green', 'valley', 'stream', 'canyon', 'landscape', 'nature', 'peaceful'],
      urls: { regular: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=2200&q=85' },
      user: { name: 'Unsplash', links: { html: 'https://unsplash.com' } },
      links: { html: 'https://unsplash.com' }
    },
    {
      id: 'fallback-alpine-valley',
      description: 'An alpine valley under gentle morning light',
      keywords: ['alpine', 'mountain', 'mountains', 'valley', 'peaks', 'morning', 'snow', 'landscape', 'nature', 'peaceful'],
      urls: { regular: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=2200&q=85' },
      user: { name: 'Unsplash', links: { html: 'https://unsplash.com' } },
      links: { html: 'https://unsplash.com' }
    },
    {
      id: 'fallback-open-road',
      description: 'An open road crossing a vast peaceful landscape',
      keywords: ['road', 'travel', 'journey', 'landscape', 'hills', 'open', 'outdoors', 'nature', 'peaceful'],
      urls: { regular: 'https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=2200&q=85' },
      user: { name: 'Unsplash', links: { html: 'https://unsplash.com' } },
      links: { html: 'https://unsplash.com' }
    },
    {
      id: 'fallback-deep-woods',
      description: 'Tall trees standing quietly in deep woods',
      keywords: ['woods', 'forest', 'trees', 'green', 'woodland', 'path', 'nature', 'peaceful', 'calm'],
      urls: { regular: 'https://images.unsplash.com/photo-1447752875215-b2761acb3c5d?auto=format&fit=crop&w=2200&q=85' },
      user: { name: 'Unsplash', links: { html: 'https://unsplash.com' } },
      links: { html: 'https://unsplash.com' }
    },
    {
      id: 'fallback-soft-coast',
      description: 'A soft coastline meeting a clear blue horizon',
      keywords: ['coast', 'coastline', 'ocean', 'sea', 'water', 'blue', 'cliffs', 'lake', 'horizon', 'nature', 'peaceful'],
      urls: { regular: 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=2200&q=85' },
      user: { name: 'Unsplash', links: { html: 'https://unsplash.com' } },
      links: { html: 'https://unsplash.com' }
    },
    {
      id: 'fallback-mist-valley',
      description: 'Mist drifting over a green valley at dawn',
      keywords: ['mist', 'fog', 'foggy', 'valley', 'dawn', 'morning', 'green', 'forest', 'mountains', 'nature', 'peaceful'],
      urls: { regular: 'https://images.unsplash.com/photo-1511884642898-4c92249e20b6?auto=format&fit=crop&w=2200&q=85' },
      user: { name: 'Unsplash', links: { html: 'https://unsplash.com' } },
      links: { html: 'https://unsplash.com' }
    }
  ];

  function parseCalmKeywords(raw) {
    var parts = [];
    if (Array.isArray(raw)) {
      parts = raw.slice();
    } else if (typeof raw === 'string') {
      parts = raw.split(/[,;\r\n]+/);
    } else {
      return [];
    }

    var seen = {};
    var result = [];
    for (var i = 0; i < parts.length; i++) {
      var cleaned = String(parts[i] || '').trim().replace(/\s+/g, ' ');
      if (!cleaned) continue;
      var key = cleaned.toLowerCase();
      if (seen[key]) continue;
      seen[key] = true;
      result.push(cleaned);
    }
    return result;
  }

  function formatCalmKeywords(keywords) {
    return parseCalmKeywords(keywords).join(', ');
  }

  function getCalmKeywordsSignature(raw) {
    return parseCalmKeywords(raw)
      .map(function(k) { return k.toLowerCase(); })
      .join('|');
  }

  function shuffle(list, rng) {
    var random = typeof rng === 'function' ? rng : Math.random;
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function buildQueryPlan(keywords, lastKeyword, rng) {
    var parsed = parseCalmKeywords(keywords);
    if (!parsed.length) return [DEFAULT_CALM_QUERY];
    if (parsed.length === 1) return [parsed[0]];

    var plan = shuffle(parsed, rng);
    if (lastKeyword) {
      var lastLower = String(lastKeyword).trim().toLowerCase();
      if (plan[0].toLowerCase() === lastLower) {
        plan.push(plan.shift());
      }
    }
    return plan;
  }

  function tokenize(text) {
    return String(text || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(function(t) { return t.length >= 2; });
  }

  function tokenMatchesTerm(token, term) {
    if (token === term) return true;
    if (token.length >= 4 && term.length >= 4) {
      if (token.indexOf(term) === 0 || term.indexOf(token) === 0) return true;
    }
    return false;
  }

  function findMatchedKeywordForPhoto(photo, keywords) {
    var photoTerms = tokenize(photo.description || '');
    if (Array.isArray(photo.keywords)) {
      photo.keywords.forEach(function(k) {
        tokenize(k).forEach(function(t) { photoTerms.push(t); });
      });
    }

    for (var i = 0; i < keywords.length; i++) {
      var kwTokens = tokenize(keywords[i]);
      if (!kwTokens.length) continue;
      for (var j = 0; j < kwTokens.length; j++) {
        for (var m = 0; m < photoTerms.length; m++) {
          if (tokenMatchesTerm(kwTokens[j], photoTerms[m])) {
            return keywords[i];
          }
        }
      }
    }
    return '';
  }

  function matchFallbackPhotos(keywords, images) {
    var pool = Array.isArray(images) ? images : FALLBACK_CALM_IMAGES;
    var parsed = parseCalmKeywords(keywords);
    if (!parsed.length) {
      return pool.map(function(photo) {
        return { photo: photo, matchedKeyword: '' };
      });
    }

    var matches = [];
    for (var i = 0; i < pool.length; i++) {
      var matched = findMatchedKeywordForPhoto(pool[i], parsed);
      if (matched) {
        matches.push({ photo: pool[i], matchedKeyword: matched });
      }
    }
    return matches;
  }

  function pickFallbackPhoto(history, keywords, rng, images) {
    var random = typeof rng === 'function' ? rng : Math.random;
    var recent = Array.isArray(history) ? history : [];
    var pool = Array.isArray(images) ? images : FALLBACK_CALM_IMAGES;
    var parsed = parseCalmKeywords(keywords);

    var matches = matchFallbackPhotos(parsed, pool);
    var fallbackUnmatched = parsed.length > 0 && matches.length === 0;
    var candidates = matches.length
      ? matches
      : pool.map(function(photo) { return { photo: photo, matchedKeyword: '' }; });

    var unseen = candidates.filter(function(entry) {
      return recent.indexOf(entry.photo.id) === -1;
    });
    var finalPool = unseen.length ? unseen : candidates;
    var chosen = finalPool[Math.floor(random() * finalPool.length)];

    return {
      photo: chosen.photo,
      matchedKeyword: chosen.matchedKeyword,
      fallbackUnmatched: fallbackUnmatched
    };
  }

  var api = {
    DEFAULT_CALM_QUERY: DEFAULT_CALM_QUERY,
    FALLBACK_CALM_IMAGES: FALLBACK_CALM_IMAGES,
    parseCalmKeywords: parseCalmKeywords,
    formatCalmKeywords: formatCalmKeywords,
    getCalmKeywordsSignature: getCalmKeywordsSignature,
    buildQueryPlan: buildQueryPlan,
    matchFallbackPhotos: matchFallbackPhotos,
    pickFallbackPhoto: pickFallbackPhoto
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ReflectCalmImages = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
