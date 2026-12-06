import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Copy, CheckCircle, FileUp, Loader2, ChevronDown, ChevronUp, Upload } from 'lucide-react';
import { useWords } from '../context/WordContext';
import { parseImportText, CHATGPT_IMPORT_PROMPT } from '../utils/importParser';
import { folderOptions } from '../utils/folders';

const copyText = async (text) => {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
    }
};

const Import = () => {
    const navigate = useNavigate();
    const { words, folders, currentFolderId, setCurrentFolderId, addWordsBulk, createFolder, isPersonal, currentGroup } = useWords();
    const [text, setText] = useState('');
    const [fileName, setFileName] = useState('');
    const [result, setResult] = useState(null);
    const [targetFolder, setTargetFolder] = useState(currentFolderId || '');
    const [newFolderName, setNewFolderName] = useState('');
    const [copied, setCopied] = useState(false);
    const [showPrompt, setShowPrompt] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const options = useMemo(() => folderOptions(folders), [folders]);
    const existing = useMemo(() => new Set(words.map(w => (w.englishWord || '').trim().toLowerCase())), [words]);

    const preview = useMemo(() => {
        if (!result) return null;
        const fresh = result.items.filter(it => !existing.has(it.englishWord.toLowerCase()));
        const duplicates = result.items.filter(it => existing.has(it.englishWord.toLowerCase()));
        return { fresh, duplicates, errors: result.errors };
    }, [result, existing]);

    const handleCopyPrompt = async () => {
        if (await copyText(CHATGPT_IMPORT_PROMPT)) {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    const handleParse = (value = text) => {
        setError('');
        const parsed = parseImportText(value);
        if (!parsed.items.length && !parsed.errors.length) {
            setError('Önce bir dosya seç veya metni yapıştır.');
            setResult(null);
            return;
        }
        setResult(parsed);
    };

    const handleFile = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const content = await file.text();
        setFileName(file.name);
        setText(content);
        handleParse(content);
        e.target.value = '';
    };

    const handleImport = async () => {
        if (!preview?.fresh.length) return;
        setSaving(true);
        setError('');
        try {
            let folderId = targetFolder || null;
            if (newFolderName.trim()) {
                folderId = await createFolder(newFolderName.trim(), folderId);
            }
            await addWordsBulk(preview.fresh, folderId);
            setCurrentFolderId(folderId);
            navigate('/');
        } catch (err) {
            console.error(err);
            setError('Kelimeler eklenemedi: ' + err.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="animate-fade-in">
            <div className="view-header" style={{ flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
                <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: '8px' }}>
                    <ChevronLeft size={24} />
                </button>
                <h2 className="view-title">Toplu Kelime Ekle</h2>
            </div>

            <div className="container" style={{ paddingBottom: '40px', marginTop: '8px' }}>
                <div className="space-banner" style={{ marginBottom: '16px' }}>
                    {isPersonal ? 'Kişisel alanına eklenecek' : `"${currentGroup?.name}" ortak grubuna eklenecek`}
                </div>

                {/* 1. Adım */}
                <div className="panel">
                    <h3>1. ChatGPT'ye listeyi hazırlat</h3>
                    <p className="panel-desc">
                        Talimatı kopyala, ChatGPT'ye yapıştır ve hocanın verdiği kelime listesini (fotoğraf, metin veya dosya) ekle.
                        ChatGPT sana uygulamanın okuyabileceği bir JSON listesi verecek. Her kelimenin ana anlamı, diğer anlamları ve örnek cümlesi olacak.
                    </p>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button className="btn btn-primary btn-sm" onClick={handleCopyPrompt}>
                            {copied ? <CheckCircle size={16} /> : <Copy size={16} />}
                            {copied ? 'Kopyalandı!' : 'Talimatı Kopyala'}
                        </button>
                        <button className="btn btn-outline btn-sm" onClick={() => setShowPrompt(!showPrompt)}>
                            {showPrompt ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                            Talimatı Gör
                        </button>
                    </div>
                    {showPrompt && <pre className="prompt-box">{CHATGPT_IMPORT_PROMPT}</pre>}
                    <p className="hint-text" style={{ marginTop: '12px' }}>
                        Elle yazmak istersen her satıra bir kelime de yazabilirsin: <code>run = koşmak, işletmek</code>
                    </p>
                </div>

                {/* 2. Adım */}
                <div className="panel">
                    <h3>2. Dosyayı seç veya yapıştır</h3>
                    <label className="btn btn-outline" style={{ width: '100%', marginBottom: '12px', cursor: 'pointer' }}>
                        <Upload size={18} />
                        {fileName ? `Seçildi: ${fileName}` : 'Dosya Seç (.json, .txt, .csv)'}
                        <input type="file" accept=".json,.txt,.csv,.tsv,application/json,text/plain" onChange={handleFile} style={{ display: 'none' }} />
                    </label>
                    <textarea
                        className="input-field"
                        rows="6"
                        placeholder={'ChatGPT\'nin verdiği JSON\'u buraya yapıştır\nveya:\nrun = koşmak, işletmek\napple = elma'}
                        value={text}
                        onChange={(e) => { setText(e.target.value); setResult(null); }}
                        style={{ fontFamily: 'monospace', fontSize: '0.85rem' }}
                    />
                    <button className="btn btn-primary" style={{ width: '100%', marginTop: '12px' }} onClick={() => handleParse()}>
                        <FileUp size={18} />
                        Önizle
                    </button>
                </div>

                {error && <div className="alert-error" style={{ marginBottom: '16px' }}>{error}</div>}

                {/* 3. Adım */}
                {preview && (
                    <div className="panel animate-fade-in">
                        <h3>3. Kontrol et ve ekle</h3>
                        <p className="panel-desc">
                            <strong>{preview.fresh.length}</strong> yeni kelime bulundu.
                            {preview.duplicates.length > 0 && ` ${preview.duplicates.length} kelime zaten var, atlanacak.`}
                            {preview.errors.length > 0 && ` ${preview.errors.length} satır okunamadı.`}
                        </p>

                        {preview.errors.length > 0 && (
                            <div className="alert-error" style={{ marginBottom: '12px', fontSize: '0.8rem' }}>
                                {preview.errors.slice(0, 5).map((e, i) => <div key={i}>{e}</div>)}
                                {preview.errors.length > 5 && <div>…ve {preview.errors.length - 5} satır daha</div>}
                            </div>
                        )}

                        <div className="import-preview">
                            {preview.fresh.slice(0, 100).map((it, i) => (
                                <div key={i} className="import-row">
                                    <strong>{it.englishWord}</strong>
                                    <span>
                                        {it.turkishMeaning}
                                        {it.otherMeanings.length > 0 && <em> · {it.otherMeanings.join(', ')}</em>}
                                    </span>
                                </div>
                            ))}
                            {preview.duplicates.slice(0, 20).map((it, i) => (
                                <div key={`d${i}`} className="import-row duplicate">
                                    <strong>{it.englishWord}</strong>
                                    <span>zaten var</span>
                                </div>
                            ))}
                            {preview.fresh.length > 100 && <div className="hint-text">…ve {preview.fresh.length - 100} kelime daha</div>}
                        </div>

                        <div style={{ display: 'grid', gap: '12px', marginTop: '16px' }}>
                            <div>
                                <label>Hangi klasöre eklensin?</label>
                                <select className="input-field" value={targetFolder} onChange={(e) => setTargetFolder(e.target.value)}>
                                    <option value="">📂 Klasörsüz (ana dizin)</option>
                                    {options.map(o => <option key={o.id} value={o.id}>📁 {o.label}</option>)}
                                </select>
                            </div>
                            <div>
                                <label>…veya bunun içinde yeni klasör aç (isteğe bağlı)</label>
                                <input
                                    className="input-field"
                                    placeholder="Örn: Unit 5"
                                    value={newFolderName}
                                    onChange={(e) => setNewFolderName(e.target.value)}
                                />
                            </div>
                            <button
                                className="btn btn-primary"
                                style={{ padding: '16px' }}
                                disabled={saving || preview.fresh.length === 0}
                                onClick={handleImport}
                            >
                                {saving ? <Loader2 className="animate-spin" size={20} /> : <FileUp size={20} />}
                                {preview.fresh.length} Kelimeyi Ekle
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Import;
