import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, FileUp, User, Users } from 'lucide-react';
import { useWords } from '../context/WordContext';
import WordForm from '../components/WordForm';

const AddWord = () => {
    const navigate = useNavigate();
    const { addWord, words, currentFolderId, isPersonal, currentGroup } = useWords();
    const [formKey, setFormKey] = useState(0);
    const [folderForNext, setFolderForNext] = useState(currentFolderId);
    const [toast, setToast] = useState('');

    const checkDuplicate = (english) => {
        const n = english.trim().toLowerCase();
        const existing = words.find(w => (w.englishWord || '').trim().toLowerCase() === n);
        return existing ? `"${existing.englishWord}" zaten bu alanda var.` : null;
    };

    const handleSubmit = (data, { addAnother }) => {
        addWord(data).catch(err => alert('Kelime kaydedilemedi: ' + err.message));
        if (addAnother) {
            setFolderForNext(data.folderId);
            setFormKey(k => k + 1);
            setToast(`"${data.englishWord}" eklendi ✓`);
            setTimeout(() => setToast(''), 2000);
        } else {
            navigate('/');
        }
    };

    return (
        <div className="animate-fade-in">
            <div className="view-header" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: '8px' }}>
                        <ChevronLeft size={24} />
                    </button>
                    <h2 className="view-title">Yeni Kelime</h2>
                </div>
                <button className="btn btn-outline btn-sm" onClick={() => navigate('/import')}>
                    <FileUp size={16} />
                    Toplu Ekle
                </button>
            </div>

            <div className="container" style={{ marginTop: '8px' }}>
                <div className="space-banner">
                    {isPersonal ? <User size={14} /> : <Users size={14} />}
                    {isPersonal ? 'Kişisel alanına ekleniyor' : `"${currentGroup?.name}" ortak grubuna ekleniyor`}
                </div>
            </div>

            <WordForm
                key={formKey}
                initialData={{ folderId: folderForNext }}
                onSubmit={handleSubmit}
                submitLabel="Kelimeyi Kaydet"
                checkDuplicate={checkDuplicate}
                allowAddAnother
            />

            {toast && <div className="toast">{toast}</div>}
        </div>
    );
};

export default AddWord;
