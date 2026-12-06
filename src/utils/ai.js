import { GoogleGenerativeAI } from "@google/generative-ai";
import { normalizeType, toTurkishReading } from './wordTypes';

// Sırayla denenir: model bulunamazsa (404) veya aşırı yoğunsa (5xx) bir sonrakine geçilir.
const MODELS = ["gemini-2.5-flash", "gemini-flash-latest", "gemini-2.5-flash-lite"];

const str = (v) => (v == null ? '' : String(v).trim());

// SDK hata mesajı: "Error fetching from <url>: [403 Forbidden] <Google'ın mesajı>"
const googleMessage = (msg) => msg.replace(/^.*?\[\d{3}[^\]]*\]\s*/, '').trim();

const shouldTryNextModel =(error) => error?.status === 404 || (error?.status >= 500 && error?.status < 600);

const friendlyError = (error) => {
  const msg = error?.message || '';
  const status = error?.status;
  const detail = googleMessage(msg);

  if (!status) {
    // Sunucudan hiç yanıt gelmedi -> gerçekten bağlantı sorunu
    if (/failed to fetch|network|load failed/i.test(msg)) {
      return 'Gemini\'ye bağlanılamadı. İnternet bağlantını kontrol et.';
    }
    return msg || 'Yapay zeka detayları getiremedi.';
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('API key not valid')) {
    return 'API anahtarı geçersiz. Google AI Studio\'dan yeni bir anahtar alıp "API Anahtarı Ayarları"na gir.';
  }
  if (/leaked/i.test(msg)) {
    return 'Bu API anahtarı Google tarafından "sızdırılmış" olarak işaretlenip engellenmiş. Google AI Studio\'dan YENİ bir anahtar alıp "API Anahtarı Ayarları"na gir.';
  }
  if (/location is not supported/i.test(msg)) {
    return 'Gemini API bulunduğun bölgede bu anahtarla kullanılamıyor.';
  }
  if (status === 429) {
    return 'Yapay zeka kotası doldu. Biraz bekleyip tekrar dene.';
  }
  if (status === 403) {
    return `API anahtarının bu isteğe izni yok: ${detail}`;
  }
  if (status === 404) {
    return 'Gemini modellerine erişilemedi. API anahtarının Google AI Studio\'dan alındığından emin ol.';
  }
  if (status >= 500) {
    return 'Gemini şu anda çok yoğun. Birkaç saniye sonra tekrar dene.';
  }
  return `Gemini hatası (${status}): ${detail}`;
};

// Bir kelimenin TÜM yaygın anlamlarını (her biri kendi örnek cümlesiyle) getirir.
// Dönüş: { englishWord, pronunciation, meanings: [{ turkishMeaning, wordType, exampleSentenceEn, exampleSentenceTr }] }
export const fetchWordMeaningsWithAI = async (word, apiKey) => {
  if (!apiKey) throw new Error("API Key eksik!");

  const client = new GoogleGenerativeAI(apiKey);

  const prompt = `
You help a Turkish student build English vocabulary flashcards.
Analyze the English word or phrase: "${word}".

Return ONLY a JSON object in exactly this shape:
{
  "englishWord": "the word, spelling corrected if needed",
  "pronunciation": "how a Turkish speaker should read it, written with Turkish letters (see rules)",
  "meanings": [
    {
      "turkishMeaning": "short Turkish meaning (1-4 words)",
      "wordType": "noun | verb | adjective | adverb | phrase",
      "exampleSentenceEn": "a short natural English sentence that uses the word in THIS meaning",
      "exampleSentenceTr": "Turkish translation of that sentence"
    }
  ]
}

Rules:
- List every genuinely different, commonly used meaning (between 1 and 6), most common first.
- If the word has the same meaning as different word types (e.g. noun and verb), list them separately.
- Each example sentence must clearly show that specific meaning.

Pronunciation rules (VERY IMPORTANT):
- Do NOT use IPA or phonetic symbols (no ˈ ɔ ː ə ʌ ɪ θ ð ʃ, no slashes).
- Write the American English pronunciation exactly as a Turkish person would read it aloud, using only Turkish letters (a b c ç d e f g ğ h ı i j k l m n o ö p r s ş t u ü v y z), lowercase.
- Approximate sounds Turkish lacks: "th" -> t or d, "w" -> v or u, schwa -> ı.
- Examples: alter -> "oltır", computer -> "kımpyutır", beautiful -> "byutıfıl", thought -> "tot", knowledge -> "nalıc", water -> "vatır", run -> "ran", the -> "dı".
`;

  let text;
  let lastError;
  for (const modelName of MODELS) {
    try {
      const model = client.getGenerativeModel({
        model: modelName,
        generationConfig: { responseMimeType: "application/json", temperature: 0.3 }
      });
      const result = await model.generateContent(prompt);
      text = result.response.text();
      break;
    } catch (error) {
      console.error(`AI Fetch Error (${modelName}):`, error);
      lastError = error;
      if (!shouldTryNextModel(error)) break;
    }
  }
  if (text == null) {
    throw new Error(friendlyError(lastError));
  }

  let data;
  try {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    data = JSON.parse(text.substring(start, end + 1));
  } catch {
    throw new Error("Yapay zeka uygun formatta yanıt veremedi. Tekrar dene.");
  }

  const seen = new Set();
  const meanings = (Array.isArray(data.meanings) ? data.meanings : [])
    .map(m => ({
      turkishMeaning: str(m.turkishMeaning),
      wordType: normalizeType(m.wordType),
      exampleSentenceEn: str(m.exampleSentenceEn),
      exampleSentenceTr: str(m.exampleSentenceTr)
    }))
    .filter(m => {
      const key = m.turkishMeaning.toLocaleLowerCase('tr');
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  if (meanings.length === 0) {
    throw new Error("Bu kelime için anlam bulunamadı. Yazımını kontrol et.");
  }

  return {
    englishWord: str(data.englishWord) || word,
    pronunciation: toTurkishReading(data.pronunciation),
    meanings
  };
};
