import React, { useState, useRef, useMemo } from 'react';
import { Save, Sparkles, Loader2, Key, Trash2, Plus } from 'lucide-react';
import { useWords } from '../context/WordContext';
import { fetchWordMeaningsWithAI } from '../utils/ai';
import { folderOptions } from '../utils/folders';
import { TYPE_LABELS_TR } from '../utils/wordTypes';

const splitMeanings = (text) => text.split(',').map(s => s.trim()).filter(Boolean);

/**
 * Kelime ekleme / düzenleme formu.
 * - İngilizce kelimeyi yazıp alandan çıkınca (veya ✨ butonuna basınca) yapay zeka tüm anlamları getirir.
 * - Türkçe anlam bir açılır listeden seçilir; seçilen anlama göre kelime türü ve örnek cümleler dolar.
 * - Seçilmeyen anlamlar "Diğer anlamlar" olarak kartın arkasında küçük yazıyla gösterilir.
 */
const WordForm = ({ initialData = {}, onSubmit, submitLabel = 'Kaydet', onDelete, checkDuplicate, allowAddAnother = false }) => {
    const { folders } = useWords();
    const [form, setForm] = useState({
        englishWord: initialData.englishWord || '',
        wordType: initialData.wordType || '',
        pronunciation: initialData.pronunciation || '',
        turkishMeaning: initialData.turkishMeaning || '',
        exampleSentenceEn: initialData.exampleSentenceEn || '',
        exampleSentenceTr: initialData.exampleSentenceTr || '',
        folderId: initialData.folderId || ''
    });
    const [otherText, setOtherText] = useState((initialData.otherMeanings || []).join(', '));
    const [meanings, setMeanings] = useState([]);
    const [selected, setSelected] = useState('');
    const [apiKey, setApiKey] = useState(() => localStorage.getItem('gemini_api_key') || '');
    const [showKeyInput, setShowKeyInput] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const lastFetchedRef = useRef((initialData.englishWord || '').trim().toLowerCase());

    const options = useMemo(() => folderOptions(folders), [folders]);

    const setField = (name, value) => setForm(prev => ({ ...prev, [name]: value }));
    const handleChange = (e) => setField(e.target.name, e.target.value);

    const handleSaveKey = () => {
        localStorage.setItem('gemini_api_key', apiKey.trim());
        setApiKey(apiKey.trim());
        setShowKeyInput(false);
        setError('');
    };

    const applyMeaning = (value, list = meanings) => {
        setSelected(String(value));
        if (value === 'custom') return;
        const idx = Number(value);
        const m = list[idx];
        if (!m) return;
        setForm(prev => ({
            ...prev,
            turkishMeaning: m.turkishMeaning,
            wordType: m.wordType || prev.wordType,
            exampleSentenceEn: m.exampleSentenceEn,
            exampleSentenceTr: m.exampleSentenceTr
        }));
        setOtherText(list.filter((_, i) => i !== idx).map(x => x.turkishMeaning).join(', '));
    };

    const fetchMeanings = async (auto = false) => {
        const word = form.englishWord.trim();
        if (!word) {
            if (!auto) setError('Lütfen önce bir İngilizce kelime yazın.');
            return;
        }
        if (!apiKey) {
            if (!auto) {
                setShowKeyInput(true);
                setError('Anlamları otomatik getirmek için bir Gemini API anahtarı girin.');
            }
            return;
        }
        if (auto && lastFetchedRef.current === word.toLowerCase()) return;
        lastFetchedRef.current = word.toLowerCase();

        setIsLoading(true);
        setError('');
        try {
            const data = await fetchWordMeaningsWithAI(word, apiKey);
            setMeanings(data.meanings);
            setForm(prev => ({ ...prev, pronunciation: data.pronunciation || prev.pronunciation }));
            applyMeaning(0, data.meanings);
        } catch (err) {
            lastFetchedRef.current = '';
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    const buildData = () => ({
        englishWord: form.englishWord.trim(),
        turkishMeaning: form.turkishMeaning.trim(),
        otherMeanings: splitMeanings(otherText).filter(m => m.toLocaleLowerCase('tr') !== form.turkishMeaning.trim().toLocaleLowerCase('tr')),
        wordType: form.wordType,
        pronunciation: form.pronunciation.trim(),
        exampleSentenceEn: form.exampleSentenceEn.trim(),
        exampleSentenceTr: form.exampleSentenceTr.trim(),
        folderId: form.folderId || null
    });

    const submit = (addAnother) => {
        const data = buildData();
        if (!data.englishWord || !data.turkishMeaning) {
            setError('İngilizce kelime ve Türkçe anlam alanları zorunludur.');
            return;
        }
        const dupError = checkDuplicate ? checkDuplicate(data.englishWord) : null;
        if (dupError) {
            setError(dupError);
            return;
        }
        setError('');
        onSubmit(data, { addAnother });
    };

    return (
        <>
            <div className="container" style={{ marginBottom: '12px' }}>
                <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setShowKeyInput(!showKeyInput)}
                    style={{ fontSize: '0.8rem', gap: '4px', padding: '6px 0' }}
                >
                    <Key size={14} />
                    API Anahtarı Ayarları {apiKey ? '✓' : ''}
                </button>

                {showKeyInput && (
                    <div className="animate-fade-in" style={{ marginTop: '10px', background: '#f1f5f9', padding: '15px', borderRadius: '12px' }}>
                        <label style={{ fontSize: '0.8rem' }}>Gemini API Key</label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <input
                                type="password"
                                className="input-field"
                                value={apiKey}
                                onChange={(e) => setApiKey(e.target.value)}
                                placeholder="AI desteği için anahtar girin..."
                            />
                            <button type="button" className="btn btn-primary" onClick={handleSaveKey}>Kaydet</button>
                        </div>
                        <p className="hint-text">
                            Ücretsiz anahtar almak için: <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer">Google AI Studio</a>
                        </p>
                    </div>
                )}
            </div>

            <form onSubmit={(e) => { e.preventDefault(); submit(false); }} className="container" style={{ paddingBottom: '40px' }}>
                {error && <div className="alert-error" style={{ marginBottom: '20px' }}>{error}</div>}

                <div style={{ display: 'grid', gap: '20px' }}>
                    <div>
                        <label>İngilizce Kelime *</label>
                        <div style={{ display: 'flex', gap: '10px' }}>
                            <input
                                type="text"
                                name="englishWord"
                                className="input-field"
                                placeholder="Örn: run"
                                autoCapitalize="off"
                                autoComplete="off"
                                value={form.englishWord}
                                onChange={handleChange}
                                onBlur={() => fetchMeanings(true)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        fetchMeanings(false);
                                    }
                                }}
                            />
                            <button
                                type="button"
                                className="btn btn-primary"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => fetchMeanings(false)}
                                disabled={isLoading}
                                title="Anlamları yapay zeka ile getir"
                                style={{ padding: '12px', background: 'linear-gradient(135deg, #6366f1 0%, #ec4899 100%)' }}
                            >
                                {isLoading ? <Loader2 className="animate-spin" size={20} /> : <Sparkles size={20} />}
                            </button>
                        </div>
                        {!apiKey && (
                            <p className="hint-text">İpucu: API anahtarı eklersen kelimeyi yazınca tüm anlamları otomatik gelir.</p>
                        )}
                    </div>

                    {meanings.length > 0 && (
                        <div className="animate-fade-in">
                            <label>Hangi anlamı öğrenmek istiyorsun?</label>
                            <select
                                className="input-field meaning-select"
                                value={selected}
                                onChange={(e) => applyMeaning(e.target.value)}
                            >
                                {meanings.map((m, i) => (
                                    <option key={i} value={i}>
                                        {m.turkishMeaning}{m.wordType ? ` (${TYPE_LABELS_TR[m.wordType]})` : ''}
                                    </option>
                                ))}
                                <option value="custom">✏️ Kendim yazacağım</option>
                            </select>
                            <p className="hint-text">Seçtiğin anlama göre örnek cümleler değişir. Diğer anlamlar kartın arkasında küçük yazıyla görünür.</p>
                        </div>
                    )}

                    <div>
                        <label>Türkçe Anlam *</label>
                        <input
                            type="text"
                            name="turkishMeaning"
                            className="input-field"
                            placeholder="Örn: koşmak"
                            value={form.turkishMeaning}
                            onChange={(e) => { handleChange(e); if (meanings.length) setSelected('custom'); }}
                        />
                    </div>

                    <div>
                        <label>Diğer Anlamlar (virgülle ayır)</label>
                        <input
                            type="text"
                            className="input-field"
                            placeholder="Örn: işletmek, yönetmek"
                            value={otherText}
                            onChange={(e) => setOtherText(e.target.value)}
                        />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        <div>
                            <label>Kelime Türü</label>
                            <select name="wordType" className="input-field" value={form.wordType} onChange={handleChange}>
                                <option value="">—</option>
                                <option value="noun">Noun (İsim)</option>
                                <option value="verb">Verb (Fiil)</option>
                                <option value="adjective">Adjective (Sıfat)</option>
                                <option value="adverb">Adverb (Zarf)</option>
                                <option value="phrase">Phrase (Kalıp)</option>
                            </select>
                        </div>
                        <div>
                            <label>Okunuş (Türkçe)</label>
                            <input
                                type="text"
                                name="pronunciation"
                                className="input-field"
                                placeholder="örn: oltır"
                                value={form.pronunciation}
                                onChange={handleChange}
                            />
                        </div>
                    </div>

                    <div>
                        <label>İngilizce Örnek Cümle</label>
                        <textarea
                            name="exampleSentenceEn"
                            className="input-field"
                            placeholder="Cümle içinde kullanımı..."
                            rows="2"
                            value={form.exampleSentenceEn}
                            onChange={handleChange}
                        ></textarea>
                    </div>

                    <div>
                        <label>Türkçe Örnek Cümle</label>
                        <textarea
                            name="exampleSentenceTr"
                            className="input-field"
                            placeholder="Cümlenin çevirisi..."
                            rows="2"
                            value={form.exampleSentenceTr}
                            onChange={handleChange}
                        ></textarea>
                    </div>

                    <div>
                        <label>Klasör</label>
                        <select name="folderId" className="input-field" value={form.folderId} onChange={handleChange}>
                            <option value="">📂 Klasörsüz (ana dizin)</option>
                            {options.map(o => (
                                <option key={o.id} value={o.id}>📁 {o.label}</option>
                            ))}
                        </select>
                    </div>

                    <div style={{ display: 'flex', gap: '12px', marginTop: '10px' }}>
                        {onDelete && (
                            <button type="button" onClick={onDelete} className="btn btn-danger" style={{ flex: 1, padding: '16px' }}>
                                <Trash2 size={20} />
                                Sil
                            </button>
                        )}
                        {allowAddAnother && (
                            <button type="button" onClick={() => submit(true)} className="btn btn-outline" style={{ flex: 1, padding: '16px' }}>
                                <Plus size={20} />
                                Kaydet & Yeni
                            </button>
                        )}
                        <button type="submit" className="btn btn-primary" style={{ flex: 2, padding: '16px' }}>
                            <Save size={20} />
                            {submitLabel}
                        </button>
                    </div>
                </div>
            </form>
        </>
    );
};

export default WordForm;
