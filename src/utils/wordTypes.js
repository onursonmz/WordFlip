export const WORD_TYPES = ['noun', 'verb', 'adjective', 'adverb', 'phrase'];

export const TYPE_LABELS_TR = {
    noun: 'isim',
    verb: 'fiil',
    adjective: 'sıfat',
    adverb: 'zarf',
    phrase: 'kalıp'
};

const ALIASES = {
    n: 'noun', isim: 'noun', ad: 'noun',
    v: 'verb', fiil: 'verb', eylem: 'verb',
    adj: 'adjective', 'sıfat': 'adjective', sifat: 'adjective',
    adv: 'adverb', zarf: 'adverb',
    'kalıp': 'phrase', kalip: 'phrase', deyim: 'phrase', idiom: 'phrase', 'phrasal verb': 'phrase', expression: 'phrase'
};

// Serbest metinden gelen kelime türünü uygulamadaki türlerden birine çevirir. Tanınmazsa ''.
export const normalizeType = (value) => {
    const v = String(value || '').toLowerCase().replace(/[.()]/g, '').trim();
    if (!v) return '';
    if (WORD_TYPES.includes(v)) return v;
    if (ALIASES[v]) return ALIASES[v];
    const found = WORD_TYPES.find(t => v.startsWith(t));
    return found || '';
};

// Okunuş Türkçe harflerle yazılmalı ("oltır" gibi). IPA sembolleri varsa ("/ˈɔːltər/") boş bırakılır.
const IPA_CHARS = /[ˈˌːəʌɪʊɔæθðʃʒŋɜɑɒɛ]/;
export const toTurkishReading = (value) => {
    const v = String(value ?? '').trim().replace(/^\/|\/$/g, '').trim();
    return IPA_CHARS.test(v) ? '' : v;
};
