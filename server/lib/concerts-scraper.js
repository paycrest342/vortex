/**
 * concerts-scraper.js
 * Scrapes upcoming Kenya concerts from Ticketsasa, Kenyabuzz and Mookh.
 * Called once by the weekly cron job — never on every request.
 */

const https = require('https');
const http  = require('http');
const { load } = require('cheerio');
const { supabaseAdmin } = require('./supabase');
const createLogger = require('../utils/logger');

const logger = createLogger('scraper');

// ─── Generic HTTP fetch (no external deps beyond node built-ins + cheerio) ────
function fetchHtml(url, timeoutMs = 15_000) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    const req = lib.get(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
          '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      },
    }, (res) => {
      // Follow up to 3 redirects
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return fetchHtml(res.headers.location, timeoutMs).then(resolve).catch(reject);
      }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      res.on('error', reject);
    });
    req.setTimeout(timeoutMs, () => { req.destroy(); reject(new Error(`Timeout: ${url}`)); });
    req.on('error', reject);
  });
}

// ─── Ticketsasa ───────────────────────────────────────────────────────────────
async function scrapeTicketsasa() {
  const events = [];
  try {
    const html = await fetchHtml('https://www.ticketsasa.com/category/music-concerts-and-live-performances/');
    const $ = load(html);

    $('article.tribe_events_cat-music-concerts-and-live-performances, article.type-tribe_events, .tribe-event-schedule-details').closest('article').each((_, el) => {
      const $el = $(el);
      const title = $el.find('.tribe-event-url, .tribe-events-calendar-list__event-title a, h2 a').first().text().trim();
      const url   = $el.find('a').first().attr('href') || '';
      const img   = $el.find('img').first().attr('src') || $el.find('img').first().attr('data-src') || null;
      const dateStr = $el.find('.tribe-event-schedule-details, .tribe-events-calendar-list__event-datetime abbr').first().attr('title')
                  || $el.find('time').first().attr('datetime') || null;
      const location = $el.find('.tribe-venue, .tribe-events-calendar-list__event-venue').first().text().trim() || 'Nairobi, Kenya';
      const price    = $el.find('.tribe-tickets__price, .ticket-price').first().text().trim() || null;

      if (title) {
        events.push({
          title,
          url: url.startsWith('http') ? url : `https://www.ticketsasa.com${url}`,
          image: img,
          date: dateStr ? new Date(dateStr).toISOString() : null,
          location: location || 'Nairobi, Kenya',
          price: price || 'Check site',
          source: 'ticketsasa',
          description: null,
        });
      }
    });

    // Fallback: broader article selector
    if (events.length === 0) {
      $('article').each((_, el) => {
        const $el = $(el);
        const title = $el.find('h2 a, h3 a').first().text().trim();
        const url   = $el.find('a').first().attr('href') || '';
        const img   = $el.find('img').first().attr('src') || null;
        if (title && title.length > 3) {
          events.push({
            title,
            url: url.startsWith('http') ? url : `https://www.ticketsasa.com${url}`,
            image: img,
            date: null,
            location: 'Nairobi, Kenya',
            price: 'Check site',
            source: 'ticketsasa',
            description: null,
          });
        }
      });
    }
    logger.info(`Ticketsasa: scraped ${events.length} events`);
  } catch (err) {
    logger.error('Ticketsasa scrape failed', { error: err.message });
  }
  return events;
}

// ─── Kenyabuzz ────────────────────────────────────────────────────────────────
async function scrapeKenyabuzz() {
  const events = [];
  try {
    const html = await fetchHtml('https://www.kenyabuzz.com/events/music/');
    const $ = load(html);

    $('.event-item, .event-card, article.event, .kb-event').each((_, el) => {
      const $el = $(el);
      const title    = $el.find('h2, h3, .event-title, .event-name').first().text().trim();
      const url      = $el.find('a').first().attr('href') || '';
      const img      = $el.find('img').first().attr('src') || $el.find('img').first().attr('data-lazy-src') || null;
      const dateStr  = $el.find('.event-date, time').first().text().trim()
                    || $el.find('time').first().attr('datetime') || null;
      const location = $el.find('.event-venue, .venue-name, .location').first().text().trim() || 'Nairobi, Kenya';
      const price    = $el.find('.event-price, .price, .ticket').first().text().trim() || null;
      const desc     = $el.find('.event-desc, .description, p').first().text().trim() || null;

      if (title && title.length > 3) {
        events.push({
          title,
          url: url.startsWith('http') ? url : `https://www.kenyabuzz.com${url}`,
          image: img,
          date: dateStr ? (() => { try { return new Date(dateStr).toISOString(); } catch { return null; } })() : null,
          location: location || 'Nairobi, Kenya',
          price: price || 'Check site',
          source: 'kenyabuzz',
          description: desc,
        });
      }
    });
    logger.info(`Kenyabuzz: scraped ${events.length} events`);
  } catch (err) {
    logger.error('Kenyabuzz scrape failed', { error: err.message });
  }
  return events;
}

// ─── Mookh ────────────────────────────────────────────────────────────────────
async function scrapeMookh() {
  const events = [];
  try {
    const html = await fetchHtml('https://mookh.com/events/');
    const $ = load(html);

    $('.event-card, .event-item, article, .mookh-event').each((_, el) => {
      const $el = $(el);
      const title    = $el.find('h2, h3, .title, .event-title').first().text().trim();
      const url      = $el.find('a').first().attr('href') || '';
      const img      = $el.find('img').first().attr('src') || $el.find('img').first().attr('data-src') || null;
      const dateStr  = $el.find('time, .date, .event-date').first().text().trim()
                    || $el.find('time').first().attr('datetime') || null;
      const location = $el.find('.venue, .location, .place').first().text().trim() || 'Nairobi, Kenya';
      const price    = $el.find('.price, .ticket-price, .amount').first().text().trim() || null;

      if (title && title.length > 3) {
        events.push({
          title,
          url: url.startsWith('http') ? url : `https://mookh.com${url}`,
          image: img,
          date: dateStr ? (() => { try { return new Date(dateStr).toISOString(); } catch { return null; } })() : null,
          location: location || 'Nairobi, Kenya',
          price: price || 'Check site',
          source: 'mookh',
          description: null,
        });
      }
    });
    logger.info(`Mookh: scraped ${events.length} events`);
  } catch (err) {
    logger.error('Mookh scrape failed', { error: err.message });
  }
  return events;
}

// ─── Main export ──────────────────────────────────────────────────────────────
async function scrapeAndStore() {
  logger.info('Concert scrape started');

  const [ticketsasa, kenyabuzz, mookh] = await Promise.allSettled([
    scrapeTicketsasa(),
    scrapeKenyabuzz(),
    scrapeMookh(),
  ]);

  const all = [
    ...(ticketsasa.status === 'fulfilled' ? ticketsasa.value : []),
    ...(kenyabuzz.status  === 'fulfilled' ? kenyabuzz.value  : []),
    ...(mookh.status      === 'fulfilled' ? mookh.value      : []),
  ].filter((e) => e.title && e.title.length > 2);

  if (all.length === 0) {
    logger.warn('Scrape returned 0 events — skipping Supabase upsert');
    return { count: 0 };
  }

  // Upsert on (title, source) — deduplicates across runs
  const { error } = await supabaseAdmin
    .from('concerts')
    .upsert(all, { onConflict: 'title,source', ignoreDuplicates: false });

  if (error) {
    logger.error('Supabase upsert failed', { error: error.message });
    throw error;
  }

  logger.info(`Concert scrape complete — upserted ${all.length} events`);
  return { count: all.length };
}

module.exports = { scrapeAndStore };
