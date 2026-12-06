import { normalizeType, toTurkishReading } from './wordTypes';

// ChatGPT'ye verilecek talimat. Uygulamadaki "Talimatı kopyala" butonu bunu kopyalar.
export const CHATGPT_IMPORT_PROMPT = `Sana İngilizce kelimeler vereceğim (liste, fotoğraf veya dosya olabilir; yanlarında hocanın verdiği Türkçe anlamlar da olabilir). Bu kelimeleri WordFlip kelime kartı uygulamasına aktarmak istiyorum.

Lütfen kelimeleri aşağıdaki formatta bir JSON dizisi olarak hazırla:

[
  {
    "englishWord": "run",
    "turkishMeaning": "koşmak",
    "otherMeanings": ["işletmek, yönetmek", "çalışmak (makine)"],
    "wordType": "verb",
    "pronunciation": "ran",
    "exampleSentenceEn": "I run in the park every morning.",
    "exampleSentenceTr": "Her sabah parkta koşarım."
  }
]

Kurallar:
1. Çıktı SADECE geçerli bir JSON dizisi olsun; önüne veya arkasına açıklama yazma. Mümkünse "wordflip.json" adında indirilebilir bir dosya olarak da ver.
2. "englishWord": İngilizce kelime veya kalıp (zorunlu).
3. "turkishMeaning": Ana Türkçe anlam (zorunlu). Listede hocanın verdiği bir anlam varsa onu kullan.
4. "otherMeanings": Kelimenin diğer yaygın Türkçe anlamları (dizi). Yoksa [] yaz.
5. "wordType": Sadece şunlardan biri: "noun", "verb", "adjective", "adverb", "phrase".
6. "pronunciation": Kelimenin bir Türk'ün okuyacağı şekilde, SADECE Türkçe harflerle yazılmış Amerikan İngilizcesi okunuşu. IPA veya fonetik sembol (ˈ ɔ ː ə gibi) ve eğik çizgi KULLANMA. Örnekler: alter → "oltır", computer → "kımpyutır", beautiful → "byutıfıl", thought → "tot", knowledge → "nalıc".
7. "exampleSentenceEn": "turkishMeaning" anlamında kullanılan kısa ve doğal bir İngilizce cümle.
8. "exampleSentenceTr": Bu cümlenin Türkçe çevirisi.
9. Kelimeleri verdiğim sırayla yaz, tekrar edenleri bir kez yaz, hiçbirini atlama.`;

const str = (v) => (v == null ? '' : String(v).trim());

const pick = (obj, keys) => {
    for (const k of keys) {
        if (obj[k] != null && obj[k] !== '') return obj[k];
    }
    return '';
};

const toList = (value) => {
    if (Array.isArray(value)) {
        return value
            .map(x => (x && typeof x === 'object' ? str(x.turkishMeaning || x.meaning || x.tr) : str(x)))
            .filter(Boolean);
    }
    return str(value).split(/\s*[,;\n]\s*/).map(s => s.trim()).filter(Boolean);
};

const uniqueMeanings = (list, primary) => {
    const seen = new Set([primary.toLocaleLowerCase('tr')]);
    return list.filter(m => {
        const key = m.toLocaleLowerCase('tr');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
};

const fromObject = (o) => {
    if (!o || typeof o !== 'object') return null;
    const englishWord = str(pick(o, ['englishWord', 'english', 'word', 'en', 'ingilizce', 'kelime']));
    let tr = pick(o, ['turkishMeaning', 'turkish', 'meaning', 'tr', 'turkce', 'türkçe', 'anlam']);
    let others = toList(pick(o, ['otherMeanings', 'other_meanings', 'meanings', 'digerAnlamlar']));

    if (Array.isArray(tr)) {
        const list = toList(tr);
        tr = list[0] || '';
        others = [...list.slice(1), ...others];
    }
    const turkishMeaning = str(tr);
    if (!englishWord || !turkishMeaning) return null;

    return {
        englishWord,
        turkishMeaning,
        otherMeanings: uniqueMeanings(others, turkishMeaning),
        wordType: normalizeType(pick(o, ['wordType', 'type', 'tur', 'tür'])),
        pronunciation: toTurkishReading(pick(o, ['pronunciation', 'okunus', 'okunuş'])),
        exampleSentenceEn: str(pick(o, ['exampleSentenceEn', 'exampleEn', 'example', 'sentence'])),
        exampleSentenceTr: str(pick(o, ['exampleSentenceTr', 'exampleTr', 'ornekTr']))
    };
};

const dedupe = (items) => {
    const seen = new Set();
    return items.filter(it => {
        const key = it.englishWord.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
};

const parseJson = (text) => {
    const cleaned = text.replace(/```(?:json)?/gi, '').trim();
    const looksLikeJson = /^[[{]/.test(cleaned);
    const starts = [cleaned.indexOf('['), cleaned.indexOf('{')].filter(i => i >= 0);
    if (!starts.length) return { ok: false };
    const start = Math.min(...starts);
    const end = Math.max(cleaned.lastIndexOf(']'), cleaned.lastIndexOf('}'));
    if (end <= start) return { ok: false, looksLikeJson };
    try {
        return { ok: true, value: JSON.parse(cleaned.slice(start, end + 1)) };
    } catch {
        return { ok: false, looksLikeJson };
    }
};

// Basit satır formatı:  run = koşmak, işletmek
// Desteklenen ayırıcılar: =  -  –  :  ;  veya TAB (Excel'den kopyalama: kelime<TAB>anlam<TAB>tür<TAB>cümle<TAB>çeviri)
const SEPARATORS = [' = ', '=', ' - ', ' – ', ' — ', ' : ', ':', ';'];

const parseLines = (text) => {
    const items = [];
    const errors = [];
    text.split(/\r?\n/).forEach((rawLine, i) => {
        const line = rawLine.trim().replace(/^(\d+\s*[.)-]|[-•*])\s*/, '');
        if (!line) return;
        if (i === 0 && /english/i.test(line) && /turk/i.test(line)) return; // başlık satırı

        if (line.includes('\t')) {
            const [en, tr, type, exEn, exTr] = line.split('\t').map(str);
            const meanings = toList(tr);
            if (!en || !meanings.length) { errors.push(`${i + 1}. satır okunamadı: "${line}"`); return; }
            items.push({
                englishWord: en,
                turkishMeaning: meanings[0],
                otherMeanings: uniqueMeanings(meanings.slice(1), meanings[0]),
                wordType: normalizeType(type),
                pronunciation: '',
                exampleSentenceEn: exEn || '',
                exampleSentenceTr: exTr || ''
            });
            return;
        }

        const sep = SEPARATORS.find(s => line.includes(s));
        if (!sep) { errors.push(`${i + 1}. satırda ayırıcı (=) yok: "${line}"`); return; }
        const idx = line.indexOf(sep);
        const en = line.slice(0, idx).trim();
        const meanings = line.slice(idx + sep.length).split(/\s*[,/]\s*/).map(s => s.trim()).filter(Boolean);
        if (!en || !meanings.length) { errors.push(`${i + 1}. satır okunamadı: "${line}"`); return; }
        items.push({
            englishWord: en,
            turkishMeaning: meanings[0],
            otherMeanings: uniqueMeanings(meanings.slice(1), meanings[0]),
            wordType: '',
            pronunciation: '',
            exampleSentenceEn: '',
            exampleSentenceTr: ''
        });
    });
    return { items: dedupe(items), errors };
};

// Metni (JSON veya satır formatı) kelime listesine çevirir.
export const parseImportText = (raw) => {
    const text = str(raw).replace(/^﻿/, '');
    if (!text) return { items: [], errors: [] };

    const json = parseJson(text);
    if (json.ok) {
        const v = json.value;
        const arr = Array.isArray(v) ? v : (Array.isArray(v?.words) ? v.words : [v]);
        const items = [];
        const errors = [];
        arr.forEach((o, i) => {
            const it = fromObject(o);
            if (it) items.push(it);
            else errors.push(`${i + 1}. kayıtta "englishWord" veya "turkishMeaning" eksik.`);
        });
        return { items: dedupe(items), errors };
    }
    if (json.looksLikeJson) {
        return { items: [], errors: ['JSON formatı bozuk görünüyor. ChatGPT çıktısının tamamını kopyaladığından emin ol.'] };
    }
    return parseLines(text);
};
